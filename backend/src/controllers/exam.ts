import { type Request, type Response } from "express";
import { logActivity } from "../utils/activitieslog.ts";
import Exam from "../models/exam.ts";
import Subject from "../models/subject.ts";
import Submission from "../models/submissionExam.ts";
import { inngest } from "../inngest/index.ts";
import {
  canCreateExamFor,
  canManageExam,
  getObjectId,
  gradeExamAnswers,
  normalizeQuestions,
} from "../services/exam.ts";

const getAuthUser = (req: Request) => req.user!;

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Server Error";

// @desc    Trigger AI Exam Generation
// @route   POST /api/exams/generate
export const triggerExamGeneration = async (req: Request, res: Response) => {
  try {
    const {
      title,
      subject,
      class: classId,
      duration,
      dueDate,
      topic,
      difficulty,
      count,
    } = req.body;
    const subjectDoc = await Subject.findById(subject);
    if (!subjectDoc)
      return res.status(404).json({ message: "Subject not found" });

    const user = getAuthUser(req);
    const allowed = await canCreateExamFor(user, classId, subject);

    if (!allowed) {
      return res.status(403).json({
        message: "You can create exams only for subjects assigned to this class",
      });
    }

    const teacherId = user._id;
    const draftExam = await Exam.create({
      title: title || `Auto-Generated: ${topic}`,
      subject,
      class: classId,
      teacher: teacherId,
      duration: duration || 60,
      dueDate: dueDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Default 1 week
      isActive: false, // Draft mode
      questions: [], // Empty for now, Inngest will fill this
    });

    const userId = user._id;
    await logActivity({
      userId,
      action: `User triggered exam generation: ${draftExam._id}`,
    });

    await inngest.send({
      name: "exam/generate",
      data: {
        examId: draftExam._id,
        topic,
        subjectName: subjectDoc.name,
        difficulty: difficulty || "Medium",
        count: count || 10,
      },
    });
    res.status(202).json({
      message: "Exam generation started.",
      examId: draftExam._id,
    });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};

// @desc    Create/Publish Exam we won't use it
// @route   POST /api/exams
export const createExam = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);
    const allowed = await canCreateExamFor(user, req.body.class, req.body.subject);

    if (!allowed) {
      return res.status(403).json({
        message: "You can create exams only for subjects assigned to this class",
      });
    }

    const exam = await Exam.create({
      ...req.body,
      teacher: user._id,
    });
    const userId = user._id;
    await logActivity({ userId, action: "User created a new exam" });
    res.status(201).json(exam);
  } catch (error: unknown) {
    res.status(500).json({ message: getErrorMessage(error) });
  }
};

// @desc    Get Exams (Student sees available, Teacher sees created)
// @route   GET /api/exams
export const getExams = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);
    let query = {};

    if (user.role === "student") {
      query = { class: user.studentClass, isActive: true };
    } else if (user.role === "teacher") {
      query = { teacher: user._id };
    }

    const exams = await Exam.find(query)
      .populate("subject", "name")
      .populate("class", "name section")
      .select("-questions.correctAnswer");

    res.json(exams);
  } catch (error: unknown) {
    res.status(500).json({ message: getErrorMessage(error) });
  }
};

// @desc    Get exam by id
// @route   POST /api/exams/:id
export const getExamById = async (req: Request, res: Response) => {
  try {
    const examId = req.params.id;
    const user = getAuthUser(req);

    let query = Exam.findById(examId)
      .populate("subject", "name code")
      .populate("class", "name section")
      .populate("teacher", "name email");

    if (user.role === "teacher" || user.role === "admin") {
      query = query.select("+questions.correctAnswer");
    }

    const exam = await query;

    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    if (user.role === "student") {
      const examClassId = exam.class._id
        ? exam.class._id.toString()
        : exam.class.toString();
      const userClassId = user.studentClass ? user.studentClass.toString() : "";

      if (examClassId !== userClassId) {
        return res
          .status(403)
          .json({ message: "You are not authorized to view this exam." });
      }
    } else if (user.role === "teacher" && !canManageExam(user, exam)) {
      return res
        .status(403)
        .json({ message: "You are not authorized to view this exam." });
    }

    res.json(exam);
  } catch (error: unknown) {
    if (error instanceof Error && error.name === "CastError") {
      return res.status(400).json({ message: "Invalid exam ID" });
    }

    return res.status(500).json({ message: "Internal server error" });
  }
};

// @desc    Toggle Exam Status (Active/Inactive)
// @route   PATCH /api/exams/:id/status
// @access  Private (Teacher/Admin)
export const toggleExamStatus = async (req: Request, res: Response) => {
  try {
    const examId = req.params.id;
    const user = getAuthUser(req);

    const exam = await Exam.findById(examId);

    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    if (!canManageExam(user, exam)) {
      return res
        .status(403)
        .json({ message: "Not authorized to modify this exam" });
    }

    exam.isActive = !exam.isActive;
    await exam.save();
    const userId = user._id;
    await logActivity({ userId, action: "User toggled exam status" });
    res.json({
      message: `Exam is now ${exam.isActive ? "Active" : "Inactive"}`,
      _id: exam._id,
      isActive: exam.isActive,
    });
  } catch (error: unknown) {
    res.status(500).json({ message: getErrorMessage(error) });
  }
};

