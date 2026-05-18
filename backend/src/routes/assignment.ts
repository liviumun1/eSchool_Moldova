import express from "express";
import {
  createAssignment,
  getAssignmentsByClass,
  deleteAssignment,
} from "../controllers/assignment.ts";
import { authorize, protect } from "../middleware/auth.ts";

const router = express.Router();

router.post("/", protect, authorize(["teacher", "admin"]), createAssignment);

router.get(
  "/class/:classId",
  protect,
  authorize(["teacher", "student", "admin", "parent"]),
  getAssignmentsByClass
);

router.delete("/:id", protect, authorize(["teacher", "admin"]), deleteAssignment);

export default router;
