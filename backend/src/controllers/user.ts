import { type Request, type Response } from "express";
import User from "../models/user.ts";
import type { userRoles } from "../models/user.ts";
import Class from "../models/class.ts";
import Subject from "../models/subject.ts";
import { generateToken } from "../utils/generateToken.ts";
import { logActivity } from "../utils/activitieslog.ts";

const USER_LIST_POPULATE = [
  { path: "studentClass", select: "_id name" },
  { path: "teacherSubject", select: "_id name code" },
  { path: "parents", select: "_id name email" },
  { path: "children", select: "_id name email studentClass" },
];

type IncomingUserPayload = {
  name?: string;
  email?: string;
  password?: string;
  role?: userRoles;
  studentClass?: unknown;
  teacherSubject?: unknown;
  teacherSubjects?: unknown;
  subjectIds?: unknown;
  subjectCodes?: unknown;
  parentIds?: unknown;
  parents?: unknown;
  childIds?: unknown;
  children?: unknown;
  isActive?: boolean;
};

type CompleteIncomingUserPayload = IncomingUserPayload & {
  name: string;
  email: string;
  password: string;
};

type UserCreatePayload = {
  name: string;
  email: string;
  password: string;
  role: userRoles;
  studentClass: string | null;
  teacherSubject: string[];
  parents: string[];
  children: string[];
  isActive?: boolean;
};

type PublicUser = {
  _id: unknown;
  name: string;
  email: string;
  role: userRoles;
  isActive: boolean;
  studentClass?: unknown;
  teacherSubject?: unknown;
  parents?: unknown;
  children?: unknown;
};

const publicUserPayload = (value: unknown) => {
  const user = value as PublicUser;

  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    studentClass: user.studentClass,
    teacherSubject: user.teacherSubject,
    parents: user.parents,
    children: user.children,
  };
};

const parseUsersQuery = (req: Request) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(req.query.limit) || 10, 1), 100);
  const role = typeof req.query.role === "string" ? req.query.role : "";
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  const filter: Record<string, unknown> = {};

  if (role && role !== "all") {
    filter.role = role;
  }

  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
    ];
  }

  return {
    filter,
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

const normalizeOptionalId = (value: unknown) => {
  if (!value || value === "unassigned") return null;
  return value as string;
};

const normalizeIds = (value: unknown) => {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => item?.toString())
    .filter((item): item is string => Boolean(item));
};

const validateUsersByRole = async (
  ids: string[],
  role: "parent" | "student",
  message: string,
) => {
  if (ids.length === 0) return null;

  const count = await User.countDocuments({
    _id: { $in: ids },
    role,
  });

  return count === ids.length ? null : message;
};

const resolveTeacherSubjectIds = async (payload: IncomingUserPayload) => {
  const subjectIds = normalizeIds(
    payload.teacherSubject || payload.teacherSubjects || payload.subjectIds,
  );
  const subjectCodes = normalizeIds(payload.subjectCodes).map((code) =>
    code.toUpperCase(),
  );

  if (subjectCodes.length === 0) return subjectIds;

  const subjects = await Subject.find({ code: { $in: subjectCodes } }).select(
    "_id code",
  );
  const foundCodes = new Set(subjects.map((item) => item.code));
  const missingCodes = subjectCodes.filter((code) => !foundCodes.has(code));

  if (missingCodes.length > 0) {
    throw new Error(`Subject codes not found: ${missingCodes.join(", ")}`);
  }

  return [
    ...new Set([
      ...subjectIds,
      ...subjects.map((item) => item._id.toString()),
    ]),
  ];
};

const getBulkUserPayloads = (body: unknown): IncomingUserPayload[] | null => {
  const payload = body as
    | IncomingUserPayload[]
    | {
        users?: IncomingUserPayload[];
        teachers?: IncomingUserPayload[];
        students?: IncomingUserPayload[];
        parents?: IncomingUserPayload[];
      };
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload.users)) return payload.users;
  if (Array.isArray(payload.teachers)) return payload.teachers;
  if (Array.isArray(payload.students)) return payload.students;
  if (Array.isArray(payload.parents)) return payload.parents;
  return null;
};

const hasRequiredUserFields = (
  payload: IncomingUserPayload,
): payload is CompleteIncomingUserPayload =>
  Boolean(payload.name && payload.email && payload.password);

const syncStudentClassMembership = async (
  userId: unknown,
  previousClassId: string | null | undefined,
  nextClassId: string | null | undefined,
) => {
  const previousId = previousClassId?.toString();
  const nextId = nextClassId?.toString();

  if (previousId && previousId !== nextId) {
    await Class.updateOne({ _id: previousId }, { $pull: { students: userId } });
  }

  if (nextId) {
    await Class.updateOne({ _id: nextId }, { $addToSet: { students: userId } });
  }
};

