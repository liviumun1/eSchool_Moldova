import type { Request, Response } from "express";
import Assignment from "../models/assignment.ts";
import ClassAssignment from "../models/classAssignment.ts";
import User from "../models/user.ts";

const getParam = (value: string | string[] | undefined) => {
  return Array.isArray(value) ? value[0] : value;
};

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Server Error";

export const createAssignment = async (req: Request, res: Response) => {
  try {
    const { title, description, classId, subjectId, dueDate } = req.body;

    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const teacherId = req.user._id;

    const allowed = await ClassAssignment.findOne({
      classId,
      subjectId,
      teacherId,
    });

    if (!allowed) {
      return res.status(403).json({
        message: "You are not assigned to this class/subject",
      });
    }

    const assignment = await Assignment.create({
      title,
      description,
      classId,
      subjectId,
      teacherId,
      dueDate,
    });

    return res.status(201).json(assignment);
  } catch (err: unknown) {
    return res.status(500).json({ message: getErrorMessage(err) });
  }
};

export const getAssignmentsByClass = async (req: Request, res: Response) => {
  try {
    const classId = getParam(req.params.classId);

    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!classId) {
      return res.status(400).json({ message: "Class id is required" });
    }

    if (
      req.user.role === "student" &&
      req.user.studentClass?.toString() !== classId.toString()
    ) {
      return res.status(403).json({
        message: "You are not authorized to view assignments for this class",
      });
    }

    if (req.user.role === "parent") {
      const childInClass = await User.exists({
        role: "student",
        parents: req.user._id,
        studentClass: classId,
      });

      if (!childInClass) {
        return res.status(403).json({
          message: "You are not authorized to view assignments for this class",
        });
      }
    }

    if (req.user.role === "teacher") {
      const allowed = await ClassAssignment.findOne({
        classId,
        teacherId: req.user._id,
      });

      if (!allowed) {
        return res.status(403).json({
          message: "You are not assigned to this class",
        });
      }
    }

    const assignments = await Assignment.find({ classId })
      .populate("teacherId", "name email")
      .populate("subjectId", "name");

    return res.json(assignments);
  } catch (err: unknown) {
    return res.status(500).json({ message: getErrorMessage(err) });
  }
};

export const deleteAssignment = async (req: Request, res: Response) => {
  try {
    const id = getParam(req.params.id);

    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!id) {
      return res.status(400).json({ message: "Assignment id is required" });
    }

    const assignment = await Assignment.findById(id);

    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    if (
      req.user.role !== "admin" &&
      assignment.teacherId.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        message: "You are not authorized to delete this assignment",
      });
    }

    await assignment.deleteOne();

    return res.json({ message: "Deleted successfully" });
  } catch (err: unknown) {
    return res.status(500).json({ message: getErrorMessage(err) });
  }
};
