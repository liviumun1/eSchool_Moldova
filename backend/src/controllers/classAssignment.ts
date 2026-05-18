import type { Request, Response } from "express";
import ClassAssignment from "../models/classAssignment.ts";
import Class from "../models/class.ts";
import User from "../models/user.ts";
import Subject from "../models/subject.ts";

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Server Error";

export const assignTeacherToClassSubject = async (req: Request, res: Response) => {
  try {
    const { classId, teacherId, subjectId } = req.body;

    const cls = await Class.findById(classId);
    const teacher = await User.findById(teacherId);
    const subject = await Subject.findById(subjectId);

    if (!cls || !teacher || !subject) {
      return res.status(404).json({ message: "Class, teacher or subject not found" });
    }

    if (teacher.role !== "teacher") {
      return res.status(400).json({ message: "Selected user is not a teacher" });
    }

    const teacherCanTeachSubject = teacher.teacherSubject?.some(
      (id) => id.toString() === subjectId.toString()
    );

    if (!teacherCanTeachSubject) {
      return res.status(400).json({
        message: "Teacher is not assigned to this subject",
      });
    }

    const existing = await ClassAssignment.findOne({
      classId,
      teacherId,
      subjectId,
    });

    if (existing) {
      return res.status(400).json({ message: "Assignment already exists" });
    }

    const subjectAssignment = await ClassAssignment.findOne({
      classId,
      subjectId,
    });

    if (subjectAssignment) {
      return res.status(400).json({
        message: "This subject already has a teacher in this class",
      });
    }

    const assignment = await ClassAssignment.create({
      classId,
      teacherId,
      subjectId,
    });

    await Class.updateOne(
      { _id: classId },
      { $addToSet: { subjects: subjectId } }
    );

    const populated = await assignment.populate([
      { path: "teacherId", select: "name email" },
      { path: "subjectId", select: "name code" },
      { path: "classId", select: "name" },
    ]);

    res.status(201).json(populated);
  } catch (err: unknown) {
    res.status(500).json({ message: getErrorMessage(err) });
  }
};

export const removeTeacherFromClassSubject = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const deleted = await ClassAssignment.findByIdAndDelete(id);

    if (!deleted) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    const stillAssigned = await ClassAssignment.exists({
      classId: deleted.classId,
      subjectId: deleted.subjectId,
    });

    if (!stillAssigned) {
      await Class.updateOne(
        { _id: deleted.classId },
        { $pull: { subjects: deleted.subjectId } }
      );
    }

    res.json({ message: "Assignment removed successfully" });
  } catch (err: unknown) {
    res.status(500).json({ message: getErrorMessage(err) });
  }
};

export const getClassAssignmentsByClass = async (req: Request, res: Response) => {
  try {
    const { classId } = req.params;

    const assignments = await ClassAssignment.find({ classId })
      .populate("teacherId", "name email")
      .populate("subjectId", "name code");

    res.json(assignments);
  } catch (err: unknown) {
    res.status(500).json({ message: getErrorMessage(err) });
  }
};

export const getTeacherAssignments = async (req: Request, res: Response) => {
  try {
    const { teacherId } = req.params;
    const user = req.user;

    if (!teacherId) {
      return res.status(400).json({ message: "Teacher id is required" });
    }

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (user.role === "teacher" && user._id.toString() !== teacherId.toString()) {
      return res.status(403).json({ message: "Not authorized" });
    }

    const assignments = await ClassAssignment.find({ teacherId })
      .populate("classId", "name")
      .populate("subjectId", "name code");

    res.json(assignments);
  } catch (err: unknown) {
    res.status(500).json({ message: getErrorMessage(err) });
  }
};
