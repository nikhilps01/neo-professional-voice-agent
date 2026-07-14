import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";
import { Memory } from "../models/Memory.js";

const router = Router();
router.use(requireAuth);

const category = z.enum(["general", "preference", "project", "study", "career", "episodic"]);
const createSchema = z.object({
  content: z.string().trim().min(3).max(4000),
  category: category.default("general"),
  source: z.string().trim().max(120).default("manual"),
  confidence: z.number().min(0).max(1).default(1),
  sensitivity: z.enum(["normal", "sensitive"]).default("normal"),
  pinned: z.boolean().default(false),
  expiresAt: z.string().datetime().optional()
});

router.get("/", async (req: AuthRequest, res, next) => {
  try {
    const query = z.object({ category: category.optional(), search: z.string().max(120).optional(), includeDisabled: z.coerce.boolean().default(false) }).parse(req.query);
    const filter: Record<string, unknown> = { userId: req.userId, deletedAt: null };
    if (query.category) filter.category = query.category;
    if (!query.includeDisabled) filter.disabled = false;
    if (query.search) filter.content = { $regex: query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
    const memories = await Memory.find(filter).sort({ pinned: -1, updatedAt: -1 }).limit(200);
    res.json({ success: true, memories });
  } catch (error) { next(error); }
});

router.post("/", async (req: AuthRequest, res, next) => {
  try {
    const input = createSchema.parse(req.body);
    const forbidden = /(password|api[_ -]?key|access[_ -]?token|credit card|cvv|otp)\s*[:=]/i;
    if (forbidden.test(input.content)) return res.status(400).json({ success: false, message: "NEO will not store passwords, API keys, tokens, card details or OTPs." });
    const existing = await Memory.findOne({ userId: req.userId, content: input.content, deletedAt: null });
    if (existing) return res.status(409).json({ success: false, message: "A matching memory already exists.", memory: existing });
    const memory = await Memory.create({ ...input, userId: req.userId, expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined });
    res.status(201).json({ success: true, memory });
  } catch (error) { next(error); }
});

router.patch("/:id", async (req: AuthRequest, res, next) => {
  try {
    const input = createSchema.partial().extend({ disabled: z.boolean().optional() }).parse(req.body);
    const memory = await Memory.findOneAndUpdate({ _id: req.params.id, userId: req.userId, deletedAt: null }, input, { new: true, runValidators: true });
    if (!memory) return res.status(404).json({ success: false, message: "Memory not found." });
    res.json({ success: true, memory });
  } catch (error) { next(error); }
});

router.delete("/:id", async (req: AuthRequest, res, next) => {
  try {
    const memory = await Memory.findOneAndUpdate({ _id: req.params.id, userId: req.userId, deletedAt: null }, { deletedAt: new Date() }, { new: true });
    if (!memory) return res.status(404).json({ success: false, message: "Memory not found." });
    res.json({ success: true });
  } catch (error) { next(error); }
});

export default router;
