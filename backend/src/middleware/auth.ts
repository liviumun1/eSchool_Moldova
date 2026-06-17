import { type Request, type Response, type NextFunction } from "express";
import jwt from "jsonwebtoken";
import User, { type IUser } from "../models/user.ts";

export interface AuthUser {
  _id: string;
  role: string;
  email?: string;
  name?: string;
  studentClass?: string | null;
  children?: string[];
}

export interface AuthRequest extends Request {
  user?: AuthUser;
}

type JwtPayload = {
  userId: string;
};

const getJwtCookie = (req: Request) => req.cookies?.jwt as string | undefined;

const requireJwtSecret = () => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  return secret;
};

const toAuthUser = (user: IUser): AuthUser => {
  return {
    _id: user._id.toString(),
    role: user.role,
    email: user.email,
    name: user.name,
    studentClass: user.studentClass?.toString() || null,
    children: user.children?.map((childId) => childId.toString()) || [],
  };
};

export const protect = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const token = getJwtCookie(req);

    if (!token) {
      return res.status(401).json({
        message: "Not authorized, no token",
      });
    }

    const decoded = jwt.verify(token, requireJwtSecret()) as JwtPayload;
    const user = await User.findById(decoded.userId).select("-password");

    if (!user) {
      return res.status(401).json({
        message: "User not found",
      });
    }

    (req as AuthRequest).user = toAuthUser(user);
    next();
  } catch (error) {
    return res.status(401).json({
      message: "Not authorized, token failed",
    });
  }
};

export const authorize = (roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = (req as AuthRequest).user;

    if (!user) {
      return res.status(401).json({
        message: "Not authorized, user not found",
      });
    }

    if (!roles.includes(user.role)) {
      return res.status(403).json({
        message: `User role '${user.role}' is not authorized`,
      });
    }

    next();
  };
};





