import { Types, type AnyBulkWriteOperation } from "mongoose";

import Timetable from "../models/timetable.ts";
import LessonSession, { type ILessonSession } from "../models/lessonSession.ts";

type DateRange = {
  startDate: string | Date;
  endDate: string | Date;
};

type PopulatedAcademicYear = {
  fromYear: string | Date;
  toYear: string | Date;
  holidays?: DateRange[];
};

type LessonPeriod = {
  _id?: Types.ObjectId;
  type?: string;
  subject?: Types.ObjectId;
  teacher?: Types.ObjectId;
  startTime: string;
  endTime: string;
};

type MaterializeOptions = {
  futureDays?: number;
};

const getDateOnly = (value: string | Date) => {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
};

const getDayName = (date: Date) =>
  date.toLocaleDateString("en-US", { weekday: "long" });

const addDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  next.setHours(0, 0, 0, 0);
  return next;
};

const isInDateRange = (date: Date, ranges: DateRange[] = []) =>
  ranges.some((range) => {
    const start = getDateOnly(range.startDate);
    const end = getDateOnly(range.endDate);

    return date >= start && date <= end;
  });

export const materializePastLessonSessions = async (
  classId: string,
  options: MaterializeOptions = {}
) => {
  const classObjectId = new Types.ObjectId(classId);
  const timetable = await Timetable.findOne({ class: classId })
    .populate("academicYear", "fromYear toYear holidays")
    .select("class academicYear schedule");

  if (!timetable || !timetable.academicYear) return;

  const academicYear = timetable.academicYear as unknown as PopulatedAcademicYear;
  const today = getDateOnly(new Date());
  const startDate = getDateOnly(academicYear.fromYear);
  const yearEndDate = getDateOnly(academicYear.toYear);
  const futureDays = Math.max(options.futureDays || 0, 0);
  const futureBaseDate = today < startDate ? startDate : today;
  const requestedEndDate = addDays(futureBaseDate, futureDays);
  const endDate = requestedEndDate < yearEndDate ? requestedEndDate : yearEndDate;

  if (startDate > endDate) return;

  const scheduleByDay = new Map<string, LessonPeriod[]>();
  timetable.schedule.forEach((daySchedule) => {
    scheduleByDay.set(daySchedule.day, daySchedule.periods || []);
  });

  const operations: AnyBulkWriteOperation<ILessonSession>[] = [];
  for (
    let cursor = startDate;
    cursor <= endDate;
    cursor = addDays(cursor, 1)
  ) {
    if (isInDateRange(cursor, academicYear.holidays)) continue;

    const periods = scheduleByDay.get(getDayName(cursor)) || [];
    periods.forEach((period) => {
      if (period.type !== "lesson" || !period.subject || !period.teacher) {
        return;
      }

      operations.push({
        updateOne: {
          filter: {
            classId: classObjectId,
            subjectId: period.subject,
            date: new Date(cursor),
            startTime: period.startTime,
          },
          update: {
            $setOnInsert: {
              classId: classObjectId,
              subjectId: period.subject,
              teacherId: period.teacher,
              timetablePeriodId: period._id,
              date: new Date(cursor),
              day: getDayName(cursor),
              startTime: period.startTime,
              endTime: period.endTime,
              status: "scheduled",
            },
          },
          upsert: true,
        },
      });
    });
  }

  if (operations.length > 0) {
    await LessonSession.bulkWrite(operations, { ordered: false });
  }
};
