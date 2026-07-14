import express from "express";
import cors from "cors";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { env } from "./config.js";
import authRoutes from "./routes/auth.js";
import chatRoutes from "./routes/chat.js";
import toolRoutes from "./routes/tools.js";
import memoryRoutes from "./routes/memory.js";
import visionRoutes from "./routes/vision.js";
import finalRoutes from "./routes/final.js";

const app = express();

app.use(helmet());
app.use(cors({ origin: env.CORS_ORIGIN }));
app.use(express.json({ limit: "8mb" }));
app.use(pinoHttp());

app.get("/api/health", (_req, res) => {
  res.json({
    success: true,
    service: "NEO OS API",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    aiMode: env.DEMO_MODE || !env.AI_API_KEY ? "demo" : "live",
    timestamp: new Date().toISOString()
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/tools", toolRoutes);
app.use("/api/memories", memoryRoutes);
app.use("/api/vision", visionRoutes);
app.use("/api/final", finalRoutes);

app.use((_req, res) => {
  res.status(404).json({ success: false, message: "Route not found." });
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof ZodError) {
    return res.status(400).json({
      success: false,
      message: "Validation failed.",
      issues: error.flatten()
    });
  }

  console.error(error);
  return res.status(500).json({ success: false, message: "Internal server error." });
});

async function start() {
  try {
    await mongoose.connect(env.MONGODB_URI);
    console.log("MongoDB connected");
  } catch (error) {
    console.error("MongoDB connection failed:", error);
    if (!env.DEMO_MODE) process.exit(1);
  }

  app.listen(env.PORT, () => {
    console.log(`NEO API running on http://localhost:${env.PORT}`);
  });
}

start();