// @desc    Submit & Auto-Grade Exam let these happen inside inngest
// @route   POST /api/exams/:id/submit
export const submitExam = async (req: Request, res: Response) => {
  try {
    const { answers } = req.body;
    const user = getAuthUser(req);
    const studentId = user._id;
    const examId = req.params.id;

    if (typeof examId !== "string") {
      return res.status(400).json({ message: "Exam id is required" });
    }

    const exam = await Exam.findById(examId).select("+questions.correctAnswer");
    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    if (getObjectId(exam.class) !== user.studentClass?.toString()) {
      return res.status(403).json({ message: "This exam is not for your class" });
    }

    if (!exam.isActive || new Date() > new Date(exam.dueDate)) {
      return res.status(400).json({ message: "This exam is closed" });
    }

    if (!Array.isArray(answers)) {
      return res.status(400).json({ message: "Answers are required" });
    }

    const existingSubmission = await Submission.findOne({
      exam: examId,
      student: studentId,
    });

    if (existingSubmission) {
      return res.status(400).json({ message: "Exam already submitted" });
    }

    const grading = gradeExamAnswers({
      questions: exam.questions,
      answers,
    });

    if (!grading.ok) {
      return res.status(400).json({ message: grading.message });
    }

    const submission = await Submission.create({
      exam: examId,
      student: studentId,
      answers,
      score: grading.score,
    });

    const userId = user._id;
    await logActivity({ userId, action: "User submitted an exam" });

    res.status(201).json({
      message: "Exam submitted successfully.",
      submission,
      score: grading.score,
      totalPoints: grading.totalPoints,
    });
  } catch (error: unknown) {
    res.status(500).json({ message: getErrorMessage(error) });
  }
};

// @desc    Get Exam Results (For Student)
// @route   GET /api/exams/:id/result
export const getExamResult = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);
    const studentId = user._id;
    const examId = req.params.id;

    if (user.role !== "student") {
      return res.status(403).json({ message: "Not authorized" });
    }

    const submission = await Submission.findOne({
      exam: examId,
      student: studentId,
    }).populate({
      path: "exam",
      select: "title questions._id questions.correctAnswer",
    });
    if (!submission) {
      return res.status(404).json({ message: "No submission found" });
    }

    res.json(submission);
  } catch (error: unknown) {
    res.status(500).json({ message: getErrorMessage(error) });
  }
};

// @desc    Replace exam questions after teacher review
// @route   PATCH /api/exams/:id/questions
export const updateExamQuestions = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);
    const exam = await Exam.findById(req.params.id).select("+questions.correctAnswer");

    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    if (!canManageExam(user, exam)) {
      return res.status(403).json({ message: "Not authorized to modify this exam" });
    }

    const submissionCount = await Submission.countDocuments({ exam: exam._id });
    if (submissionCount > 0) {
      return res.status(400).json({
        message: "Questions cannot be changed after students have submitted",
      });
    }

    exam.set("questions", normalizeQuestions(req.body.questions));
    await exam.save();

    await logActivity({
      userId: user._id,
      action: `Updated exam questions: ${exam._id}`,
    });

    const updatedExam = await Exam.findById(exam._id)
      .select("+questions.correctAnswer")
      .populate("subject", "name code")
      .populate("class", "name section")
      .populate("teacher", "name email");

    return res.json(updatedExam);
  } catch (error: unknown) {
    const message = getErrorMessage(error);
    const status = message.includes("required") ||
      message.includes("options") ||
      message.includes("Correct answer") ||
      message.includes("points")
      ? 400
      : 500;
    return res.status(status).json({ message });
  }
};

// @desc    Delete an exam and its submissions
// @route   DELETE /api/exams/:id
export const deleteExam = async (req: Request, res: Response) => {
  try {
    const user = getAuthUser(req);
    const exam = await Exam.findById(req.params.id);

    if (!exam) {
      return res.status(404).json({ message: "Exam not found" });
    }

    if (!canManageExam(user, exam)) {
      return res.status(403).json({ message: "Not authorized to delete this exam" });
    }

    await Promise.all([
      Submission.deleteMany({ exam: exam._id }),
      exam.deleteOne(),
    ]);

    await logActivity({
      userId: user._id,
      action: `Deleted exam: ${exam.title}`,
    });

    return res.json({ message: "Exam deleted" });
  } catch (error: unknown) {
    return res.status(500).json({ message: getErrorMessage(error) });
  }
};
