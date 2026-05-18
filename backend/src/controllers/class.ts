import { type Request, type Response } from "express";
import Class from "../models/class.ts";
import type { IClass } from "../models/class.ts";
import { logActivity } from "../utils/activitieslog.ts";
import mongoose from "mongoose";
import ClassAssignment from "../models/classAssignment.ts";
import User from "../models/user.ts";

const CLASS_POPULATE = [
  { path: "academicYear", select: "name" },
  { path: "classTeacher", select: "name email" },
  { path: "subjects", select: "name code" },
];

type ClassDocumentWithObject = Pick<IClass, "_id"> & {
  toObject: () => Record<string, unknown>;
};

const getAuthUser = (req: Request) => req.user!;

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Server Error";

const parsePagination = (req: Request) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100);

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

const ensureTeacherUser = async (teacherId?: string | null) => {
  if (!teacherId) return null;

  const teacher = await User.findById(teacherId).select("_id role");

  if (!teacher || teacher.role !== "teacher") {
    return "Class teacher must be a teacher user.";
  }

  return null;
};

const getClassSearchQuery = async (req: Request) => {
  const query: Record<string, unknown> = {};
  const search = typeof req.query.search === "string" ? req.query.search : "";

  if (search.trim()) {
    query.name = { $regex: search.trim(), $options: "i" };
  }

  if (req.user?.role === "teacher") {
    const assignedClassIds = await ClassAssignment.distinct("classId", {
      teacherId: req.user._id,
    });

    query.$or = [
      { classTeacher: req.user._id },
      { _id: { $in: assignedClassIds } },
    ];
  }

  return query;
};

const withStudentCounts = async (classes: ClassDocumentWithObject[]) => {
  const classIds = classes.map((cls) => cls._id);
  const studentCounts = await User.aggregate([
    {
      $match: {
        role: "student",
        studentClass: { $in: classIds },
      },
    },
    {
      $group: {
        _id: "$studentClass",
        count: { $sum: 1 },
      },
    },
  ]);
  const countByClassId = new Map(
    studentCounts.map((item) => [item._id.toString(), item.count]),
  );

  return classes.map((cls) => ({
    ...cls.toObject(),
    studentsCount: countByClassId.get(cls._id.toString()) || 0,
  }));
};

export const createClass = async (req: Request, res: Response) => {
  try {
    const { name, academicYear, classTeacher, capacity } = req.body;

    const existingClass = await Class.findOne({ name, academicYear });
    if (existingClass) {
      return res.status(400).json({
        message:
          "Class with this name already exists for the specified academic year.",
      });
    }

    const teacherError = await ensureTeacherUser(classTeacher);
    if (teacherError) {
      return res.status(400).json({ message: teacherError });
    }

    const newClass = await Class.create({
      name,
      academicYear,
      classTeacher,
      subjects: [],
      capacity,
    });

    await logActivity({
      userId: getAuthUser(req)._id,
      action: `Created new class: ${newClass.name}`,
    });

    const populatedClass = await newClass.populate(CLASS_POPULATE);

    res.status(201).json(populatedClass);
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};

export const getAllClasses = async (req: Request, res: Response) => {
  try {
    const { page, limit, skip } = parsePagination(req);
    const query = await getClassSearchQuery(req);

    const [total, classes] = await Promise.all([
      Class.countDocuments(query),
      Class.find(query)
        .populate(CLASS_POPULATE)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
    ]);

    const classesWithStudentCounts = await withStudentCounts(classes);

    res.json({
      classes: classesWithStudentCounts,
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

export const updateClass = async (req: Request, res: Response) => {
  try {
    const classId = new mongoose.Types.ObjectId(req.params.id as string);
    const { name, academicYear, classTeacher, capacity } = req.body;

    const teacherError = await ensureTeacherUser(classTeacher);
    if (teacherError) {
      return res.status(400).json({ message: teacherError });
    }

    const updatePayload: Record<string, unknown> = {};
    if ("name" in req.body) updatePayload.name = name;
    if ("academicYear" in req.body) updatePayload.academicYear = academicYear;
    if ("classTeacher" in req.body) updatePayload.classTeacher = classTeacher;
    if ("capacity" in req.body) updatePayload.capacity = capacity;

    const updatedClass = await Class.findByIdAndUpdate(
      classId,
      updatePayload,
      {
        returnDocument: "after",
        runValidators: true,
      }
    ).populate(CLASS_POPULATE);

    if (!updatedClass) {
      return res.status(404).json({ message: "Class not found" });
    }

    await logActivity({
      userId: getAuthUser(req)._id,
      action: `Updated class: ${updatedClass.name}`,
    });

    return res.status(200).json(updatedClass);
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};

export const deleteClass = async (req: Request, res: Response) => {
  try {
    const deletedClass = await Class.findByIdAndDelete(req.params.id);

    if (!deletedClass) {
      return res.status(404).json({ message: "Class not found" });
    }

    await logActivity({
      userId: getAuthUser(req)._id,
      action: `Deleted class: ${deletedClass.name}`,
    });

    res.json({ message: "Class removed" });
  } catch (error: unknown) {
    res.status(500).json({ message: getErrorMessage(error) });
  }
};
