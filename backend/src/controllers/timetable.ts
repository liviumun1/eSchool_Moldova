import { type Request, type Response } from "express";
import { logActivity } from "../utils/activitieslog.ts";
import { inngest } from "../inngest/index.ts";
import Timetable from "../models/timetable.ts";
import AcademicYear from "../models/academidYear.ts";
import LessonSession from "../models/lessonSession.ts";
import { materializePastLessonSessions } from "../services/lessonSessions.ts";
import {
  classHasTimeConflict,
  ensureTeacherHasNoConflict,
  findPeriodSlot,
  getParam,
  hasValidTimeRange,
  timeToMinutes,
  validateClassLessonAssignment,
  verifyClassAccess,
} from "../services/timetable.ts";

type TeacherSchedulePeriod = {
  _id?: unknown;
  subject?: unknown;
  teacher?: { _id?: { toString: () => string } | string };
  startTime: string;
  endTime: string;
};

type TeacherDaySchedule = {
  day: string;
  periods: TeacherSchedulePeriod[];
};

type TeacherTimetableView = {
  class?: unknown;
  schedule: TeacherDaySchedule[];
};

type TimetableSettings = {
  startTime?: string;
  endTime?: string;
  periods?: number;
  lessonDuration?: number;
  shortBreakDuration?: number;
  lunchBreakDuration?: number;
  lunchAfterPeriod?: number;
};

type PopulatableQuery = {
  populate: (path: string, select?: string) => PopulatableQuery;
};

const getDocumentId = (value: unknown) =>
  (value as { _id?: { toString: () => string } | string })?._id?.toString?.();

const toPlainObject = (value: unknown) => {
  const maybeDocument = value as { toObject?: () => unknown } | null | undefined;
  return maybeDocument?.toObject?.() || value || {};
};

const getAuthUser = (req: Request) => req.user!;

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Server Error";

const populateTimetable = <TQuery extends PopulatableQuery>(query: TQuery) =>
  query
    .populate("class", "name")
    .populate("schedule.periods.subject", "name code")
    .populate("schedule.periods.teacher", "name email");

const getTimetableEndMinute = (settings: TimetableSettings) => {
  const start = settings.startTime ? timeToMinutes(settings.startTime) : null;
  const end = settings.endTime ? timeToMinutes(settings.endTime) : null;
  const periods = Number(settings?.periods || 0);
  const lessonDuration = Number(settings?.lessonDuration || 45);
  const shortBreakDuration = Number(settings?.shortBreakDuration ?? 10);
  const lunchBreakDuration = Number(settings?.lunchBreakDuration ?? 30);
  const lunchAfterPeriod = Number(settings?.lunchAfterPeriod || 4);

  if (
    start === null ||
    end === null ||
    periods < 1 ||
    lessonDuration < 1 ||
    shortBreakDuration < 1 ||
    lunchBreakDuration < 1
  ) {
    return null;
  }

  let cursor = start;
  for (let index = 1; index <= periods; index += 1) {
    cursor += lessonDuration;

    if (index === periods) break;
    cursor +=
      index === lunchAfterPeriod ? lunchBreakDuration : shortBreakDuration;
  }

  return cursor <= end ? cursor : null;
};

// @desc    Generate a Timetable using AI
// @route   POST /api/timetables/generate
// @access  Private/Admin
export const generateTimetable = async (req: Request, res: Response) => {
  try {
    const { classId, academicYearId, settings } = req.body;
    const academicYear = await AcademicYear.findById(academicYearId).select(
      "timetableStructure"
    );

    if (!academicYear) {
      return res.status(404).json({ message: "Academic year not found" });
    }

    const yearStructure = toPlainObject(academicYear.timetableStructure);
    const effectiveSettings = {
      ...(settings || {}),
      ...yearStructure,
    };

    if (!getTimetableEndMinute(effectiveSettings)) {
      return res.status(400).json({
        message:
          "Timetable settings do not fit between start time and end time",
      });
    }

    await inngest.send({
      name: "generate/timetable",
      data: {
        classId,
        academicYearId,
        settings: effectiveSettings,
      },
    });
    const userId = getAuthUser(req)._id;
    await logActivity({
      userId,
      action: `Requested timetable generation for class ID: ${classId}`,
    });
    res.status(200).json({ message: "Timetable generation initiated" });
  } catch (error: unknown) {
    res.status(500).json({ message: getErrorMessage(error) });
  }
};