const syncStudentParents = async (
  studentId: unknown,
  previousParentIds: string[],
  nextParentIds: string[],
) => {
  const previous = new Set(previousParentIds.map((id) => id.toString()));
  const next = new Set(nextParentIds.map((id) => id.toString()));
  const removed = [...previous].filter((id) => !next.has(id));
  const added = [...next].filter((id) => !previous.has(id));

  if (removed.length > 0) {
    await User.updateMany(
      { _id: { $in: removed } },
      { $pull: { children: studentId } },
    );
  }

  if (added.length > 0) {
    await User.updateMany(
      { _id: { $in: added } },
      { $addToSet: { children: studentId } },
    );
  }
};

const syncParentChildren = async (
  parentId: unknown,
  previousChildIds: string[],
  nextChildIds: string[],
) => {
  const previous = new Set(previousChildIds.map((id) => id.toString()));
  const next = new Set(nextChildIds.map((id) => id.toString()));
  const removed = [...previous].filter((id) => !next.has(id));
  const added = [...next].filter((id) => !previous.has(id));

  if (removed.length > 0) {
    await User.updateMany(
      { _id: { $in: removed } },
      { $pull: { parents: parentId } },
    );
  }

  if (added.length > 0) {
    await User.updateMany(
      { _id: { $in: added } },
      { $addToSet: { parents: parentId } },
    );
  }
};

const syncTeacherSubjects = async (
  teacherId: unknown,
  previousSubjectIds: string[],
  nextSubjectIds: string[],
) => {
  const previous = new Set(previousSubjectIds.map((id) => id.toString()));
  const next = new Set(nextSubjectIds.map((id) => id.toString()));
  const removed = [...previous].filter((id) => !next.has(id));
  const added = [...next].filter((id) => !previous.has(id));

  if (removed.length > 0) {
    await Subject.updateMany(
      { _id: { $in: removed } },
      { $pull: { teacher: teacherId } },
    );
  }

  if (added.length > 0) {
    await Subject.updateMany(
      { _id: { $in: added } },
      { $addToSet: { teacher: teacherId } },
    );
  }
};

