import { z } from "zod";
import mongoose from "mongoose";
import { Memory } from "../models/Memory.js";

export type RiskLevel = "low" | "medium" | "high";

export interface ToolContext {
  userId: string;
}

export interface NeoTool<TInput = unknown, TOutput = unknown> {
  name: string;
  description: string;
  intent: string;
  inputSchema: z.ZodType<TInput>;
  riskLevel: RiskLevel;
  requiresConfirmation: boolean;
  timeoutMs: number;
  preview(input: TInput): string;
  execute(input: TInput, context: ToolContext): Promise<TOutput>;
  verify(output: TOutput): Promise<{ verified: boolean; message: string }>;
}

const calculatorSchema = z.object({
  expression: z.string().min(1).max(120).regex(/^[0-9+\-*/().%\s]+$/, "Only arithmetic expressions are allowed.")
});

function calculateSafely(expression: string): number {
  const compact = expression.replace(/\s+/g, "");
  if (!compact || !/^[0-9+\-*/().%]+$/.test(compact)) throw new Error("Invalid arithmetic expression.");
  // The strict allowlist above prevents identifiers, strings and property access.
  const result = Function(`"use strict"; return (${compact});`)();
  if (typeof result !== "number" || !Number.isFinite(result)) throw new Error("The result is not a finite number.");
  return result;
}

const tools: NeoTool<any, any>[] = [
  {
    name: "calculator.evaluate",
    description: "Evaluate a basic arithmetic expression.",
    intent: "utility.calculate",
    inputSchema: calculatorSchema,
    riskLevel: "low",
    requiresConfirmation: false,
    timeoutMs: 1500,
    preview: (input) => `Calculate: ${input.expression}`,
    execute: async (input) => ({ expression: input.expression, result: calculateSafely(input.expression) }),
    verify: async (output) => ({
      verified: typeof output.result === "number" && Number.isFinite(output.result),
      message: "Result is a finite number."
    })
  },
  {
    name: "system.status",
    description: "Read the NEO API and database status.",
    intent: "system.status",
    inputSchema: z.object({}),
    riskLevel: "low",
    requiresConfirmation: false,
    timeoutMs: 1500,
    preview: () => "Read backend and database connection status.",
    execute: async () => ({
      api: "online",
      database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
      timestamp: new Date().toISOString()
    }),
    verify: async (output) => ({ verified: output.api === "online", message: "API responded successfully." })
  },
  {
    name: "memory.search",
    description: "Search the authenticated user's saved memories.",
    intent: "memory.search",
    inputSchema: z.object({ query: z.string().min(1).max(120) }),
    riskLevel: "low",
    requiresConfirmation: false,
    timeoutMs: 3000,
    preview: (input) => `Search saved memories for "${input.query}".`,
    execute: async (input, context) => {
      const escaped = input.query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const memories = await Memory.find({
        userId: context.userId,
        deletedAt: null,
        disabled: false,
        content: { $regex: escaped, $options: "i" }
      }).select("content category source confidence pinned updatedAt").sort({ pinned: -1, updatedAt: -1 }).limit(10).lean();
      return { count: memories.length, memories };
    },
    verify: async (output) => ({ verified: Array.isArray(output.memories), message: `Retrieved ${output.count} matching memories.` })
  },
  {
    name: "memory.pin",
    description: "Pin a saved memory so it receives higher retrieval priority.",
    intent: "memory.pin",
    inputSchema: z.object({ memoryId: z.string().regex(/^[a-f\d]{24}$/i) }),
    riskLevel: "medium",
    requiresConfirmation: true,
    timeoutMs: 3000,
    preview: (input) => `Pin memory ${input.memoryId}. This changes stored user data.`,
    execute: async (input, context) => {
      const memory = await Memory.findOneAndUpdate(
        { _id: input.memoryId, userId: context.userId, deletedAt: null },
        { $set: { pinned: true } },
        { new: true }
      ).select("content category pinned");
      if (!memory) throw new Error("Memory not found or not owned by this user.");
      return { id: String(memory._id), content: memory.content, category: memory.category, pinned: memory.pinned };
    },
    verify: async (output) => ({ verified: output.pinned === true, message: "Memory was read back as pinned." })
  },
  {
    name: "memory.delete",
    description: "Soft-delete a saved memory.",
    intent: "memory.delete",
    inputSchema: z.object({ memoryId: z.string().regex(/^[a-f\d]{24}$/i) }),
    riskLevel: "high",
    requiresConfirmation: true,
    timeoutMs: 3000,
    preview: (input) => `Delete memory ${input.memoryId}. The record will be hidden using soft deletion.`,
    execute: async (input, context) => {
      const memory = await Memory.findOneAndUpdate(
        { _id: input.memoryId, userId: context.userId, deletedAt: null },
        { $set: { deletedAt: new Date() } },
        { new: true }
      ).select("_id deletedAt");
      if (!memory) throw new Error("Memory not found or not owned by this user.");
      return { id: String(memory._id), deletedAt: memory.deletedAt };
    },
    verify: async (output) => ({ verified: Boolean(output.deletedAt), message: "Memory was read back with a deletion timestamp." })
  },
  {
    name: "terminal.preview",
    description: "Prepare a terminal command preview without executing it.",
    intent: "terminal.preview",
    inputSchema: z.object({
      command: z.string().min(1).max(300),
      directory: z.string().min(1).max(300)
    }),
    riskLevel: "high",
    requiresConfirmation: true,
    timeoutMs: 1000,
    preview: (input) => `Preview only. Command: ${input.command}\nDirectory: ${input.directory}\nExecution is disabled in Phase 6.`,
    execute: async (input) => ({
      executed: false,
      command: input.command,
      directory: input.directory,
      message: "Command execution is intentionally disabled. Only an auditable preview was created."
    }),
    verify: async (output) => ({
      verified: output.executed === false,
      message: "Verified that no terminal command was executed."
    })
  }
];

