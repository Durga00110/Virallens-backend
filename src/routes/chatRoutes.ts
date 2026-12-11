import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { chatWithDocuments } from "../controllers/chatController.js";
const router = Router();
router.post("/", requireAuth, chatWithDocuments);
export default router;
