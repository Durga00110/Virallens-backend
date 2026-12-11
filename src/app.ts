import cors from "cors";
import express from "express";
import errorHandler from "./middleware/errorHandler.js";
import apiRoutes from "./routes/index.js";

const app = express();
const frontendOrigins = (process.env.FRONTEND_ORIGIN ||
  "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.use(
  cors({
    origin: frontendOrigins,
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use(express.json({ limit: "1mb" }));
app.get("/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api", apiRoutes);
app.use(errorHandler);

export default app;
