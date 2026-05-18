import { type Request, type Response } from "express";
import { logActivity } from "../utils/activitieslog.ts";
import Subject from "../models/subject.ts";
import type { ISubject } from "../models/subject.ts";
import User from "../models/user.ts";
import ClassAssignment from "../models/classAssignment.ts";

interface SubjectPayload {
  name?: string;
  code?: string;
  teacher?: string[];
  isActive?: boolean;
}

const SUBJECT_TEACHER_SELECT = "_id name email";

type IdLike = {
  _id?: { toString: () => string } | string;
  toString?: () => string;
};

type TeacherSummary = {
  _id?: unknown;
  name?: string;
  email?: string;
  teacherSubject?: IdLike[];
};

type SubjectWithObject = ISubject & {
  toObject?: () => Record<string, unknown>;
};

type ClassAssignmentWithTeacher = {
  subjectId?: IdLike;
  teacherId?: TeacherSummary;
};

const getObjectId = (value: unknown) => {
  const candidate = value as IdLike | null | undefined;
  return candidate?._id?.toString?.() || candidate?.toString?.();
};

const getAuthUser = (req: Request) => req.user!;

const parsePagination = (req: Request) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100);

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

const normalizeSubjectPayload = (item: SubjectPayload) => ({
  name: item.name?.trim(),
  code: item.code?.trim().toUpperCase(),
  isActive: item.isActive,
  teacher: Array.isArray(item.teacher) ? item.teacher : [],
});

const getSubjectSearchQuery = (req: Request) => {
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const query: Record<string, unknown> = {};

  if (search) {
    query.$or = [
      { name: { $regex: search, $options: "i" } },
      { code: { $regex: search, $options: "i" } },
    ];
  }

  return query;
};

const validateTeacherIds = async (teacherIds: string[]) => {
  if (teacherIds.length === 0) {
    return "Each subject must have at least one teacher";
  }

  const count = await User.countDocuments({
    _id: { $in: teacherIds },
    role: "teacher",
  });

  return count === teacherIds.length ? null : "Selected teacher does not exist";
};

const syncSubjectTeachers = async (
  subjectId: unknown,
  previousTeacherIds: string[],
  nextTeacherIds: string[],
) => {
  const previous = new Set(previousTeacherIds.map((id) => id.toString()));
  const next = new Set(nextTeacherIds.map((id) => id.toString()));
  const removed = [...previous].filter((id) => !next.has(id));
  const added = [...next].filter((id) => !previous.has(id));

  if (removed.length > 0) {
    await User.updateMany(
      { _id: { $in: removed } },
      { $pull: { teacherSubject: subjectId } },
    );
  }

  if (added.length > 0) {
    await User.updateMany(
      { _id: { $in: added } },
      { $addToSet: { teacherSubject: subjectId } },
    );
  }
};

const attachTeachersFromUsers = async (subjects: SubjectWithObject[]) => {
  const subjectIds = subjects.map((item) => item._id.toString());
  const teachers = await User.find({
    role: "teacher",
    teacherSubject: { $in: subjectIds },
  }).select(`${SUBJECT_TEACHER_SELECT} teacherSubject`);
  const classAssignments = await ClassAssignment.find({
    subjectId: { $in: subjectIds },
  })
    .select("subjectId teacherId")
    .populate("teacherId", SUBJECT_TEACHER_SELECT);
  const teacherMap = new Map<string, TeacherSummary[]>();

  (teachers as unknown as TeacherSummary[]).forEach((teacher) => {
    teacher.teacherSubject?.forEach((subjectId) => {
      const key = getObjectId(subjectId);
      if (!key) return;
      const current = teacherMap.get(key) || [];
      current.push({
        _id: teacher._id,
        name: teacher.name,
        email: teacher.email,
      });
      teacherMap.set(key, current);
    });
  });

  (classAssignments as unknown as ClassAssignmentWithTeacher[]).forEach((assignment) => {
    const key = getObjectId(assignment.subjectId);
    const teacher = assignment.teacherId;

    if (!key || !teacher) return;

    const current = teacherMap.get(key) || [];
    current.push({
      _id: teacher._id,
      name: teacher.name,
      email: teacher.email,
    });
    teacherMap.set(key, current);
  });

  return subjects.map((item) => {
    const plain = item.toObject ? item.toObject() : item;
    const bySubject = Array.isArray(plain.teacher) ? plain.teacher : [];
    const byUser = teacherMap.get(plain._id.toString()) || [];
    const teachersById = new Map<string, unknown>();

    [...bySubject, ...byUser].forEach((teacher) => {
      const id = getObjectId(teacher);
      if (!id) return;
      teachersById.set(id, teacher);
    });

    return {
      ...plain,
      teacher: [...teachersById.values()],
    };
  });
};

