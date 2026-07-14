import { Router } from "express";
import { z } from "zod";
import { requireAuth, type AuthRequest } from "../middleware/auth.js";
import { ToolExecution } from "../models/ToolExecution.js";
import { publicToolList, routeIntent, toolRegistry } from "../tools/engine.js";

const router = Router();

router.use(requireAuth);

router.get("/", (_req, res) => {
  res.json({ success: true, tools: publicToolList() });
});

router.post("/route", (req, res, next) => {
  try {
    const input = z.object({ command: z.string().min(1).max(2000) }).parse(req.body);
    res.json({ success: true, route: routeIntent(input.command) });
  } catch (error) {
    next(error);
  }
});

const executeSchema = z.object({
  toolName: z.string().min(1),
  input: z.unknown().default({}),
  confirmed: z.boolean().default(false)
});

router.post("/execute", async (req: AuthRequest, res, next) => {
  const startedAt = Date.now();
  let execution: any;

  try {
    const request = executeSchema.parse(req.body);
    const tool = toolRegistry.get(request.toolName);

    if (!tool) {
      return res.status(404).json({ success: false, message: "Tool not found." });
    }

    const input = tool.inputSchema.parse(request.input);
    const preview = tool.preview(input);

    execution = await ToolExecution.create({
      userId: req.userId,
      toolName: tool.name,
      intent: tool.intent,
      riskLevel: tool.riskLevel,
      status: tool.requiresConfirmation && !request.confirmed ? "confirmation_required" : "running",
      input,
      confirmed: request.confirmed
    });

    if (tool.requiresConfirmation && !request.confirmed) {
      return res.status(202).json({
        success: false,
        confirmationRequired: true,
        executionId: String(execution._id),
        tool: {
          name: tool.name,
          description: tool.description,
          riskLevel: tool.riskLevel,
          preview
        },
        input
      });
    }

    const timeout = new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`Tool timed out after ${tool.timeoutMs}ms.`)), tool.timeoutMs)
    );

    const output = await Promise.race([
      tool.execute(input, { userId: req.userId! }),
      timeout
    ]);

    const verification = await tool.verify(output);
    execution.status = verification.verified ? "succeeded" : "failed";
    execution.output = output;
    execution.verification = verification;
    execution.durationMs = Date.now() - startedAt;
    await execution.save();

    return res.json({
      success: verification.verified,
      executionId: String(execution._id),
      toolName: tool.name,
      riskLevel: tool.riskLevel,
      output,
      verification,
      durationMs: execution.durationMs
    });
  } catch (error) {
    if (execution) {
      execution.status = "failed";
      execution.error = error instanceof Error ? error.message : "Tool execution failed.";
      execution.durationMs = Date.now() - startedAt;
      await execution.save().catch(() => undefined);
    }
    next(error);
  }
});

router.get("/executions", async (req: AuthRequest, res, next) => {
  try {
    const executions = await ToolExecution.find({ userId: req.userId })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    res.json({ success: true, executions });
  } catch (error) {
    next(error);
  }
});

export default router;
