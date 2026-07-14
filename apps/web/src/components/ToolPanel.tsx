import { FormEvent, useEffect, useState } from "react";
import { AlertTriangle, Calculator, CheckCircle2, Play, RefreshCw, Route, ShieldAlert, Wrench } from "lucide-react";
import { api, type ToolExecutionRecord, type ToolRoute } from "../api";

type PendingConfirmation = {
  toolName: string;
  input: unknown;
  preview: string;
  riskLevel: "low" | "medium" | "high";
};

const examples = [
  "Calculate 128 * 42",
  "Check system health",
  "Search memories for React",
  "Preview command npm run build"
];

export function ToolPanel() {
  const [command, setCommand] = useState("");
  const [route, setRoute] = useState<ToolRoute | null>(null);
  const [result, setResult] = useState<unknown>(null);
  const [pending, setPending] = useState<PendingConfirmation | null>(null);
  const [logs, setLogs] = useState<ToolExecutionRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function refreshLogs() {
    try {
      const response = await api.listToolExecutions();
      setLogs(response.executions);
    } catch {
      // The panel remains usable even if the audit list cannot be loaded.
    }
  }

  useEffect(() => {
    void refreshLogs();
  }, []);

  async function routeCommand(event?: FormEvent) {
    event?.preventDefault();
    if (!command.trim() || busy) return;
    setBusy(true);
    setError("");
    setResult(null);
    setPending(null);

    try {
      const response = await api.routeToolCommand(command);
      setRoute(response.route);

      if (!response.route.suggestedTool) {
        setResult({ message: "No deterministic tool matched. Send this as a normal conversation instead." });
        return;
      }

      const execution = await api.executeTool(
        response.route.suggestedTool,
        response.route.entities,
        false
      );

      if (execution.confirmationRequired) {
        setPending({
          toolName: response.route.suggestedTool,
          input: response.route.entities,
          preview: execution.tool.preview,
          riskLevel: execution.tool.riskLevel
        });
      } else {
        setResult(execution);
      }
      await refreshLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Command routing failed.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmExecution() {
    if (!pending || busy) return;
    setBusy(true);
    setError("");
    try {
      const execution = await api.executeTool(pending.toolName, pending.input, true);
      setResult(execution);
      setPending(null);
      await refreshLogs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tool execution failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="tool-panel glass">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">PHASE 6</span>
          <h3><Wrench size={19} /> Secure Tool Engine</h3>
          <p>Commands are routed, validated, permission-checked, executed and verified before NEO reports success.</p>
        </div>
        <button className="small-action" onClick={() => void refreshLogs()} title="Refresh audit log">
          <RefreshCw size={15} />
        </button>
      </div>

      <form className="tool-command" onSubmit={routeCommand}>
        <Route size={18} />
        <input
          value={command}
          onChange={(event) => setCommand(event.target.value)}
          placeholder="Try: Calculate 128 * 42"
        />
        <button disabled={!command.trim() || busy}><Play size={17} /> Route</button>
      </form>

      <div className="tool-examples">
        {examples.map((example) => (
          <button key={example} onClick={() => setCommand(example)}>{example}</button>
        ))}
      </div>

      {route && (
        <div className="route-result">
          <span>Intent <strong>{route.intent}</strong></span>
          <span>Confidence <strong>{Math.round(route.confidence * 100)}%</strong></span>
          <span>Tool <strong>{route.suggestedTool || "none"}</strong></span>
        </div>
      )}

      {pending && (
        <div className={`confirmation-card risk-${pending.riskLevel}`}>
          <div className="confirmation-title">
            <ShieldAlert size={20} />
            <strong>{pending.riskLevel.toUpperCase()}-risk confirmation required</strong>
          </div>
          <pre>{pending.preview}</pre>
          <div className="confirmation-actions">
            <button className="reject-action" onClick={() => setPending(null)}>Reject</button>
            <button className="confirm-action" onClick={() => void confirmExecution()} disabled={busy}>
              Confirm and execute
            </button>
          </div>
        </div>
      )}

      {error && <div className="tool-error"><AlertTriangle size={16} /> {error}</div>}

      {result !== null && (
        <div className="tool-output">
          <div><CheckCircle2 size={17} /> Verified result</div>
          <pre>{JSON.stringify(result, null, 2)}</pre>
        </div>
      )}

      <div className="audit-section">
        <h4>Recent audit executions</h4>
        {logs.length === 0 ? (
          <p className="empty-copy">No tool has been executed yet.</p>
        ) : (
          <div className="audit-list">
            {logs.slice(0, 8).map((log) => (
              <div className="audit-row" key={log._id}>
                <span className={`risk-pill ${log.riskLevel}`}>{log.riskLevel}</span>
                <div>
                  <strong>{log.toolName}</strong>
                  <small>{new Date(log.createdAt).toLocaleString()}</small>
                </div>
                <span className={`execution-status status-${log.status}`}>{log.status.replaceAll("_", " ")}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
