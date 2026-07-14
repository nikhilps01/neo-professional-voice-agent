import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  PORT: z.coerce.number().default(5000),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  MONGODB_URI: z.string().default("mongodb://127.0.0.1:27017/neo_os"),
  JWT_SECRET: z.string().min(16).default("development_secret_change_me"),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  DEMO_MODE: z.string().default("true").transform((v) => v === "true"),
  AI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  AI_API_KEY: z.string().default(""),
  AI_MODEL: z.string().default("gpt-4o-mini"),
  AI_VISION_MODEL: z.string().default("gpt-4o-mini")
});

export const env = schema.parse(process.env);
