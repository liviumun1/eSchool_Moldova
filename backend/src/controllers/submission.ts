import type { Request, Response } from "express";
import Assignment from "../models/assignment.ts";
import type { IAssignment } from "../models/assignment.ts";
import Submission from "../models/submission.ts";

const isAssignmentOwner = (assignment: IAssignment, userId: string) => {
  return assignment.teacherId.toString() === userId.toString();
};

const getParam = (value: string | string[] | undefined) => {
  return Array.isArray(value) ? value[0] : value;
};

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Server Error";

const isDuplicateKeyError = (error: unknown) => {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
};

// POST /api/submissions/assignment/:assignmentId
export const submitAssignment = async (req: Request, res: Response) => {
  try {
    const assignmentId = getParam(req.params.assignmentId);
    const { answer } = req.body;
    const user = req.user;

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!assignmentId) {
      return res.status(400).json({ message: "Assignment id is required" });
    }

    if (!answer || !answer.trim()) {
      return res.status(400).json({ message: "Answer is required" });
    }

    const assignment = await Assignment.findById(assignmentId);

    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    const isEnrolledInAssignmentClass =
      user.studentClass?.toString() === assignment.classId.toString();

    if (!isEnrolledInAssignmentClass && user.role !== "admin") {
      return res.status(403).json({
        message: "You are not enrolled in the class for this assignment",
      });
    }

    const submission = await Submission.create({
      assignmentId,
      studentId: user._id,
      answer,
    });

    return res.status(201).json(submission);
  } catch (err: unknown) {
    if (isDuplicateKeyError(err)) {
      return res.status(400).json({
        message: "Assignment already submitted",
      });
    }

    return res.status(500).json({ message: getErrorMessage(err) });
  }
};

// GET /api/submissions/assignment/:assignmentId
export const getAssignmentSubmissions = async (req: Request, res: Response) => {
  try {
    const assignmentId = getParam(req.params.assignmentId);
    const user = req.user;

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!assignmentId) {
      return res.status(400).json({ message: "Assignment id is required" });
    }

    const assignment = await Assignment.findById(assignmentId);

    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    if (user.role !== "admin" && !isAssignmentOwner(assignment, user._id)) {
      return res.status(403).json({
        message: "You are not authorized to view these submissions",
      });
    }

    const submissions = await Submission.find({ assignmentId })
      .populate("studentId", "name email")
      .sort({ createdAt: -1 });

    return res.json(submissions);
  } catch (err: unknown) {
    return res.status(500).json({ message: getErrorMessage(err) });
  }
};

// GET /api/submissions/assignment/:assignmentId/me
export const getMyAssignmentSubmission = async (req: Request, res: Response) => {
  try {
    const assignmentId = getParam(req.params.assignmentId);
    const user = req.user;

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!assignmentId) {
      return res.status(400).json({ message: "Assignment id is required" });
    }

    const submission = await Submission.findOne({
      assignmentId,
      studentId: user._id,
    }).populate("assignmentId", "title description dueDate");

    if (!submission) {
      return res.status(404).json({ message: "Submission not found" });
    }

    return res.json(submission);
  } catch (err: unknown) {
    return res.status(500).json({ message: getErrorMessage(err) });
  }
};

// PATCH /api/submissions/:id/grade
export const gradeAssignmentSubmission = async (req: Request, res: Response) => {
  try {
    const id = getParam(req.params.id);
    const { grade } = req.body;
    const user = req.user;

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!id) {
      return res.status(400).json({ message: "Submission id is required" });
    }

    if (typeof grade !== "number" || grade < 0 || grade > 10) {
      return res.status(400).json({
        message: "Grade must be a number between 0 and 10",
      });
    }

    const submission = await Submission.findById(id);

    if (!submission) {
      return res.status(404).json({ message: "Submission not found" });
    }

    const assignment = await Assignment.findById(submission.assignmentId);

    if (!assignment) {
      return res.status(404).json({ message: "Assignment not found" });
    }

    if (user.role !== "admin" && !isAssignmentOwner(assignment, user._id)) {
      return res.status(403).json({
        message: "You are not authorized to grade this submission",
      });
    }

    submission.grade = grade;
    await submission.save();

    return res.json(submission);
  } catch (err: unknown) {
    return res.status(500).json({ message: getErrorMessage(err) });
  }
};