export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const bulkPayloads = getBulkUserPayloads(req.body);

    if (bulkPayloads) {
      const invalidUser = bulkPayloads.find(
        (item) => !hasRequiredUserFields(item),
      );

      if (invalidUser) {
        res.status(400).json({
          message: "Each user must include name, email and password",
        });
        return;
      }

      const payloads = bulkPayloads.filter(hasRequiredUserFields);
      const emails = payloads.map((item) => item.email.toLowerCase());
      const duplicateEmails = emails.filter(
        (email, index) => emails.indexOf(email) !== index,
      );

      if (duplicateEmails.length > 0) {
        res.status(400).json({
          message: `Duplicate emails in request: ${[
            ...new Set(duplicateEmails),
          ].join(", ")}`,
        });
        return;
      }

      const existingUsers = await User.find({ email: { $in: emails } }).select(
        "email",
      );

      if (existingUsers.length > 0) {
        res.status(400).json({
          message: `Users already exist: ${existingUsers
            .map((item) => item.email)
            .join(", ")}`,
        });
        return;
      }

      const usersToCreate: UserCreatePayload[] = await Promise.all(
        payloads.map(async (item) => {
          const role = item.role || "student";
          const normalizedStudentClass =
            role === "student" ? normalizeOptionalId(item.studentClass) : null;
          const normalizedParents =
            role === "student" ? normalizeIds(item.parentIds || item.parents) : [];
          const normalizedChildren =
            role === "parent" ? normalizeIds(item.childIds || item.children) : [];

          if (role === "student" && normalizedParents.length === 0) {
            throw new Error(
              `Student ${item.email} must have at least one parent`,
            );
          }

          if (normalizedStudentClass) {
            const assignedClass = await Class.findById(normalizedStudentClass);
            if (!assignedClass) {
              throw new Error(`Selected class does not exist for ${item.email}`);
            }
          }

          const parentValidationError = await validateUsersByRole(
            normalizedParents,
            "parent",
            `Selected parent does not exist for ${item.email}`,
          );

          if (parentValidationError) throw new Error(parentValidationError);

          const childValidationError = await validateUsersByRole(
            normalizedChildren,
            "student",
            `Selected child does not exist for ${item.email}`,
          );

          if (childValidationError) throw new Error(childValidationError);

          return {
            name: item.name,
            email: item.email.toLowerCase(),
            password: item.password,
            role,
            studentClass: normalizedStudentClass,
            teacherSubject:
              role === "teacher" ? await resolveTeacherSubjectIds(item) : [],
            parents: normalizedParents,
            children: normalizedChildren,
            isActive: item.isActive,
          };
        }),
      );

      const createdUsers = await User.create(usersToCreate);

      await Promise.all(
        createdUsers.map(async (createdUser, index) => {
          const originalPayload = usersToCreate[index];
          if (!originalPayload) return;

          await syncStudentClassMembership(
            createdUser._id,
            null,
            originalPayload.studentClass,
          );
          await syncStudentParents(createdUser._id, [], originalPayload.parents);
          await syncParentChildren(
            createdUser._id,
            [],
            originalPayload.children,
          );
          await syncTeacherSubjects(
            createdUser._id,
            [],
            originalPayload.teacherSubject,
          );
        }),
      );

      if (req.user) {
        await logActivity({
          userId: req.user._id,
          action: `Registered ${createdUsers.length} users`,
        });
      }

      res.status(201).json({
        users: createdUsers.map(publicUserPayload),
        created: createdUsers.length,
        message: "Users registered successfully",
      });
      return;
    }

    const {
      name,
      email,
      password,
      role,
      studentClass,
      teacherSubject,
      teacherSubjects,
      parentIds,
      parents,
      childIds,
      children,
      isActive,
    } = req.body;

    if (!name || !email || !password) {
      res.status(400).json({
        message: "Name, email and password are required",
      });
      return;
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() });

    if (existingUser) {
      res.status(400).json({ message: "User already exists" });
      return;
    }

    const normalizedStudentClass =
      role === "student" ? normalizeOptionalId(studentClass) : null;
    const normalizedParents =
      role === "student" ? normalizeIds(parentIds || parents) : [];
    const normalizedChildren =
      role === "parent" ? normalizeIds(childIds || children) : [];

    if (role === "student" && normalizedParents.length === 0) {
      res.status(400).json({ message: "Student must have at least one parent" });
      return;
    }

    if (normalizedStudentClass) {
      const assignedClass = await Class.findById(normalizedStudentClass);

      if (!assignedClass) {
        res.status(400).json({ message: "Selected class does not exist" });
        return;
      }
    }

    const parentValidationError = await validateUsersByRole(
      normalizedParents,
      "parent",
      "Selected parent does not exist",
    );

    if (parentValidationError) {
      res.status(400).json({ message: parentValidationError });
      return;
    }

    const childValidationError = await validateUsersByRole(
      normalizedChildren,
      "student",
      "Selected child does not exist",
    );

    if (childValidationError) {
      res.status(400).json({ message: childValidationError });
      return;
    }

    const newUser = await User.create({
      name,
      email: email.toLowerCase(),
      password,
      role,
      studentClass: normalizedStudentClass,
      teacherSubject:
        role === "teacher" ? await resolveTeacherSubjectIds(req.body) : [],
      parents: normalizedParents,
      children: normalizedChildren,
      isActive,
    });

    if (newUser) {
      await syncStudentClassMembership(
        newUser._id,
        null,
        normalizedStudentClass,
      );
      await syncStudentParents(newUser._id, [], normalizedParents);
      await syncParentChildren(newUser._id, [], normalizedChildren);
      await syncTeacherSubjects(
        newUser._id,
        [],
        normalizeIds(newUser.teacherSubject),
      );

      if (req.user) {
        await logActivity({
          userId: req.user._id,
          action: "Registered User",
          details: `Registered user with email: ${newUser.email}`,
        });
      }
      res.status(201).json({
        ...publicUserPayload(newUser),
        message: "User registered successfully",
      });
    } else {
      res.status(400).json({ message: "Invalid user data" });
    }
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Server Error";
    if (
      message.includes("not found") ||
      message.includes("must have") ||
      message.includes("does not exist")
    ) {
      res.status(400).json({ message });
      return;
    }

    res.status(500).json({ message });
  }
};

export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({ message: "Email and password are required" });
      return;
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    const passwordMatches = user ? await user.matchPassword(password) : false;

    if (!user || !passwordMatches) {
      res.status(401).json({ message: "Invalid email or password" });
      return;
    }

    generateToken(user._id.toString(), res);
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};

