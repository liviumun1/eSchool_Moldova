import express from "express";
import {
  createTimetablePeriod,
  deleteTimetablePeriod,
  generateTimetable,
  getClassLessonSessions,
  getTeacherTimetable,
  getTimetable,
  updateTimetablePeriod,
} from "../controllers/timetable.ts";
import { protect, authorize } from "../middleware/auth.ts";

const timeRouter = express.Router();

// Generate: Admin only (costs money/resources)
timeRouter.post("/generate", protect, authorize(["admin"]), generateTimetable);

timeRouter.get(
  "/teacher/me",
  protect,
  authorize(["teacher"]),
  getTeacherTimetable
);

timeRouter.post(
  "/:classId/periods",
  protect,
  authorize(["admin"]),
  createTimetablePeriod
);

timeRouter.patch(
  "/:classId/periods/:periodId",
  protect,
  authorize(["admin"]),
  updateTimetablePeriod
);

timeRouter.delete(
  "/:classId/periods/:periodId",
  protect,
  authorize(["admin"]),
  deleteTimetablePeriod
);

timeRouter.get("/sessions/:classId", protect, getClassLessonSessions);
timeRouter.get("/:classId/sessions", protect, getClassLessonSessions);

// View: Everyone (Students need to see their schedule)
timeRouter.get("/:classId", protect, getTimetable);

export default timeRouter;