// @desc    Add one lesson to a timetable manually
// @route   POST /api/timetables/:classId/periods
// @access  Private/Admin
export const createTimetablePeriod = async (req: Request, res: Response) => {
  try {
    const classId = getParam(req.params.classId);
    const { day, subjectId, teacherId, startTime, endTime } = req.body;

    if (!classId) {
      return res.status(400).json({ message: "Class is required" });
    }

    if (!day || !subjectId || !teacherId || !startTime || !endTime) {
      return res.status(400).json({
        message: "Day, subject, teacher, start time and end time are required",
      });
    }

    if (!hasValidTimeRange(startTime, endTime)) {
      return res.status(400).json({ message: "Invalid lesson time" });
    }

    const assignmentCheck = await validateClassLessonAssignment({
      classId,
      subjectId,
      teacherId,
    });

    if (!assignmentCheck.ok) {
      return res
        .status(assignmentCheck.status || 400)
        .json({ message: assignmentCheck.message });
    }

    const timetable = await Timetable.findOne({ class: classId });

    if (!timetable) {
      return res.status(404).json({ message: "Timetable not found" });
    }

    const daySchedule = timetable.schedule.find((item) => item.day === day);

    if (!daySchedule) {
      return res.status(400).json({ message: "Invalid timetable day" });
    }

    const classConflict = classHasTimeConflict({
      periods: daySchedule.periods,
      startTime,
      endTime,
      lessonsOnly: true,
    });

    if (classConflict) {
      return res.status(400).json({
        message: "This class already has another lesson at this time",
      });
    }

    const teacherAvailable = await ensureTeacherHasNoConflict({
      teacherId,
      day,
      startTime,
      endTime,
    });

    if (!teacherAvailable) {
      return res.status(400).json({
        message: "Teacher already has another lesson at this time",
      });
    }

    daySchedule.periods.push({
      type: "lesson",
      subject: subjectId,
      teacher: teacherId,
      startTime,
      endTime,
    } as never);

    await timetable.save();

    const updated = await populateTimetable(Timetable.findById(timetable._id));

    return res.status(201).json(updated);
  } catch (error: unknown) {
    res.status(500).json({ message: getErrorMessage(error) });
  }
};

// @desc    Get Timetable by Class
// @route   GET /api/timetables/:classId
export const getTimetable = async (req: Request, res: Response) => {
  try {
    const classId = getParam(req.params.classId);
    const user = req.user;

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!classId) {
      return res.status(400).json({ message: "Class id is required" });
    }

    const canAccessClass = await verifyClassAccess(user, classId);

    if (!canAccessClass) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const timetable = await Timetable.findOne({ class: classId })
      .populate("schedule.periods.subject", "name code")
      .populate("schedule.periods.teacher", "name email");

    if (!timetable)
      return res.status(404).json({ message: "Timetable not found" });

    res.json(timetable);
  } catch (error: unknown) {
    res.status(500).json({ message: getErrorMessage(error) });
  }
};

// @desc    Get logged-in teacher timetable across assigned classes
// @route   GET /api/timetables/teacher/me
export const getTeacherTimetable = async (req: Request, res: Response) => {
  try {
    const user = req.user;

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (user.role !== "teacher") {
      return res.status(403).json({ message: "Not authorized" });
    }

    const timetables = await Timetable.find({
      "schedule.periods.teacher": user._id,
    })
      .populate("class", "name")
      .populate("schedule.periods.subject", "name code")
      .populate("schedule.periods.teacher", "name email");

    const scheduleByDay = new Map<string, TeacherSchedulePeriod[]>();

    (timetables as unknown as TeacherTimetableView[]).forEach((timetable) => {
      timetable.schedule.forEach((daySchedule) => {
        const teacherPeriods = daySchedule.periods
          .filter(
            (period) =>
              period.teacher?._id?.toString() === user._id.toString(),
          )
          .map((period) => ({
            _id: period._id,
            subject: period.subject,
            teacher: period.teacher,
            startTime: period.startTime,
            endTime: period.endTime,
            class: timetable.class,
          }));

        if (teacherPeriods.length === 0) return;

        const current = scheduleByDay.get(daySchedule.day) || [];
        scheduleByDay.set(daySchedule.day, [...current, ...teacherPeriods]);
      });
    });

    const schedule = Array.from(scheduleByDay.entries()).map(
      ([day, periods]) => ({
        day,
        periods: periods.sort((a, b) => a.startTime.localeCompare(b.startTime)),
      }),
    );

    res.json({ schedule });
  } catch (error: unknown) {
    res.status(500).json({ message: getErrorMessage(error) });
  }
};

// @desc    Get concrete lesson sessions for a class
// @route   GET /api/timetables/:classId/sessions
// @access  Private
export const getClassLessonSessions = async (req: Request, res: Response) => {
  try {
    const classId = getParam(req.params.classId);
    const user = req.user;
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!classId) {
      return res.status(400).json({ message: "Class id is required" });
    }

    const canAccessClass = await verifyClassAccess(user, classId);

    if (!canAccessClass) {
      return res.status(403).json({ message: "Not authorized" });
    }

    await materializePastLessonSessions(classId);

    const sessions = await LessonSession.find({ classId })
      .populate("classId", "name")
      .populate("subjectId", "name code")
      .populate("teacherId", "name email")
      .sort({ date: -1, startTime: -1 })
      .limit(limit);

    return res.json({ sessions });
  } catch (error: unknown) {
    return res.status(500).json({ message: getErrorMessage(error) });
  }
};

