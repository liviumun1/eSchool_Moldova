import express from "express";
import {
  assignTeacherToClassSubject,
  removeTeacherFromClassSubject,
  getClassAssignmentsByClass,
  getTeacherAssignments,
} from "../controllers/classAssignment.ts";
import { authorize, protect } from "../middleware/auth.ts";

const router = express.Router();

router.post("/", protect, authorize(["admin"]), assignTeacherToClassSubject);

router.delete("/:id", protect, authorize(["admin"]), removeTeacherFromClassSubject);

router.get(
  "/class/:classId",
  protect,
  authorize(["admin", "teacher"]),
  getClassAssignmentsByClass
);

router.get(
  "/teacher/:teacherId",
  protect,
  authorize(["admin", "teacher"]),
  getTeacherAssignments
);

export default router;
