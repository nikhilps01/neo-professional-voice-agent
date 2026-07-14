const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export type User = { id: string; name: string; email: string };
export type ChatMessage = { role: "user" | "assistant"; content: string };
export type MemoryCategory = "general" | "preference" | "project" | "study" | "career" | "episodic";

export type ToolRisk = "low" | "medium" | "high";
export type ToolRoute = {
  intent: string;
  confidence: number;
  entities: Record<string, unknown>;
  requiresConfirmation: boolean;
  suggestedTool: string | null;
};
export type ToolExecutionRecord = {
  _id: string;
  toolName: string;
  intent: string;
  riskLevel: ToolRisk;
  status: string;
  confirmed: boolean;
  durationMs?: number;
  verification?: { verified: boolean; message: string };
  createdAt: string;
};

export type MemoryRecord = { _id: string; content: string; category: MemoryCategory; source: string; confidence: number; sensitivity: "normal" | "sensitive"; pinned: boolean; disabled: boolean; createdAt: string; updatedAt: string };

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem("neo_token");
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || "Request failed.");
  return data;
}

export const api = {
  register: (payload: { name: string; email: string; password: string }) =>
    request<{ success: true; token: string; user: User }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ success: true; token: string; user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  health: () => request<any>("/health"),

  finalDashboard: () => request<any>("/final/dashboard"),
  createTask: (payload: any) => request<any>("/final/tasks", { method: "POST", body: JSON.stringify(payload) }),
  updateTask: (id: string, payload: any) => request<any>(`/final/tasks/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  saveStudyProgress: (payload: any) => request<any>("/final/study", { method: "POST", body: JSON.stringify(payload) }),
  createJob: (payload: any) => request<any>("/final/jobs", { method: "POST", body: JSON.stringify(payload) }),
  createAutomation: (payload: any) => request<any>("/final/automations", { method: "POST", body: JSON.stringify(payload) }),
  runAgents: (payload: any) => request<any>("/final/agents/run", { method: "POST", body: JSON.stringify(payload) }),
  listIntegrations: () => request<any>("/final/integrations"),
  integrationHealth: (provider: string) => request<any>(`/final/integrations/${provider}/health`, { method: "POST" }),
  localAiStatus: () => request<any>("/final/local-ai/status"),

  analyseVision: (payload: { imageDataUrl: string; prompt: string }) =>
    request<{
      success: true;
      mode: "demo" | "live";
      analysis: {
        summary?: string;
        visibleText?: string[];
        detectedErrors?: Array<{ text: string; likelyCause: string; severity: "low" | "medium" | "high" }>;
        layoutIssues?: Array<{ area: string; issue: string; suggestion: string }>;
        nextSteps?: string[];
        confidence?: number;
      };
      limitation?: string;
    }>("/vision/analyse", {
      method: "POST",
      body: JSON.stringify(payload)
    }),

  listMemories: (search = "") => request<{ success: true; memories: MemoryRecord[] }>(`/memories${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  createMemory: (payload: { content: string; category: MemoryCategory; sensitivity?: "normal" | "sensitive"; pinned?: boolean }) => request<{ success: true; memory: MemoryRecord }>("/memories", { method: "POST", body: JSON.stringify(payload) }),
  updateMemory: (id: string, payload: Partial<Pick<MemoryRecord, "content" | "category" | "pinned" | "disabled">>) => request<{ success: true; memory: MemoryRecord }>(`/memories/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  deleteMemory: (id: string) => request<{ success: true }>(`/memories/${id}`, { method: "DELETE" }),

  routeToolCommand: (command: string) =>
    request<{ success: true; route: ToolRoute }>("/tools/route", {
      method: "POST",
      body: JSON.stringify({ command })
    }),

  executeTool: async (toolName: string, input: unknown, confirmed = false) => {
    const token = localStorage.getItem("neo_token");
    const response = await fetch(`${API_URL}/tools/execute`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify({ toolName, input, confirmed })
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 202 && data.confirmationRequired) return data;
    if (!response.ok) throw new Error(data.message || "Tool execution failed.");
    return data;
  },

  listToolExecutions: () =>
    request<{ success: true; executions: ToolExecutionRecord[] }>("/tools/executions"),

  async streamChat(
    payload: { message: string; history: ChatMessage[] },
    onToken: (token: string) => void,
    signal?: AbortSignal,
    onMemories?: (memories: { id: string; content: string; category: string; source: string }[]) => void
  ): Promise<{ mode: "demo" | "live" }> {
    const token = localStorage.getItem("neo_token");
    const response = await fetch(`${API_URL}/chat/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: JSON.stringify(payload),
      signal
    });

    if (!response.ok || !response.body) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.message || "Streaming request failed.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let mode: "demo" | "live" = "demo";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split("\n\n");
      buffer = events.pop() || "";

      for (const event of events) {
        const dataLine = event.split("\n").find((line) => line.startsWith("data: "));
        if (!dataLine) continue;
        const data = JSON.parse(dataLine.slice(6));
        if (data.type === "meta") mode = data.mode;
        if (data.type === "memory") onMemories?.(data.memories || []);
        if (data.type === "token") onToken(data.token);
        if (data.type === "error") throw new Error(data.message);
      }
    }

    return { mode };
  }
};
