import express from "express";
import {
  getAssignmentSubmissions,
  getMyAssignmentSubmission,
  gradeAssignmentSubmission,
  submitAssignment,
} from "../controllers/submission.ts";
import { authorize, protect } from "../middleware/auth.ts";

const submissionRouter = express.Router();

submissionRouter.post(
  "/assignment/:assignmentId",
  protect,
  authorize(["student", "admin"]),
  submitAssignment
);

submissionRouter.get(
  "/assignment/:assignmentId",
  protect,
  authorize(["teacher", "admin"]),
  getAssignmentSubmissions
);

submissionRouter.get(
  "/assignment/:assignmentId/me",
  protect,
  authorize(["student", "admin"]),
  getMyAssignmentSubmission
);

submissionRouter.patch(
  "/:id/grade",
  protect,
  authorize(["teacher", "admin"]),
  gradeAssignmentSubmission
);

export default submissionRouter;