export const toolRegistry = new Map(tools.map((tool) => [tool.name, tool]));

export function publicToolList() {
  return tools.map(({ name, description, intent, riskLevel, requiresConfirmation, timeoutMs }) => ({
    name, description, intent, riskLevel, requiresConfirmation, timeoutMs
  }));
}

export function routeIntent(command: string) {
  const text = command.trim();
  const lower = text.toLowerCase();

  const arithmetic = text.match(/(?:calculate|solve|what is)?\s*([0-9][0-9+\-*/().%\s]+)$/i);
  if (arithmetic && /[+\-*/%]/.test(arithmetic[1]!)) {
    return {
      intent: "utility.calculate",
      confidence: 0.98,
      entities: { expression: arithmetic[1]!.trim() },
      requiresConfirmation: false,
      suggestedTool: "calculator.evaluate"
    };
  }

  if (/(system|api|database).*(status|health)|health check/i.test(text)) {
    return {
      intent: "system.status",
      confidence: 0.96,
      entities: {},
      requiresConfirmation: false,
      suggestedTool: "system.status"
    };
  }

  const searchMemory = text.match(/(?:search|find).*(?:memory|memories).*(?:for\s+)?["']?(.+?)["']?$/i);
  if (searchMemory) {
    return {
      intent: "memory.search",
      confidence: 0.91,
      entities: { query: searchMemory[1]!.trim() },
      requiresConfirmation: false,
      suggestedTool: "memory.search"
    };
  }

  const pin = text.match(/pin memory\s+([a-f\d]{24})/i);
  if (pin) {
    return {
      intent: "memory.pin",
      confidence: 0.99,
      entities: { memoryId: pin[1]! },
      requiresConfirmation: true,
      suggestedTool: "memory.pin"
    };
  }

  const remove = text.match(/(?:delete|forget) memory\s+([a-f\d]{24})/i);
  if (remove) {
    return {
      intent: "memory.delete",
      confidence: 0.99,
      entities: { memoryId: remove[1]! },
      requiresConfirmation: true,
      suggestedTool: "memory.delete"
    };
  }

  const terminal = text.match(/(?:run|execute|preview command)\s+(.+)/i);
  if (terminal) {
    return {
      intent: "terminal.preview",
      confidence: 0.76,
      entities: { command: terminal[1]!.trim(), directory: process.cwd() },
      requiresConfirmation: true,
      suggestedTool: "terminal.preview"
    };
  }

  return {
    intent: "general.conversation",
    confidence: 0.55,
    entities: {},
    requiresConfirmation: false,
    suggestedTool: null
  };
}
