import { type Request, type Response } from "express";
import { type AnyBulkWriteOperation } from "mongoose";

import AcademicYear from "../models/academidYear.ts";
import Class from "../models/class.ts";
import ClassAssignment from "../models/classAssignment.ts";
import LessonSession, { type ILessonSession } from "../models/lessonSession.ts";
import { materializePastLessonSessions } from "../services/lessonSessions.ts";
import { getParam, verifyClassAccess } from "../services/timetable.ts";

const DEFAULT_DAYS = 14;
const MAX_DAYS = 60;

type SessionQuery = {
  classId?: string | { $in: string[] };
  teacherId?: string;
  date: {
    $gte: Date;
  };
};

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Server Error";

const getDateOnly = (value: Date) => {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
};

const parseDays = (value: unknown) => {
  const parsed = Number(value || DEFAULT_DAYS);
  if (!Number.isFinite(parsed)) return DEFAULT_DAYS;
  return Math.min(Math.max(Math.round(parsed), 1), MAX_DAYS);
};

const createMeetCode = (value: string) => {
  const alphabet = "abcdefghijklmnopqrstuvwxyz";
  let hash = 0;

  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }

  const letters = Array.from({ length: 10 }, (_, index) => {
    const offset = (hash + index * 17 + (hash >> (index % 8))) % alphabet.length;
    return alphabet[offset];
  });

  return `${letters.slice(0, 3).join("")}-${letters
    .slice(3, 7)
    .join("")}-${letters.slice(7).join("")}`;
};

const getAccessibleClassIds = async (
  req: Request,
  requestedClassId?: string,
) => {
  const user = req.user;
  const currentYear = await AcademicYear.findOne({ isCurrent: true }).select(
    "_id",
  );

  if (!user) {
    return { error: { status: 401, message: "Unauthorized" } };
  }

  if (!currentYear) {
    return { error: { status: 404, message: "No current academic year found" } };
  }

  if (user.role === "admin") {
    if (requestedClassId) {
      const currentClass = await Class.exists({
        _id: requestedClassId,
        academicYear: currentYear._id,
      });

      if (!currentClass) {
        return {
          error: {
            status: 400,
            message: "Selected class is not in the current academic year",
          },
        };
      }
    }

    return { classIds: requestedClassId ? [requestedClassId] : [] };
  }

  if (user.role === "student") {
    if (!user.studentClass) {
      return { error: { status: 400, message: "Student has no class assigned" } };
    }

    if (requestedClassId && requestedClassId !== user.studentClass.toString()) {
      return { error: { status: 403, message: "Access denied" } };
    }

    return { classIds: [user.studentClass.toString()] };
  }

  if (user.role === "parent") {
    if (!requestedClassId) {
      return { classIds: [] };
    }

    const allowed = await verifyClassAccess(user, requestedClassId);
    if (!allowed) {
      return { error: { status: 403, message: "Access denied" } };
    }

    return { classIds: [requestedClassId] };
  }

  if (user.role === "teacher") {
    if (requestedClassId) {
      const allowed = await verifyClassAccess(user, requestedClassId);
      const currentClass = await Class.exists({
        _id: requestedClassId,
        academicYear: currentYear._id,
      });

      if (!allowed || !currentClass) {
        return { error: { status: 403, message: "Access denied" } };
      }

      return { classIds: [requestedClassId] };
    }

    const assignedClassIds = await ClassAssignment.find({
      teacherId: user._id,
    }).distinct("classId");
    const currentClasses = await Class.find({
      _id: { $in: assignedClassIds },
      academicYear: currentYear._id,
    }).select("_id");

    return { classIds: currentClasses.map((item) => item._id.toString()) };
  }

  return { error: { status: 403, message: "Access denied" } };
};

const getLessonsForRequest = async ({
  req,
  days,
  classIds,
}: {
  req: Request;
  days: number;
  classIds: string[];
}) => {
  const user = req.user!;
  const today = getDateOnly(new Date());
  const query: SessionQuery = {
    date: { $gte: today },
  };

  if (classIds.length > 0) {
    query.classId = { $in: classIds };
  }

  if (user.role === "teacher") {
    query.teacherId = user._id;
  }

  return LessonSession.find(query)
    .populate("classId", "name")
    .populate("subjectId", "name code")
    .populate("teacherId", "name email")
    .sort({ date: 1, startTime: 1 })
    .limit(200);
};

export const getOnlineLessons = async (req: Request, res: Response) => {
  try {
    const classId = getParam(req.query.classId as string | string[] | undefined);
    const days = parseDays(req.query.days);
    const access = await getAccessibleClassIds(req, classId);

    if ("error" in access && access.error) {
      return res.status(access.error.status).json({ message: access.error.message });
    }

    if (access.classIds.length === 0 && req.user?.role !== "teacher") {
      return res.json({ lessons: [] });
    }

    await Promise.all(
      access.classIds.map((item) =>
        materializePastLessonSessions(item, { futureDays: days }),
      ),
    );

    const lessons = await getLessonsForRequest({
      req,
      days,
      classIds: access.classIds,
    });

    return res.json({ lessons });
  } catch (error: unknown) {
    return res.status(500).json({ message: getErrorMessage(error) });
  }
};

export const generateOnlineLessonLinks = async (
  req: Request,
  res: Response,
) => {
  try {
    const user = req.user;
    const classId = getParam(req.body.classId);
    const days = parseDays(req.body.days);

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (user.role !== "admin" && user.role !== "teacher") {
      return res.status(403).json({ message: "Only teachers and admins can generate links" });
    }

    const access = await getAccessibleClassIds(req, classId);

    if ("error" in access && access.error) {
      return res.status(access.error.status).json({ message: access.error.message });
    }

    if (access.classIds.length === 0) {
      return res.status(400).json({ message: "Select a class before generating links" });
    }

    await Promise.all(
      access.classIds.map((item) =>
        materializePastLessonSessions(item, { futureDays: days }),
      ),
    );

    const sessions = await getLessonsForRequest({
      req,
      days,
      classIds: access.classIds,
    });

    const operations: AnyBulkWriteOperation<ILessonSession>[] = sessions
      .filter((session) => !session.meetingUrl)
      .map((session) => {
        const code = createMeetCode(session._id.toString());

        return {
          updateOne: {
            filter: { _id: session._id },
            update: {
              $set: {
                meetingProvider: "google-meet",
                meetingCode: code,
                meetingUrl: `https://meet.google.com/${code}`,
                meetingGeneratedAt: new Date(),
              },
            },
          },
        };
      });

    if (operations.length > 0) {
      await LessonSession.bulkWrite(operations, { ordered: false });
    }

    const lessons = await getLessonsForRequest({
      req,
      days,
      classIds: access.classIds,
    });

    return res.json({
      generated: operations.length,
      lessons,
    });
  } catch (error: unknown) {
    return res.status(500).json({ message: getErrorMessage(error) });
  }
};
