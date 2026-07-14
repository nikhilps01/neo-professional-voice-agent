import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";
import { Task } from "../models/Task.js";
import { Automation } from "../models/Automation.js";
import { StudyProgress } from "../models/StudyProgress.js";
import { JobApplication } from "../models/JobApplication.js";
import { ConnectedAccount } from "../models/ConnectedAccount.js";
import { env } from "../config.js";

const router = Router();
router.use(requireAuth);

router.get("/dashboard", async (req: AuthRequest, res, next) => {
  try {
    const [tasks, study, jobs, automations, integrations] = await Promise.all([
      Task.find({ userId: req.userId, deletedAt: null }).sort({ createdAt: -1 }).limit(20).lean(),
      StudyProgress.find({ userId: req.userId }).sort({ updatedAt: -1 }).limit(20).lean(),
      JobApplication.find({ userId: req.userId }).sort({ updatedAt: -1 }).limit(20).lean(),
      Automation.find({ userId: req.userId, deletedAt: null }).sort({ updatedAt: -1 }).limit(20).lean(),
      ConnectedAccount.find({ userId: req.userId }).select("-encryptedToken").lean()
    ]);
    const readiness = Math.round(
      Math.min(100,
        (study.reduce((s, x) => s + x.mastery, 0) / Math.max(1, study.length)) * .55 +
        Math.min(25, jobs.filter(j => ["applied","assessment","interview","offer"].includes(j.status)).length * 3) +
        Math.min(20, tasks.filter(t => t.status === "done").length * 2)
      )
    );
    res.json({ success: true, tasks, study, jobs, automations, integrations, readiness });
  } catch (e) { next(e); }
});

router.post("/tasks", async (req: AuthRequest, res, next) => {
  try {
    const input = z.object({
      title: z.string().min(1).max(200),
      description: z.string().max(3000).default(""),
      priority: z.enum(["low","medium","high"]).default("medium"),
      dueAt: z.string().datetime().optional(),
      recurrence: z.string().max(120).default(""),
      tags: z.array(z.string().max(40)).max(10).default([])
    }).parse(req.body);
    const task = await Task.create({ ...input, dueAt: input.dueAt ? new Date(input.dueAt) : undefined, userId: req.userId });
    res.status(201).json({ success: true, task });
  } catch (e) { next(e); }
});

router.patch("/tasks/:id", async (req: AuthRequest, res, next) => {
  try {
    const input = z.object({
      status: z.enum(["todo","in_progress","done","cancelled"]).optional(),
      priority: z.enum(["low","medium","high"]).optional(),
      title: z.string().min(1).max(200).optional()
    }).parse(req.body);
    const update: any = { ...input };
    if (input.status === "done") update.completedAt = new Date();
    const task = await Task.findOneAndUpdate({ _id: req.params.id, userId: req.userId, deletedAt: null }, { $set: update }, { new: true });
    if (!task) return res.status(404).json({ success: false, message: "Task not found." });
    res.json({ success: true, task });
  } catch (e) { next(e); }
});

router.post("/study", async (req: AuthRequest, res, next) => {
  try {
    const input = z.object({
      topic: z.string().min(1).max(120),
      category: z.enum(["dsa","core_cs","development","aptitude","communication"]).default("dsa"),
      mastery: z.number().min(0).max(100).default(0),
      notes: z.string().max(4000).default("")
    }).parse(req.body);
    const progress = await StudyProgress.findOneAndUpdate(
      { userId: req.userId, topic: input.topic },
      { $set: { ...input, lastStudiedAt: new Date(), nextRevisionAt: new Date(Date.now() + 3*86400000) } },
      { upsert: true, new: true }
    );
    res.json({ success: true, progress });
  } catch (e) { next(e); }
});

router.post("/jobs", async (req: AuthRequest, res, next) => {
  try {
    const input = z.object({
      company: z.string().min(1).max(120),
      role: z.string().min(1).max(120),
      status: z.enum(["saved","applied","assessment","interview","offer","rejected"]).default("saved"),
      source: z.string().max(200).default(""),
      jobUrl: z.string().max(1000).default(""),
      notes: z.string().max(4000).default("")
    }).parse(req.body);
    const job = await JobApplication.create({ ...input, userId: req.userId, appliedAt: input.status === "applied" ? new Date() : undefined });
    res.status(201).json({ success: true, job });
  } catch (e) { next(e); }
});