// @desc    Update one timetable period manually
// @route   PATCH /api/timetables/:classId/periods/:periodId
// @access  Private/Admin
export const updateTimetablePeriod = async (req: Request, res: Response) => {
  try {
    const classId = getParam(req.params.classId);
    const periodId = getParam(req.params.periodId);
    const { day, subjectId, teacherId, startTime, endTime, type } = req.body;
    const periodType = type === "break" || type === "lunch" ? type : "lesson";

    if (!classId || !periodId) {
      return res.status(400).json({ message: "Class and period are required" });
    }

    if (!day || !startTime || !endTime) {
      return res.status(400).json({
        message: "Day, start time and end time are required",
      });
    }

    if (!hasValidTimeRange(startTime, endTime)) {
      return res.status(400).json({ message: "Invalid lesson time" });
    }

    const timetable = await Timetable.findOne({ class: classId });

    if (!timetable) {
      return res.status(404).json({ message: "Timetable not found" });
    }

    const targetDaySchedule = timetable.schedule.find((item) => item.day === day);
    const { daySchedule: currentDaySchedule, period } = findPeriodSlot(
      timetable,
      periodId
    );

    if (!currentDaySchedule || !period) {
      return res.status(404).json({ message: "Period not found" });
    }

    if (!targetDaySchedule) {
      return res.status(400).json({ message: "Invalid timetable day" });
    }

    const classConflict = classHasTimeConflict({
      periods: targetDaySchedule.periods,
      startTime,
      endTime,
      ignorePeriodId: periodId,
    });

    if (classConflict) {
      return res.status(400).json({
        message: "This class already has another period at this time",
      });
    }

    if (periodType !== "lesson") {
      const periodObjectId = getDocumentId(period);
      period.type = periodType;
      period.title = periodType === "lunch" ? "Lunch break" : "Break";
      period.startTime = startTime;
      period.endTime = endTime;
      period.subject = undefined;
      period.teacher = undefined;

      if (currentDaySchedule.day !== targetDaySchedule.day) {
        currentDaySchedule.periods = currentDaySchedule.periods.filter(
          (item) => getDocumentId(item) !== periodObjectId
        );
        targetDaySchedule.periods.push(period);
      }

      await timetable.save();

      const updated = await populateTimetable(Timetable.findById(timetable._id));

      return res.json(updated);
    }

    if (!subjectId || !teacherId) {
      return res.status(400).json({
        message: "Subject and teacher are required for lessons",
      });
    }

    const assignmentCheck = await validateClassLessonAssignment({
      classId,
      subjectId,
      teacherId,
    });

    if (!assignmentCheck.ok) {
      return res
        .status(assignmentCheck.status || 400)
        .json({ message: assignmentCheck.message });
    }

    const teacherAvailable = await ensureTeacherHasNoConflict({
      teacherId,
      day,
      startTime,
      endTime,
      ignore: { classId, periodId },
    });

    if (!teacherAvailable) {
      return res.status(400).json({
        message: "Teacher already has another lesson at this time",
      });
    }

    period.type = "lesson";
    period.subject = subjectId;
    period.teacher = teacherId;
    period.startTime = startTime;
    period.endTime = endTime;
    period.title = undefined;

    if (currentDaySchedule.day !== targetDaySchedule.day) {
      const periodObjectId = getDocumentId(period);
      currentDaySchedule.periods = currentDaySchedule.periods.filter(
        (item) => getDocumentId(item) !== periodObjectId
      );
      targetDaySchedule.periods.push(period);
    }

    await timetable.save();

    const updated = await populateTimetable(Timetable.findById(timetable._id));

    return res.json(updated);
  } catch (error: unknown) {
    res.status(500).json({ message: getErrorMessage(error) });
  }
};

// @desc    Delete one lesson from a timetable
// @route   DELETE /api/timetables/:classId/periods/:periodId
// @access  Private/Admin
export const deleteTimetablePeriod = async (req: Request, res: Response) => {
  try {
    const classId = getParam(req.params.classId);
    const periodId = getParam(req.params.periodId);

    if (!classId || !periodId) {
      return res.status(400).json({ message: "Class and lesson are required" });
    }

    const timetable = await Timetable.findOne({ class: classId });

    if (!timetable) {
      return res.status(404).json({ message: "Timetable not found" });
    }

    const { daySchedule } = findPeriodSlot(timetable, periodId);

    if (!daySchedule) {
      return res.status(404).json({ message: "Lesson not found" });
    }

    daySchedule.periods = daySchedule.periods.filter(
      (item) => getDocumentId(item) !== periodId.toString()
    );

    await timetable.save();

    const updated = await populateTimetable(Timetable.findById(timetable._id));

    return res.json(updated);
  } catch (error: unknown) {
    res.status(500).json({ message: getErrorMessage(error) });
  }
};
