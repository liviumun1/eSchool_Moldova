import "express";

declare module "express-serve-static-core" {
  interface Request {
    user?: {
      _id: string; // IMPORTANT: string, nu ObjectId
      role?: string;
      email?: string;
      studentClass?: string | null;
      children?: string[];
    };
  }
}
