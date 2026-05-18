import { type Request, type Response } from "express";
import User from "../models/user.ts";
import Class from "../models/class.ts";
import Exam from "../models/exam.ts";
import Submission from "../models/submissionExam.ts";
import ActivityLog from "../models/activitieslog.ts";
import Timetable from "../models/timetable.ts";
import ClassAssignment from "../models/classAssignment.ts";
import Assignment from "../models/assignment.ts";
import AssignmentSubmission from "../models/submission.ts";
import Attendance from "../models/attendance.ts";
import { calculateAttendanceRate } from "./attendance.ts";

type IdLike = {
  toString: () => string;
};

type PopulatedName = {
  name?: string;
};

type DashboardPeriod = {
  teacher?: IdLike | null;
  subject?: PopulatedName | null;
  title?: string;
  startTime: string;
};

type DashboardDaySchedule = {
  day: string;
  periods: DashboardPeriod[];
};

type DashboardTimetable = {
  class?: PopulatedName | null;
  schedule: DashboardDaySchedule[];
};

type NextClassCandidate = {
  dayOffset: number;
  startMinute: number;
  subjectName: string;
  className: string;
  startTime: string;
  day: string;
};

type PopulatedActivityUser = {
  name?: string;
};

const getTodayName = () =>
  new Date().toLocaleDateString("en-US", { weekday: "long" });

const getAuthUser = (req: Request) => req.user!;

const getPopulatedUserName = (value: unknown) => {
  const user = value as PopulatedActivityUser | null | undefined;
  return user?.name || "System";
};

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

const timeToMinutes = (time: string) => {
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

const formatTime = (time: string) => {
  const minutes = timeToMinutes(time);

  if (minutes === null) return time;

  const date = new Date();
  date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
};

const getNextTeacherClass = async (teacherId: string) => {
  const timetables = await Timetable.find({
    "schedule.periods.teacher": teacherId,
  })
    .populate("class", "name")
    .populate("schedule.periods.subject", "name code");

  const now = new Date();
  const today = getTodayName();
  const currentMinute = now.getHours() * 60 + now.getMinutes();
  const todayIndex = DAYS.indexOf(today);
  const dayOrder =
    todayIndex >= 0
      ? [...DAYS.slice(todayIndex), ...DAYS.slice(0, todayIndex)]
      : DAYS;
  const candidates: NextClassCandidate[] = [];

  (timetables as unknown as DashboardTimetable[]).forEach((timetable) => {
    timetable.schedule.forEach((daySchedule) => {
      const dayOffset = dayOrder.indexOf(daySchedule.day);

      if (dayOffset < 0) return;

      daySchedule.periods.forEach((period) => {
        if (period.teacher?.toString?.() !== teacherId.toString()) return;

        const startMinute = timeToMinutes(period.startTime);
        if (startMinute === null) return;

        if (dayOffset === 0 && startMinute < currentMinute) return;

        candidates.push({
          dayOffset,
          startMinute,
          subjectName: period.subject?.name || period.title || "Lesson",
          className: timetable.class?.name || "Class",
          startTime: period.startTime,
          day: daySchedule.day,
        });
      });
    });
  });

  candidates.sort(
    (a, b) => a.dayOffset - b.dayOffset || a.startMinute - b.startMinute,
  );

  const next = candidates[0];

  if (!next) {
    return {
      nextClass: "No upcoming classes",
      nextClassTime: "Enjoy your day!",
    };
  }

  return {
    nextClass: `${next.subjectName} - ${next.className}`,
    nextClassTime:
      next.dayOffset === 0
        ? formatTime(next.startTime)
        : `${next.day}, ${formatTime(next.startTime)}`,
  };
};

const getAverageAttendance = async () => {
  const sessions = await Attendance.find({}).select("records");
  const records = sessions.flatMap((session) => session.records);
  return calculateAttendanceRate(records);
};

const getStudentAttendance = async (studentId: string) => {
  const sessions = await Attendance.find({
    "records.studentId": studentId,
  }).select("records");
  const records = sessions.flatMap((session) =>
    session.records.filter(
      (record) => record.studentId.toString() === studentId.toString()
    )
  );
  return calculateAttendanceRate(records);
};

// @desc    Get Dashboard Statistics (Role Based)
// @route   GET /api/dashboard/stats
export const getDashboardStats = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);
    let stats = {};
    // Get last 5 activities system-wide (Admin) or personal (Others)
    const activityQuery = user.role === "admin" ? {} : { user: user._id };
    const recentActivities = await ActivityLog.find(activityQuery)
      .sort({ createdAt: -1 })
      .limit(5)
      .populate("user", "name");

    const formattedActivity = recentActivities.map(
      (log) =>
        `${getPopulatedUserName(log.user)}: ${log.action} (${new Date(
          log.createdAt
        ).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`
    );

    if (user.role === "admin") {
      const totalStudents = await User.countDocuments({ role: "student" });
      const totalTeachers = await User.countDocuments({ role: "teacher" });
      const activeExams = await Exam.countDocuments({ isActive: true });
      const avgAttendance = await getAverageAttendance();

      stats = {
        totalStudents,
        totalTeachers,
        activeExams,
        avgAttendance,
        attendanceEnabled: avgAttendance !== null,
        recentActivity: formattedActivity,
      };
    } else if (user.role === "teacher") {
      // 1. Count distinct classes where the teacher either teaches a subject or is class teacher.
      const assignedClassIds = await ClassAssignment.distinct("classId", {
        teacherId: user._id,
      });
      const classTeacherIds = await Class.distinct("_id", {
        classTeacher: user._id,
      });
      const myClassIds = new Set(
        [...assignedClassIds, ...classTeacherIds].map((id) => id.toString()),
      );
      const myClassesCount = myClassIds.size;

      // 2. Pending Grading: exam submissions + assignment submissions awaiting a grade.
      const [myExams, myAssignments] = await Promise.all([
        Exam.find({ teacher: user._id }).select("_id"),
        Assignment.find({ teacherId: user._id }).select("_id"),
      ]);
      const myExamIds = myExams.map((exam) => exam._id);
      const myAssignmentIds = myAssignments.map((assignment) => assignment._id);
      const [pendingExamGrading, pendingAssignmentGrading, nextTeacherClass] =
        await Promise.all([
          Submission.countDocuments({
            exam: { $in: myExamIds },
            score: 0,
          }),
          AssignmentSubmission.countDocuments({
            assignmentId: { $in: myAssignmentIds },
            grade: null,
          }),
          getNextTeacherClass(user._id),
        ]);
      const pendingGrading = pendingExamGrading + pendingAssignmentGrading;

      stats = {
        myClassesCount,
        pendingGrading,
        nextClass: nextTeacherClass.nextClass,
        nextClassTime: nextTeacherClass.nextClassTime,
        recentActivity: formattedActivity,
      };
    } else if (user.role === "student") {
      // 1. Assignments/Exams Due
      const nextExam = await Exam.findOne({
        class: user.studentClass,
        dueDate: { $gte: new Date() },
      }).sort({ dueDate: 1 });

      const pendingAssignments = await Exam.countDocuments({
        class: user.studentClass,
        isActive: true,
        dueDate: { $gte: new Date() },
      });
      const myAttendance = await getStudentAttendance(user._id);

      stats = {
        myAttendance,
        attendanceEnabled: myAttendance !== null,
        pendingAssignments,
        nextExam: nextExam?.title || "No upcoming exams",
        nextExamDate: nextExam
          ? new Date(nextExam.dueDate).toLocaleDateString()
          : "",
        recentActivity: formattedActivity,
      };
    }
    res.json(stats);
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};
