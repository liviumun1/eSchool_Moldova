import express from "express";
import { getCatalog } from "../controllers/catalog.ts";
import { authorize, protect } from "../middleware/auth.ts";

const catalogRouter = express.Router();

catalogRouter.get(
  "/",
  protect,
  authorize(["student", "teacher", "admin", "parent"]),
  getCatalog
);

export default catalogRouter;
