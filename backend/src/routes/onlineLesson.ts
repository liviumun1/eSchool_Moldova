import express from "express";

import {
  generateOnlineLessonLinks,
  getOnlineLessons,
} from "../controllers/onlineLesson.ts";
import { authorize, protect } from "../middleware/auth.ts";

const router = express.Router();

router.get(
  "/",
  protect,
  authorize(["teacher", "student", "admin", "parent"]),
  getOnlineLessons,
);

router.post(
  "/generate",
  protect,
  authorize(["teacher", "admin"]),
  generateOnlineLessonLinks,
);

export default router;
