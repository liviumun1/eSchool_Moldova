import express from "express";
import {
  getAttendance,
  getMyAttendanceSummary,
  saveAttendance,
} from "../controllers/attendance.ts";
import { authorize, protect } from "../middleware/auth.ts";

const attendanceRouter = express.Router();

attendanceRouter.get(
  "/",
  protect,
  authorize(["teacher", "admin"]),
  getAttendance
);

attendanceRouter.post(
  "/",
  protect,
  authorize(["teacher", "admin"]),
  saveAttendance
);

attendanceRouter.get(
  "/me/summary",
  protect,
  authorize(["student"]),
  getMyAttendanceSummary
);

export default attendanceRouter;
