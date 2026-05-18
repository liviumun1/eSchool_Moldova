import type { Request, Response } from "express";
import Attendance from "../models/attendance.ts";
import Class from "../models/class.ts";
import ClassAssignment from "../models/classAssignment.ts";
import Timetable from "../models/timetable.ts";
import User from "../models/user.ts";
import LessonSession from "../models/lessonSession.ts";
import type { AttendanceStatus } from "../models/attendance.ts";

type IdLike = {
  _id?: { toString: () => string } | string;
  toString?: () => string;
};

type SessionQuery = {
  classId: string;
  subjectId: string;
  date: Date;
  teacherId?: string;
  startTime?: string;
};

type AttendanceRecordInput = {
  studentId?: IdLike;
  status?: AttendanceStatus;
  note?: string;
};

type SavedAttendanceRecord = {
  studentId?: IdLike;
  status?: AttendanceStatus;
  note?: string;
};

type AttendancePayload = {
  lessonSessionId?: unknown;
  classId: string;
  subjectId: string;
  date: Date;
  teacherId: unknown;
  records: {
    studentId: string;
    status: AttendanceStatus;
    note?: string;
  }[];
};

type LessonSessionValue = IdLike & {
  teacherId?: IdLike;
};

const VALID_STATUSES = new Set<AttendanceStatus>([
  "present",
  "absent",
  "late",
  "excused",
]);

const getObjectId = (value: unknown) => {
  const candidate = value as IdLike | null | undefined;
  return candidate?._id?.toString?.() || candidate?.toString?.();
};

const getLessonSessionTeacherId = (value: unknown) => {
  const session = value as LessonSessionValue | null | undefined;
  return getObjectId(session?.teacherId);
};

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Server Error";

export const normalizeAttendanceDate = (value?: string | Date) => {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return null;

  date.setHours(0, 0, 0, 0);
  return date;
};

export const calculateAttendanceRate = (records: { status: string }[]) => {
  const counted = records.filter((record) => record.status !== "excused");
  if (counted.length === 0) return null;

  const attended = counted.filter((record) =>
    ["present", "late"].includes(record.status)
  ).length;

  return Number(((attended / counted.length) * 100).toFixed(1));
};

const canManageAttendance = async (
  user: NonNullable<Request["user"]>,
  classId: string,
  subjectId: string,
) => {
  if (user.role === "admin") return true;

  if (user.role !== "teacher") return false;

  const [asClassTeacher, asAssignedTeacher] = await Promise.all([
    Class.exists({ _id: classId, classTeacher: user._id }),
    ClassAssignment.exists({ classId, subjectId, teacherId: user._id }),
  ]);

  return Boolean(asClassTeacher || asAssignedTeacher);
};

const getClassStudents = async (classId: string) => {
  return User.find({
    role: "student",
    studentClass: classId,
    isActive: true,
  })
    .select("_id name email")
    .sort({ name: 1 });
};

const getDayName = (date: Date) =>
  date.toLocaleDateString("en-US", { weekday: "long" });

const findScheduledLesson = async (
  classId: string,
  subjectId: string,
  date: Date,
  teacherId?: string,
  startTime?: string,
) => {
  const timetable = await Timetable.findOne({ class: classId }).select(
    "schedule"
  );
  const daySchedule = timetable?.schedule.find(
    (item) => item.day === getDayName(date)
  );

  if (!daySchedule) return null;

  return (
    daySchedule.periods.find((period) => {
      if (period.type !== "lesson") return false;
      if (getObjectId(period.subject) !== subjectId.toString()) return false;
      if (teacherId && getObjectId(period.teacher) !== teacherId.toString()) {
        return false;
      }
      if (startTime && period.startTime !== startTime) return false;
      return true;
    }) || null
  );
};

