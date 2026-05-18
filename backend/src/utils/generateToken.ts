import jwt from "jsonwebtoken";
import { type Response } from "express";

const TOKEN_COOKIE = "jwt";
const TOKEN_TTL_DAYS = 30;
const TOKEN_TTL_MS = TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  return secret;
};

export const generateToken = (userId: string, res: Response) => {
  const token = jwt.sign({ userId }, getJwtSecret(), {
    expiresIn: `${TOKEN_TTL_DAYS}d`,
    algorithm: "HS512",
  });

  res.cookie(TOKEN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: TOKEN_TTL_MS,
    path: "/",
  });
};
