import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import express, {
  type Application,
  type ErrorRequestHandler,
  type Request,
  type Response,
} from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import { serve } from "inngest/express";

import assignmentRouter from "./routes/assignment.ts";
import academicYearRouter from "./routes/academicYear.ts";
import attendanceRouter from "./routes/attendance.ts";
import catalogRouter from "./routes/catalog.ts";
import classAssignmentRouter from "./routes/classAssignment.ts";
import classRouter from "./routes/class.ts";
import dashboardRouter from "./routes/dashboard.ts";
import examRouter from "./routes/exam.ts";
import logsRouter from "./routes/activitieslog.ts";
import onlineLessonRouter from "./routes/onlineLesson.ts";
import studyMaterialRouter from "./routes/studyMaterial.ts";
import subjectRouter from "./routes/subject.ts";
import submissionRouter from "./routes/submission.ts";
import timetableRouter from "./routes/timetable.ts";
import userRoutes from "./routes/user.ts";
import { connectDB } from "./config/db.ts";
import {
  generateExam,
  generateTimeTable,
  handleExamSubmission,
} from "./inngest/functions.ts";
import { inngest } from "./inngest/index.ts";

dotenv.config();

const app: Application = express();
const PORT = Number(process.env.PORT) || 5000;
const isDevelopment = process.env.STAGE === "development";

const registerCoreMiddleware = (server: Application) => {
  server.use(helmet());
  server.use(express.json());
  server.use(express.urlencoded({ extended: true }));
  server.use(cookieParser());

  if (isDevelopment) {
    server.use(morgan("dev"));
  }

  server.use(
    cors({
      origin: process.env.CLIENT_URL,
      credentials: true,
    })
  );
};

const registerRoutes = (server: Application) => {
  server.get("/", (_req: Request, res: Response) => {
    res.status(200).json({
      service: "lms-api",
      status: "ok",
      timestamp: new Date().toISOString(),
    });
  });

  server.use("/api/academic-years", academicYearRouter);
  server.use("/api/activities", logsRouter);
  server.use("/api/assignments", assignmentRouter);
  server.use("/api/attendance", attendanceRouter);
  server.use("/api/catalog", catalogRouter);
  server.use("/api/classes", classRouter);
  server.use("/api/class-assignments", classAssignmentRouter);
  server.use("/api/dashboard", dashboardRouter);
  server.use("/api/exams", examRouter);
  server.use("/api/online-lessons", onlineLessonRouter);
  server.use("/api/study-materials", studyMaterialRouter);
  server.use("/api/subjects", subjectRouter);
  server.use("/api/submissions", submissionRouter);
  server.use("/api/timetables", timetableRouter);
  server.use("/api/users", userRoutes);
  server.use(
    "/api/inngest",
    serve({
      client: inngest,
      functions: [generateTimeTable, generateExam, handleExamSubmission],
    })
  );
};

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;

  res.status(statusCode).json({
    message: err.message,
    stack: process.env.NODE_ENV === "production" ? undefined : err.stack,
  });
};

registerCoreMiddleware(app);
registerRoutes(app);
app.use(errorHandler);

connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
  });
});
