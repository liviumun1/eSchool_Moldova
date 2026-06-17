import express from "express";
import fs from "node:fs";
import path from "node:path";
import multer from "multer";
import {
  deleteStudyMaterial,
  downloadStudyMaterial,
  getStudyMaterials,
  uploadStudyMaterial,
} from "../controllers/studyMaterial.ts";
import { authorize, protect } from "../middleware/auth.ts";

const uploadDir = path.resolve("uploads", "study-materials");
fs.mkdirSync(uploadDir, { recursive: true });

const safeFileName = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/[^\w.\-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 120);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const parsed = path.parse(file.originalname);
    const baseName = safeFileName(parsed.name) || "material";
    const ext = safeFileName(parsed.ext.toLowerCase());
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}-${baseName}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024,
  },
});

const router = express.Router();

router.get(
  "/",
  protect,
  authorize(["teacher", "student", "admin", "parent"]),
  getStudyMaterials
);

router.post(
  "/",
  protect,
  authorize(["teacher", "admin"]),
  upload.single("file"),
  uploadStudyMaterial
);

router.get(
  "/:id/download",
  protect,
  authorize(["teacher", "student", "admin", "parent"]),
  downloadStudyMaterial
);

router.delete(
  "/:id",
  protect,
  authorize(["teacher", "admin"]),
  deleteStudyMaterial
);

export default router;