const createManySubjects = async (
  payload: SubjectPayload[],
  userId: string,
  res: Response,
) => {
  const subjectsPayload = payload.map(normalizeSubjectPayload);
  const invalidSubject = subjectsPayload.find(
    (item) => !item.name || !item.code,
  );

  if (invalidSubject) {
    return res.status(400).json({
      message: "Each subject must include name and code",
    });
  }

  for (const item of subjectsPayload) {
    const teacherError = await validateTeacherIds(item.teacher);
    if (teacherError) {
      return res.status(400).json({ message: teacherError });
    }
  }

  const subjectsToCreate = subjectsPayload.map((item) => ({
    name: item.name as string,
    code: item.code as string,
    isActive: item.isActive,
    teacher: item.teacher,
  }));
  const codes = subjectsToCreate.map((item) => item.code);
  const duplicateCodes = codes.filter(
    (code, index) => codes.indexOf(code) !== index,
  );

  if (duplicateCodes.length > 0) {
    return res.status(400).json({
      message: `Duplicate subject codes in request: ${[
        ...new Set(duplicateCodes),
      ].join(", ")}`,
    });
  }

  const existingSubjects = await Subject.find({ code: { $in: codes } });

  if (existingSubjects.length > 0) {
    return res.status(400).json({
      message: `Subject codes already exist: ${existingSubjects
        .map((item) => item.code)
        .join(", ")}`,
    });
  }

  const createdSubjects = await Subject.insertMany(subjectsToCreate);

  await Promise.all(
    createdSubjects.map((item, index) =>
      syncSubjectTeachers(item._id, [], subjectsToCreate[index]?.teacher || []),
    ),
  );

  await logActivity({
    userId,
    action: `Created ${createdSubjects.length} subjects`,
  });

  return res.status(201).json({
    subjects: createdSubjects,
    created: createdSubjects.length,
  });
};

export const createSubject = async (req: Request, res: Response) => {
  try {
    const userId = getAuthUser(req)._id;

    if (Array.isArray(req.body)) {
      return createManySubjects(req.body, userId, res);
    }

    const { name, code, teacher, isActive } = normalizeSubjectPayload(req.body);

    if (!name || !code) {
      return res.status(400).json({ message: "Name and code are required" });
    }

    const teacherError = await validateTeacherIds(teacher);
    if (teacherError) {
      return res.status(400).json({ message: teacherError });
    }

    const subjectExists = await Subject.findOne({ code });
    if (subjectExists) {
      return res.status(400).json({ message: "Subject code already exists" });
    }
    const newSubject = await Subject.create({
      name,
      code,
      isActive,
      teacher,
    });
    if (newSubject) {
      await syncSubjectTeachers(newSubject._id, [], teacher);
      await logActivity({
        userId,
        action: `Created subject: ${newSubject.name}`,
      });
      res.status(201).json(newSubject);
    }
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};

export const getAllSubjects = async (req: Request, res: Response) => {
  try {
    const { page, limit, skip } = parsePagination(req);
    const query = getSubjectSearchQuery(req);

    const [total, subjects] = await Promise.all([
      Subject.countDocuments(query),
      Subject
        .find(query)
        .populate("teacher", "name email")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
    ]);
    const subjectsWithTeachers = await attachTeachersFromUsers(subjects);

    res.json({
      subjects: subjectsWithTeachers,
      pagination: {
        total,
        page,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};

export const updateSubject = async (req: Request, res: Response) => {
  try {
    const { name, code, teacher, isActive } = normalizeSubjectPayload(req.body);
    const currentSubject = await Subject.findById(req.params.id);

    if (!currentSubject) {
      return res.status(404).json({ message: "Subject not found" });
    }

    const teacherError = await validateTeacherIds(teacher);
    if (teacherError) {
      return res.status(400).json({ message: teacherError });
    }

    const updatedSubject = await Subject.findByIdAndUpdate(
      req.params.id,
      {
        name,
        code,
        isActive,
        teacher,
      },
      { returnDocument: "after", runValidators: true }
    );
    const userId = getAuthUser(req)._id;
    await syncSubjectTeachers(
      req.params.id,
      (currentSubject.teacher || []).map((id) => id.toString()),
      teacher,
    );
    await logActivity({
      userId,
      action: `Updated subject: ${updatedSubject?.name}`,
    });

    res.json(updatedSubject);
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};

export const deleteSubject = async (req: Request, res: Response) => {
  try {
    const deletedSubject = await Subject.findByIdAndDelete(req.params.id);
    if (!deletedSubject) {
      return res.status(404).json({ message: "Subject not found" });
    }
    const userId = getAuthUser(req)._id;
    await logActivity({
      userId,
      action: `Deleted subject: ${deletedSubject.name}`,
    });
    await syncSubjectTeachers(
      deletedSubject._id,
      (deletedSubject.teacher || []).map((id) => id.toString()),
      [],
    );
    res.json({ message: "Subject deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};
