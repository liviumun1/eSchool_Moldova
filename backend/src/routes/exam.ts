import express from "express";
import {
  triggerExamGeneration,
  getExams,
  submitExam,
  getExamById,
  toggleExamStatus,
  getExamResult,
  updateExamQuestions,
  deleteExam,
} from "../controllers/exam.ts";
import { protect, authorize } from "../middleware/auth.ts";

const examRouter = express.Router();

examRouter.post(
  "/generate",
  protect,
  authorize(["teacher", "admin"]),
  triggerExamGeneration
);

examRouter.get(
  "/",
  protect,
  authorize(["teacher", "student", "admin"]),
  getExams
);

examRouter.post(
  "/:id/submit",
  protect,
  authorize(["student"]),
  submitExam
);

examRouter.patch(
  "/:id/status",
  protect,
  authorize(["teacher", "admin"]),
  toggleExamStatus
);

examRouter.patch(
  "/:id/questions",
  protect,
  authorize(["teacher", "admin"]),
  updateExamQuestions
);

examRouter.delete(
  "/:id",
  protect,
  authorize(["teacher", "admin"]),
  deleteExam
);

examRouter.get(
  "/:id/result",
  protect,
  authorize(["student"]),
  getExamResult
);

examRouter.get(
  "/:id",
  protect,
  authorize(["teacher", "student", "admin"]),
  getExamById
);

export default examRouter;
