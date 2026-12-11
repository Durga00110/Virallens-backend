import { Router } from "express";
import authRoutes from "./authRoutes.js";
import documentRoutes from "./documentRoutes.js";
import chatRoutes from "./chatRoutes.js";
const apiRoutes = Router();
apiRoutes.use("/auth", authRoutes);
apiRoutes.use("/documents", documentRoutes);
apiRoutes.use("/chat", chatRoutes);
export default apiRoutes;