const resolveLessonSession = async (
  classId: string,
  subjectId: string,
  date: Date,
  teacherId?: string,
  startTime?: string,
) => {
  const sessionQuery: SessionQuery = { classId, subjectId, date };

  if (teacherId) sessionQuery.teacherId = teacherId;
  if (startTime) sessionQuery.startTime = startTime;

  const existingSession = await LessonSession.findOne(sessionQuery)
    .populate("classId", "name")
    .populate("subjectId", "name code")
    .populate("teacherId", "name email")
    .sort({ startTime: 1 });

  if (existingSession) return existingSession;

  const scheduledLesson = await findScheduledLesson(
    classId,
    subjectId,
    date,
    teacherId,
    startTime
  );

  if (!scheduledLesson) return null;

  const session = await LessonSession.findOneAndUpdate(
    {
      classId,
      subjectId,
      date,
      startTime: scheduledLesson.startTime,
    },
    {
      $setOnInsert: {
        classId,
        subjectId,
        teacherId: scheduledLesson.teacher,
        timetablePeriodId: getObjectId(scheduledLesson),
        date,
        day: getDayName(date),
        startTime: scheduledLesson.startTime,
        endTime: scheduledLesson.endTime,
        status: "scheduled",
      },
    },
    { returnDocument: "after", upsert: true, runValidators: true }
  )
    .populate("classId", "name")
    .populate("subjectId", "name code")
    .populate("teacherId", "name email");

  return session;
};

export const getAttendance = async (req: Request, res: Response) => {
  try {
    const user = req.user;
    const { classId, subjectId, startTime } = req.query;
    const date = normalizeAttendanceDate(req.query.date as string | undefined);

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!classId || !subjectId || typeof classId !== "string" || typeof subjectId !== "string") {
      return res.status(400).json({ message: "classId and subjectId are required" });
    }

    if (!date) {
      return res.status(400).json({ message: "Invalid date" });
    }

    const allowed = await canManageAttendance(user, classId, subjectId);
    if (!allowed) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const existingAttendance = await Attendance.findOne({
      classId,
      subjectId,
      date,
    })
      .populate("lessonSessionId")
      .populate("records.studentId", "name email")
      .populate("teacherId", "name email")
      .populate("classId", "name")
      .populate("subjectId", "name code");
    const lessonSession =
      existingAttendance?.lessonSessionId ||
      (await resolveLessonSession(
        classId,
        subjectId,
        date,
        user.role === "teacher" ? user._id : undefined,
        typeof startTime === "string" ? startTime : undefined
      ));

    if (!lessonSession && !existingAttendance) {
      return res.status(400).json({
        message:
          "No scheduled lesson exists for this class, subject and date",
      });
    }

    const students = await getClassStudents(classId);
    const attendance = existingAttendance;

    const savedByStudent = new Map(
      (attendance?.records || []).map((record: SavedAttendanceRecord) => [
        getObjectId(record.studentId),
        record,
      ])
    );
    const records = students.map((student) => {
      const saved = savedByStudent.get(student._id.toString());
      return {
        studentId: student,
        status: saved?.status || "present",
        note: saved?.note || "",
      };
    });

    return res.json({
      attendance,
      lessonSession,
      classId,
      subjectId,
      date,
      records,
      summary: {
        total: records.length,
        rate: calculateAttendanceRate(records),
      },
    });
  } catch (error: unknown) {
    return res.status(500).json({ message: getErrorMessage(error) });
  }
};

