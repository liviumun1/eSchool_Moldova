import { Router } from "express";
import {
  deleteUser,
  getUserProfile,
  getUsers,
  login,
  logoutUser,
  register,
  updateUser,
} from "../controllers/user.ts";
import { protect, authorize } from "../middleware/auth.ts";

const userRoutes = Router();
const canManageUsers = [protect, authorize(["admin", "teacher"])];

userRoutes.post("/login", login);
userRoutes.post("/logout", logoutUser);
userRoutes.get("/profile", protect, getUserProfile);

userRoutes.get("/", canManageUsers, getUsers);
userRoutes.post("/register", canManageUsers, register);
userRoutes.put("/update/:id", canManageUsers, updateUser);
userRoutes.delete("/delete/:id", canManageUsers, deleteUser);

export default userRoutes;