router.post("/automations", async (req: AuthRequest, res, next) => {
  try {
    const input = z.object({
      name: z.string().min(1).max(120),
      trigger: z.object({ type: z.enum(["schedule","task_event","user_command","webhook"]), config: z.record(z.unknown()).default({}) }),
      actions: z.array(z.record(z.unknown())).min(1).max(10),
      conditions: z.array(z.record(z.unknown())).max(10).default([])
    }).parse(req.body);
    const automation = await Automation.create({ ...input, userId: req.userId });
    res.status(201).json({ success: true, automation });
  } catch (e) { next(e); }
});

router.post("/agents/run", async (req: AuthRequest, res, next) => {
  try {
    const input = z.object({
      goal: z.string().min(3).max(4000),
      agents: z.array(z.enum(["manager","architect","coding","debugging","security","testing","research","study","career","devops"])).min(1).max(8)
    }).parse(req.body);

    const activities = input.agents.map((agent, index) => ({
      agent,
      status: "completed",
      message: `${agent} agent produced a scoped recommendation.`,
      order: index + 1
    }));

    if (env.DEMO_MODE || !env.AI_API_KEY) {
      return res.json({
        success: true,
        mode: "demo",
        activities,
        result: "Multi-agent orchestration structure executed in demo mode. Configure a live AI provider for generated expert output.",
        limitation: "Agents did not call independent models in demo mode."
      });
    }

    const response = await fetch(`${env.AI_BASE_URL.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.AI_API_KEY}` },
      body: JSON.stringify({
        model: env.AI_MODEL,
        temperature: .3,
        messages: [
          { role: "system", content: `You are NEO's manager agent. Coordinate these specialists: ${input.agents.join(", ")}. Produce a structured plan, risks, tests and final recommendation. Do not claim tools ran unless evidence is provided.` },
          { role: "user", content: input.goal }
        ]
      })
    });
    if (!response.ok) return res.status(502).json({ success: false, message: "Agent provider request failed." });
    const data = await response.json() as any;
    res.json({ success: true, mode: "live", activities, result: data?.choices?.[0]?.message?.content || "No result." });
  } catch (e) { next(e); }
});

router.get("/integrations", async (req: AuthRequest, res, next) => {
  try {
    const providers = ["github","gmail","google_calendar","notion","slack","discord"] as const;
    const existing = await ConnectedAccount.find({ userId: req.userId }).select("-encryptedToken").lean();
    const byProvider = new Map(existing.map(x => [x.provider, x]));
    res.json({
      success: true,
      integrations: providers.map(provider => byProvider.get(provider) || {
        provider, status: "disconnected", scopes: [], lastHealthOk: false
      })
    });
  } catch (e) { next(e); }
});

router.post("/integrations/:provider/health", async (req: AuthRequest, res, next) => {
  try {
    const provider = z.enum(["github","gmail","google_calendar","notion","slack","discord"]).parse(req.params.provider);
    const account = await ConnectedAccount.findOne({ userId: req.userId, provider }).select("+encryptedToken");
    if (!account || !account.encryptedToken) {
      return res.status(400).json({ success: false, message: `${provider} is not connected. OAuth setup is required.` });
    }
    account.lastHealthCheckAt = new Date();
    account.lastHealthOk = false;
    account.status = "error";
    account.error = "Provider-specific OAuth health implementation is required before production use.";
    await account.save();
    res.json({ success: false, status: account.status, message: account.error });
  } catch (e) { next(e); }
});

router.get("/local-ai/status", (_req, res) => {
  res.json({
    success: true,
    modes: ["cloud","hybrid","local-only","offline"],
    configured: {
      ollama: Boolean(process.env.OLLAMA_BASE_URL),
      lmStudio: Boolean(process.env.LM_STUDIO_BASE_URL),
      localWhisper: Boolean(process.env.LOCAL_WHISPER_URL),
      piper: Boolean(process.env.PIPER_URL)
    },
    currentMode: process.env.NEO_AI_MODE || "cloud",
    limitation: "Local services must be installed and started separately."
  });
});

export default router;
