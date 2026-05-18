import type { Request, Response } from "express";
import fs from "node:fs/promises";
import path from "node:path";
import Class from "../models/class.ts";
import ClassAssignment from "../models/classAssignment.ts";
import StudyMaterial from "../models/studyMaterial.ts";
import User from "../models/user.ts";

const getParam = (value: string | string[] | undefined) => {
  return Array.isArray(value) ? value[0] : value;
};

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Server Error";

const isFileNotFoundError = (error: unknown) => {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
};

const removeUploadedFile = async (filePath?: string) => {
  if (!filePath) return;

  try {
    await fs.unlink(filePath);
  } catch (error: unknown) {
    if (!isFileNotFoundError(error)) return;
  }
};

const canAccessClass = async (req: Request, classId: string) => {
  const user = req.user;

  if (!user) return false;
  if (user.role === "admin") return true;

  if (user.role === "student") {
    return user.studentClass?.toString() === classId.toString();
  }

  if (user.role === "teacher") {
    const allowed = await ClassAssignment.exists({
      classId,
      teacherId: user._id,
    });

    return Boolean(allowed);
  }

  if (user.role === "parent") {
    const childInClass = await User.exists({
      role: "student",
      parents: user._id,
      studentClass: classId,
    });

    return Boolean(childInClass);
  }

  return false;
};

const buildListQuery = async (req: Request) => {
  const user = req.user;
  const classId = getParam(req.query.classId as string | string[] | undefined);
  const subjectId = getParam(
    req.query.subjectId as string | string[] | undefined
  );
  const query: Record<string, unknown> = {};

  if (!user) {
    return { error: { status: 401, message: "Unauthorized" } };
  }

  if (subjectId) {
    query.subjectId = subjectId;
  }

  if (user.role === "admin") {
    if (classId) query.classId = classId;
    return { query };
  }

  if (user.role === "student") {
    if (!user.studentClass) {
      return { error: { status: 400, message: "Student has no class assigned" } };
    }

    if (classId && classId !== user.studentClass.toString()) {
      return {
        error: {
          status: 403,
          message: "You are not authorized to view materials for this class",
        },
      };
    }

    query.classId = user.studentClass;
    return { query };
  }

  if (user.role === "parent") {
    const childClassIds = await User.find({
      role: "student",
      parents: user._id,
    }).distinct("studentClass");
    const allowedClassIds = childClassIds
      .filter(Boolean)
      .map((id) => id.toString());

    if (classId && !allowedClassIds.includes(classId)) {
      return {
        error: {
          status: 403,
          message: "You are not authorized to view materials for this class",
        },
      };
    }

    query.classId = classId || { $in: allowedClassIds };
    return { query };
  }

  if (user.role === "teacher") {
    const assignmentQuery: Record<string, unknown> = { teacherId: user._id };
    if (classId) assignmentQuery.classId = classId;
    if (subjectId) assignmentQuery.subjectId = subjectId;

    const assignments = await ClassAssignment.find(assignmentQuery).select(
      "classId subjectId"
    );

    if (classId && assignments.length === 0) {
      return {
        error: {
          status: 403,
          message: "You are not assigned to this class/subject",
        },
      };
    }

    if (subjectId) {
      query.subjectId = subjectId;
    }

    query.classId = classId
      ? classId
      : { $in: assignments.map((assignment) => assignment.classId) };
    return { query };
  }

  return { error: { status: 403, message: "Access denied" } };
};

export const uploadStudyMaterial = async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      await removeUploadedFile(req.file?.path);
      return res.status(401).json({ message: "Unauthorized" });
    }

    const { title, description, classId, subjectId } = req.body;

    if (!req.file) {
      return res.status(400).json({ message: "File is required" });
    }

    if (!title?.trim() || !classId || !subjectId) {
      await removeUploadedFile(req.file.path);
      return res.status(400).json({
        message: "Title, classId, subjectId and file are required",
      });
    }

    const cls = await Class.findById(classId);

    if (!cls) {
      await removeUploadedFile(req.file.path);
      return res.status(404).json({ message: "Class not found" });
    }

    const classHasSubject = cls.subjects.some(
      (item) => item.toString() === subjectId.toString()
    );

    if (!classHasSubject) {
      await removeUploadedFile(req.file.path);
      return res.status(400).json({
        message: "This subject is not assigned to the selected class",
      });
    }

    let teacherId = req.user._id;

    if (req.user.role === "teacher") {
      const allowed = await ClassAssignment.findOne({
        classId,
        subjectId,
        teacherId: req.user._id,
      });

      if (!allowed) {
        await removeUploadedFile(req.file.path);
        return res.status(403).json({
          message: "You are not assigned to this class/subject",
        });
      }
    }

    if (req.user.role === "admin") {
      const assignment = await ClassAssignment.findOne({
        classId,
        subjectId,
      });
      teacherId = assignment?.teacherId?.toString() || req.user._id;
    }

    const material = await StudyMaterial.create({
      title: title.trim(),
      description: description?.trim(),
      classId,
      subjectId,
      teacherId,
      originalName: req.file.originalname,
      storedName: req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
      path: req.file.path,
    });

    const populated = await material.populate([
      { path: "classId", select: "name" },
      { path: "subjectId", select: "name code" },
      { path: "teacherId", select: "name email" },
    ]);

    return res.status(201).json(populated);
  } catch (err: unknown) {
    await removeUploadedFile(req.file?.path);
    return res.status(500).json({ message: getErrorMessage(err) });
  }
};

export const getStudyMaterials = async (req: Request, res: Response) => {
  try {
    const result = await buildListQuery(req);

    if ("error" in result && result.error) {
      return res.status(result.error.status).json({ message: result.error.message });
    }

    const materials = await StudyMaterial.find(result.query)
      .populate("classId", "name")
      .populate("subjectId", "name code")
      .populate("teacherId", "name email")
      .sort({ createdAt: -1 });

    return res.json(materials);
  } catch (err: unknown) {
    return res.status(500).json({ message: getErrorMessage(err) });
  }
};

export const downloadStudyMaterial = async (req: Request, res: Response) => {
  try {
    const id = getParam(req.params.id);

    if (!id) {
      return res.status(400).json({ message: "Material id is required" });
    }

    const material = await StudyMaterial.findById(id);

    if (!material) {
      return res.status(404).json({ message: "Material not found" });
    }

    const allowed = await canAccessClass(req, material.classId.toString());

    if (!allowed) {
      return res.status(403).json({ message: "Access denied" });
    }

    return res.download(
      path.resolve(material.path),
      material.originalName,
      (error) => {
        if (error && !res.headersSent) {
          res.status(404).json({ message: "File not found" });
        }
      }
    );
  } catch (err: unknown) {
    return res.status(500).json({ message: getErrorMessage(err) });
  }
};

export const deleteStudyMaterial = async (req: Request, res: Response) => {
  try {
    const id = getParam(req.params.id);

    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!id) {
      return res.status(400).json({ message: "Material id is required" });
    }

    const material = await StudyMaterial.findById(id);

    if (!material) {
      return res.status(404).json({ message: "Material not found" });
    }

    if (
      req.user.role !== "admin" &&
      material.teacherId.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({ message: "Access denied" });
    }

    await material.deleteOne();
    await removeUploadedFile(material.path);

    return res.json({ message: "Deleted successfully" });
  } catch (err: unknown) {
    return res.status(500).json({ message: getErrorMessage(err) });
  }
};