export const saveAttendance = async (req: Request, res: Response) => {
  try {
    const user = req.user;
    const { classId, subjectId, records, startTime } = req.body;
    const date = normalizeAttendanceDate(req.body.date);

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!classId || !subjectId || !date || !Array.isArray(records)) {
      return res.status(400).json({
        message: "classId, subjectId, date and records are required",
      });
    }

    const allowed = await canManageAttendance(user, classId, subjectId);
    if (!allowed) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const existingAttendance = await Attendance.findOne({
      classId,
      subjectId,
      date,
    }).populate("lessonSessionId");
    const lessonSession =
      existingAttendance?.lessonSessionId ||
      (await resolveLessonSession(
        classId,
        subjectId,
        date,
        user.role === "teacher" ? user._id : undefined,
        typeof startTime === "string" ? startTime : undefined
      ));

    if (!lessonSession && !existingAttendance) {
      return res.status(400).json({
        message:
          "No scheduled lesson exists for this class, subject and date",
      });
    }

    const cls = await Class.findById(classId).select("subjects");
    if (!cls) {
      return res.status(404).json({ message: "Class not found" });
    }

    const classHasSubject = cls.subjects.some(
      (item) => item.toString() === subjectId.toString()
    );
    if (!classHasSubject) {
      return res.status(400).json({
        message: "This subject is not assigned to the selected class",
      });
    }

    const studentIds = await User.find({
      role: "student",
      studentClass: classId,
      isActive: true,
    }).distinct("_id");
    const validStudentIds = new Set(studentIds.map((id) => id.toString()));
    const normalizedRecords = records.map((record: AttendanceRecordInput) => {
      const studentId = getObjectId(record.studentId);
      const status = record.status || "present";

      if (!studentId || !validStudentIds.has(studentId)) {
        throw new Error("Attendance includes a student outside this class");
      }

      if (!VALID_STATUSES.has(status)) {
        throw new Error("Invalid attendance status");
      }

      return {
        studentId,
        status,
        note: record.note?.trim() || undefined,
      };
    });

    const attendanceFilter = existingAttendance?._id
      ? { _id: existingAttendance._id }
      : lessonSession
        ? { lessonSessionId: lessonSession._id }
        : { classId, subjectId, date };
    const attendancePayload: AttendancePayload = {
        lessonSessionId: lessonSession?._id,
        classId,
        subjectId,
        date,
        teacherId: getLessonSessionTeacherId(lessonSession) || user._id,
        records: normalizedRecords,
      };

    const attendance = await Attendance.findOneAndUpdate(
      attendanceFilter,
      attendancePayload,
      { returnDocument: "after", upsert: true, runValidators: true }
    )
      .populate("lessonSessionId")
      .populate("records.studentId", "name email")
      .populate("teacherId", "name email")
      .populate("classId", "name")
      .populate("subjectId", "name code");

    if (lessonSession?._id) {
      await LessonSession.findByIdAndUpdate(lessonSession._id, {
        status: "completed",
      });
    }

    return res.json({
      attendance,
      lessonSession,
      summary: {
        total: normalizedRecords.length,
        rate: calculateAttendanceRate(normalizedRecords),
      },
    });
  } catch (error: unknown) {
    const errorMessage = getErrorMessage(error);
    const status = ["Invalid attendance status", "Attendance includes"].some(
      (message) => errorMessage.includes(message)
    )
      ? 400
      : 500;
    return res.status(status).json({ message: errorMessage });
  }
};

export const getMyAttendanceSummary = async (req: Request, res: Response) => {
  try {
    const user = req.user;

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (user.role !== "student") {
      return res.status(403).json({ message: "Not authorized" });
    }

    const sessions = await Attendance.find({
      "records.studentId": user._id,
    })
      .select("date records classId subjectId teacherId lessonSessionId")
      .populate("lessonSessionId")
      .populate("classId", "name")
      .populate("subjectId", "name code")
      .populate("teacherId", "name email")
      .sort({ date: -1 });
    const records = sessions.flatMap((session) =>
      session.records.filter(
        (record) => record.studentId.toString() === user._id.toString()
      )
    );
    const present = records.filter((record) => record.status === "present").length;
    const late = records.filter((record) => record.status === "late").length;
    const absent = records.filter((record) => record.status === "absent").length;
    const excused = records.filter((record) => record.status === "excused").length;
    const recent = sessions
      .map((session) => {
        const record = session.records.find(
          (item) => item.studentId.toString() === user._id.toString()
        );

        if (!record) return null;

        return {
          date: session.date,
          status: record.status,
          note: record.note,
          classId: session.classId,
          subjectId: session.subjectId,
          teacherId: session.teacherId,
          lessonSessionId: session.lessonSessionId,
        };
      })
      .filter(Boolean)
      .slice(0, 10);

    return res.json({
      total: records.length,
      rate: calculateAttendanceRate(records),
      counts: {
        present,
        late,
        absent,
        excused,
      },
      recent,
    });
  } catch (error: unknown) {
    return res.status(500).json({ message: getErrorMessage(error) });
  }
};
