import type { Request, Response } from "express";
import Assignment from "../models/assignment.ts";
import Submission from "../models/submission.ts";
import User from "../models/user.ts";

const getAverage = (grades: number[]) => {
  if (grades.length === 0) return null;

  const total = grades.reduce((sum, grade) => sum + grade, 0);
  return Number((total / grades.length).toFixed(2));
};

type PopulatedAssignmentSummary = {
  classId?: unknown;
  subjectId?: unknown;
  teacherId?: unknown;
};

const hasPopulatedAssignmentSummary = (
  value: unknown,
): value is PopulatedAssignmentSummary => {
  if (!value || typeof value !== "object") return false;

  const assignment = value as PopulatedAssignmentSummary;
  return Boolean(assignment.classId && assignment.subjectId && assignment.teacherId);
};

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Server Error";

export const getCatalog = async (req: Request, res: Response) => {
  try {
    const user = req.user;

    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const submissionQuery: Record<string, unknown> = {};

    if (user.role === "student") {
      submissionQuery.studentId = user._id;
    }

    if (user.role === "teacher") {
      const assignmentIds = await Assignment.find({
        teacherId: user._id,
      }).distinct("_id");

      submissionQuery.assignmentId = { $in: assignmentIds };
    }

    if (user.role === "parent") {
      const childIds = await User.find({
        role: "student",
        parents: user._id,
      }).distinct("_id");

      submissionQuery.studentId = { $in: childIds };
    }

    const submissions = await Submission.find(submissionQuery)
      .populate("studentId", "name email")
      .populate({
        path: "assignmentId",
        select: "title classId subjectId teacherId dueDate",
        populate: [
          { path: "classId", select: "name" },
          { path: "subjectId", select: "name code" },
          { path: "teacherId", select: "name email" },
        ],
      })
      .sort({ createdAt: -1 });

    const catalogEntries = submissions.filter((submission) => {
      return (
        hasPopulatedAssignmentSummary(submission.assignmentId) &&
        submission.studentId
      );
    });

    const gradedSubmissions = catalogEntries.filter(
      (submission) => typeof submission.grade === "number",
    );
    const grades = gradedSubmissions.map((submission) => submission.grade!);

    return res.json({
      entries: catalogEntries,
      summary: {
        total: catalogEntries.length,
        graded: gradedSubmissions.length,
        pending: catalogEntries.length - gradedSubmissions.length,
        average: getAverage(grades),
      },
    });
  } catch (err: unknown) {
    return res.status(500).json({ message: getErrorMessage(err) });
  }
};
