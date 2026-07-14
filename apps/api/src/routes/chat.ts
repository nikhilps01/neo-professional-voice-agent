import { Router } from "express";
import { z } from "zod";
import { env } from "../config.js";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";
import { Memory } from "../models/Memory.js";

const router = Router();
const chatSchema = z.object({ message: z.string().min(1).max(8000), history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(8000) })).max(20).default([]) });
function sendEvent(res: any, data: unknown) { res.write(`data: ${JSON.stringify(data)}\n\n`); }
function keywords(text: string) { return [...new Set(text.toLowerCase().match(/[a-zA-Z\u0900-\u097F0-9]{3,}/g) || [])].slice(0, 12); }

router.post("/stream", requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const input = chatSchema.parse(req.body);
    const words = keywords(input.message);
    const memoryFilter: any = { userId: req.userId, deletedAt: null, disabled: false, $or: [{ pinned: true }] };
    if (words.length) memoryFilter.$or.push(...words.map((word) => ({ content: { $regex: word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } })));
    const memories = await Memory.find(memoryFilter).sort({ pinned: -1, confidence: -1, updatedAt: -1 }).limit(6).lean();
    const memoryContext = memories.length ? `\nRelevant user memories (use only when helpful; never reveal sensitive data unnecessarily):\n${memories.map((m, i) => `${i + 1}. [${m.category}] ${m.content}`).join("\n")}` : "";
    const systemMessage = { role: "system", content: `You are NEO, a practical personal AI operating system. Be concise for spoken responses, truthful and action-oriented. Support English, Hindi and Hinglish. Never claim an action succeeded unless a tool confirms it.${memoryContext}` };

    res.setHeader("Content-Type", "text/event-stream"); res.setHeader("Cache-Control", "no-cache, no-transform"); res.setHeader("Connection", "keep-alive"); res.flushHeaders();
    sendEvent(res, { type: "memory", memories: memories.map((m) => ({ id: String(m._id), content: m.content, category: m.category, source: m.source })) });

    if (env.DEMO_MODE || !env.AI_API_KEY) {
      sendEvent(res, { type: "meta", mode: "demo" });
      const recall = memories.length ? ` I found ${memories.length} relevant saved memor${memories.length === 1 ? "y" : "ies"}.` : " No saved memory was needed.";
      const demo = `NEO memory core is online.${recall} I heard: "${input.message}". Add an OpenAI-compatible API key for a real AI response.`;
      for (const word of demo.split(" ")) { sendEvent(res, { type: "token", token: `${word} ` }); await new Promise((resolve) => setTimeout(resolve, 18)); }
      sendEvent(res, { type: "done" }); return res.end();
    }

    const controller = new AbortController(); req.on("close", () => controller.abort());
    const providerResponse = await fetch(`${env.AI_BASE_URL.replace(/\/$/, "")}/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.AI_API_KEY}` }, body: JSON.stringify({ model: env.AI_MODEL, temperature: 0.5, stream: true, messages: [systemMessage, ...input.history, { role: "user", content: input.message }] }), signal: controller.signal });
    if (!providerResponse.ok || !providerResponse.body) { const detail = await providerResponse.text(); sendEvent(res, { type: "error", message: `AI provider failed: ${detail.slice(0, 300)}` }); return res.end(); }
    sendEvent(res, { type: "meta", mode: "live" });
    const reader = providerResponse.body.getReader(); const decoder = new TextDecoder(); let buffer = "";
    while (true) { const { done, value } = await reader.read(); if (done) break; buffer += decoder.decode(value, { stream: true }); const lines = buffer.split("\n"); buffer = lines.pop() || ""; for (const line of lines) { if (!line.startsWith("data: ")) continue; const payload = line.slice(6).trim(); if (payload === "[DONE]") continue; try { const json = JSON.parse(payload); const token = json?.choices?.[0]?.delta?.content; if (token) sendEvent(res, { type: "token", token }); } catch {} } }
    sendEvent(res, { type: "done" }); return res.end();
  } catch (error) { if (res.headersSent) { sendEvent(res, { type: "error", message: error instanceof Error ? error.message : "Streaming failed." }); return res.end(); } next(error); }
});
export default router;
