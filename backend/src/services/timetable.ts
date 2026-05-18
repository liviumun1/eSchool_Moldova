import { type Request } from "express";

import Class from "../models/class.ts";
import ClassAssignment from "../models/classAssignment.ts";
import Timetable from "../models/timetable.ts";
import User from "../models/user.ts";

type RequestUser = NonNullable<Request["user"]>;

type TimetablePeriod = {
  _id?: { toString: () => string } | string;
  type: "lesson" | "break" | "lunch";
  title?: string;
  subject?: { toString: () => string } | string | null;
  teacher?: { toString: () => string } | string | null;
  startTime: string;
  endTime: string;
};

type DaySchedule<TPeriod = TimetablePeriod> = {
  day: string;
  periods: TPeriod[];
};

type TimetableWithSchedule<TPeriod = TimetablePeriod> = {
  class: { toString: () => string } | string;
  schedule: DaySchedule<TPeriod>[];
};

type AssignmentCheck =
  | { ok: true }
  | { ok: false; status: number; message: string };

export const getParam = (value: string | string[] | undefined) => {
  return Array.isArray(value) ? value[0] : value;
};

export const timeToMinutes = (time: string) => {
  if (typeof time !== "string") return null;

  const [hours, minutes] = time.split(":").map(Number);
  if (
    hours === undefined ||
    minutes === undefined ||
    Number.isNaN(hours) ||
    Number.isNaN(minutes)
  ) {
    return null;
  }

  return hours * 60 + minutes;
};


export const hasTimeOverlap = (
  firstStart: string,
  firstEnd: string,
  secondStart: string,
  secondEnd: string,
) => {
  const aStart = timeToMinutes(firstStart);
  const aEnd = timeToMinutes(firstEnd);
  const bStart = timeToMinutes(secondStart);
  const bEnd = timeToMinutes(secondEnd);

  if (aStart === null || aEnd === null || bStart === null || bEnd === null) {
    return false;
  }

  return aStart < bEnd && bStart < aEnd;
};

export const hasValidTimeRange = (startTime: string, endTime: string) => {
  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);

  return start !== null && end !== null && start < end;
};

export const verifyClassAccess = async (user: RequestUser, classId: string) => {
  if (!user.role) return false;

  if (user.role === "student") {
    return user.studentClass?.toString() === classId.toString();
  }

  if (user.role === "parent") {
    const childInClass = await User.exists({
      role: "student",
      parents: user._id,
      studentClass: classId,
    });

    return Boolean(childInClass);
  }

  if (user.role === "teacher") {
    const [asClassTeacher, asAssignedTeacher] = await Promise.all([
      Class.exists({ _id: classId, classTeacher: user._id }),
      ClassAssignment.exists({ classId, teacherId: user._id }),
    ]);

    return Boolean(asClassTeacher || asAssignedTeacher);
  }

  return true;
};

export const ensureTeacherHasNoConflict = async ({
  teacherId,
  day,
  startTime,
  endTime,
  ignore,
}: {
  teacherId: string;
  day: string;
  startTime: string;
  endTime: string;
  ignore?: { classId: string; periodId: string };
}) => {
  const teacherTimetables = await Timetable.find({
    "schedule.periods.teacher": teacherId,
  }).select("class schedule");

  return !teacherTimetables.some((timetable) =>
    (timetable as unknown as TimetableWithSchedule).schedule.some((daySchedule) => {
      if (daySchedule.day !== day) return false;

      return daySchedule.periods.some((candidate) => {
        const samePeriod =
          ignore &&
          timetable.class.toString() === ignore.classId.toString() &&
          candidate._id?.toString() === ignore.periodId.toString();

        if (samePeriod) return false;
        if (candidate.teacher?.toString() !== teacherId.toString()) return false;

        return hasTimeOverlap(
          startTime,
          endTime,
          candidate.startTime,
          candidate.endTime,
        );
      });
    }),
  );
};

export const classHasTimeConflict = ({
  periods,
  startTime,
  endTime,
  ignorePeriodId,
  lessonsOnly = false,
}: {
  periods: TimetablePeriod[];
  startTime: string;
  endTime: string;
  ignorePeriodId?: string;
  lessonsOnly?: boolean;
}) =>
  periods.some((period) => {
    if (ignorePeriodId && period._id?.toString() === ignorePeriodId.toString()) {
      return false;
    }
    if (lessonsOnly && period.type !== "lesson") return false;

    return hasTimeOverlap(startTime, endTime, period.startTime, period.endTime);
  });

export const validateClassLessonAssignment = async ({
  classId,
  subjectId,
  teacherId,
}: {
  classId: string;
  subjectId: string;
  teacherId: string;
}): Promise<AssignmentCheck> => {
  const cls = await Class.findById(classId).select("subjects");

  if (!cls) {
    return { ok: false, status: 404, message: "Class not found" };
  }

  const classHasSubject = cls.subjects.some(
    (item) => item.toString() === subjectId.toString(),
  );

  if (!classHasSubject) {
    return {
      ok: false,
      status: 400,
      message: "This subject is not assigned to the selected class",
    };
  }

  const assignment = await ClassAssignment.exists({
    classId,
    subjectId,
    teacherId,
  });

  if (!assignment) {
    return {
      ok: false,
      status: 400,
      message: "Selected teacher is not assigned to this class/subject",
    };
  }

  return { ok: true };
};

export const findPeriodSlot = <TPeriod extends { _id?: { toString: () => string } | string }>(
  timetable: TimetableWithSchedule<TPeriod>,
  periodId: string,
) => {
  const daySchedule = timetable.schedule.find((item) =>
    item.periods.some(
      (periodItem) => periodItem._id?.toString() === periodId.toString(),
    ),
  );
  const period = daySchedule?.periods.find(
    (item) => item._id?.toString() === periodId.toString(),
  );

  return { daySchedule, period };
};