export const updateUser = async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.params.id);
    if (user) {
      const previousClassId = user.studentClass?.toString();
      const previousParents = normalizeIds(user.parents);
      const previousChildren = normalizeIds(user.children);
      const previousTeacherSubjects = normalizeIds(user.teacherSubject);
      const nextRole = req.body.role || user.role;
      const nextStudentClass =
        nextRole === "student"
          ? "studentClass" in req.body
            ? normalizeOptionalId(req.body.studentClass)
            : previousClassId || null
          : null;
      const nextParents =
        nextRole === "student"
          ? "parentIds" in req.body || "parents" in req.body
            ? normalizeIds(req.body.parentIds || req.body.parents)
            : previousParents
          : [];
      const nextChildren =
        nextRole === "parent"
          ? "childIds" in req.body || "children" in req.body
            ? normalizeIds(req.body.childIds || req.body.children)
            : previousChildren
          : [];
      const nextTeacherSubjects =
        nextRole === "teacher"
          ? "teacherSubject" in req.body ||
            "teacherSubjects" in req.body ||
            "subjectIds" in req.body ||
            "subjectCodes" in req.body
            ? await resolveTeacherSubjectIds(req.body)
            : previousTeacherSubjects
          : [];

      if (nextRole === "student" && nextParents.length === 0) {
        return res.status(400).json({
          message: "Student must have at least one parent",
        });
      }

      if (nextStudentClass) {
        const assignedClass = await Class.findById(nextStudentClass);

        if (!assignedClass) {
          return res.status(400).json({ message: "Selected class does not exist" });
        }
      }

      const parentValidationError = await validateUsersByRole(
        nextParents,
        "parent",
        "Selected parent does not exist",
      );

      if (parentValidationError) {
        return res.status(400).json({ message: parentValidationError });
      }

      const childValidationError = await validateUsersByRole(
        nextChildren,
        "student",
        "Selected child does not exist",
      );

      if (childValidationError) {
        return res.status(400).json({ message: childValidationError });
      }

      user.name = req.body.name || user.name;
      user.email = req.body.email || user.email;
      user.role = nextRole;
      user.isActive =
        req.body.isActive !== undefined ? req.body.isActive : user.isActive;
      user.studentClass = nextStudentClass;
      user.teacherSubject = nextTeacherSubjects;
      user.parents = nextParents;
      user.children = nextChildren;
      if (req.body.password) {
        user.password = req.body.password;
      }
      const updatedUser = await user.save();
      await syncStudentClassMembership(
        updatedUser._id,
        previousClassId,
        nextStudentClass,
      );
      await syncStudentParents(updatedUser._id, previousParents, nextParents);
      await syncParentChildren(updatedUser._id, previousChildren, nextChildren);
      await syncTeacherSubjects(
        updatedUser._id,
        previousTeacherSubjects,
        nextTeacherSubjects,
      );
      if (req.user) {
        await logActivity({
          userId: req.user._id.toString(),
          action: "Updated User",
          details: `Updated user with email: ${updatedUser.email}`,
        });
      }

      res.json({
        ...publicUserPayload(updatedUser),
        message: "User updated successfully",
      });
    } else {
      res.status(404).json({ message: "User not found" });
    }
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};

export const getUsers = async (req: Request, res: Response): Promise<void> => {
  try {
    const { filter, page, limit, skip } = parseUsersQuery(req);

    const [total, users] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .select("-password")
        .populate(USER_LIST_POPULATE)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
    ]);

    res.json({
      users,
      pagination: {
        total,
        page,
        pages: Math.ceil(total / limit),
        limit,
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};

export const deleteUser = async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.params.id);
    if (user) {
      const previousClassId = user.studentClass?.toString();
      const previousParents = normalizeIds(user.parents);
      const previousChildren = normalizeIds(user.children);
      const previousTeacherSubjects = normalizeIds(user.teacherSubject);
      await user.deleteOne();
      await syncStudentClassMembership(user._id, previousClassId, null);
      await syncStudentParents(user._id, previousParents, []);
      await syncParentChildren(user._id, previousChildren, []);
      await syncTeacherSubjects(user._id, previousTeacherSubjects, []);

      if (req.user) {
        await logActivity({
          userId: req.user._id.toString(),
          action: "Deleted User",
          details: `Deleted user with email: ${user.email}`,
        });
      }
      res.json({ message: "User deleted successfully" });
    } else {
      res.status(404).json({ message: "User not found" });
    }
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};

export const getUserProfile = async (req: Request, res: Response) => {
  try {
    const authUser = req.user;

    if (!authUser) {
      return res.status(401).json({ message: "Not authorized" });
    }

    const user = await User.findById(authUser._id)
      .select("-password")
      .populate("studentClass", "_id name")
      .populate("parents", "_id name email")
      .populate({
        path: "children",
        select: "_id name email studentClass",
        populate: { path: "studentClass", select: "_id name" },
      });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    res.json({
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        studentClass: user.studentClass,
        parents: user.parents || [],
        children: user.children || [],
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Server error", error });
  }
};

export const logoutUser = async (req: Request, res: Response) => {
  try {
    res.cookie("jwt", "", {
      httpOnly: true,
      expires: new Date(0),
    });
    res.json({ message: "Logged out successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};
