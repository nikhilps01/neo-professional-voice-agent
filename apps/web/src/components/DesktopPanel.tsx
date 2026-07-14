import { useEffect, useState } from "react";
import { AppWindow, Bell, Calculator, Code2, FolderOpen, Gauge, Globe, HardDrive, MonitorCog, RefreshCw, TerminalSquare } from "lucide-react";

export function DesktopPanel() {
  const bridge = window.neoDesktop;
  const [info, setInfo] = useState<any>(null);
  const [message, setMessage] = useState(bridge ? "Desktop bridge connected." : "Open this project through Electron to enable desktop controls.");
  const [selected, setSelected] = useState<string>("");

  async function refresh() {
    if (!bridge) return;
    try {
      const [system, workspace] = await Promise.all([bridge.getSystemInfo(), bridge.getWorkspace()]);
      setInfo(system);
      if (workspace.path) setSelected(workspace.path);
      setMessage("System telemetry updated.");
    } catch {
      setMessage("System telemetry could not be loaded.");
    }
  }

  useEffect(() => { void refresh(); }, []);

  async function open(app: "vscode"|"browser"|"calculator"|"explorer"|"notepad"|"terminal") {
    if (!bridge) return;
    const result = await bridge.openApplication(app);
    setMessage(result.message);
  }

  async function chooseWorkspace() {
    if (!bridge) return;
    const result = await bridge.selectFolder();
    if (result.success) {
      setSelected(result.path);
      setMessage(`Workspace selected: ${result.name}`);
    }
  }

  async function openWorkspace() {
    if (!bridge) return;
    const result = await bridge.openWorkspaceInVSCode();
    setMessage(result.message);
  }

  return (
    <section className="desktop-panel glass">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">DESKTOP AUTOMATION · PHASE 7</span>
          <h3>Voice-controlled local actions</h3>
        </div>
        <button onClick={refresh} disabled={!bridge}><RefreshCw size={17}/> Refresh</button>
      </div>

      <div className="telemetry-grid">
        <article><Gauge/><span>CPU</span><strong>{info ? `${info.cpuLoad}%` : "—"}</strong></article>
        <article><MonitorCog/><span>Memory</span><strong>{info ? `${info.memoryUsed}%` : "—"}</strong></article>
        <article><HardDrive/><span>Disk</span><strong>{info?.diskUsed != null ? `${info.diskUsed}%` : "—"}</strong></article>
        <article><AppWindow/><span>Platform</span><strong>{info?.platform || "Web mode"}</strong></article>
      </div>

      <div className="desktop-actions">
        <button onClick={() => open("vscode")} disabled={!bridge}><Code2/>VS Code</button>
        <button onClick={() => open("browser")} disabled={!bridge}><Globe/>Browser</button>
        <button onClick={() => open("calculator")} disabled={!bridge}><Calculator/>Calculator</button>
        <button onClick={() => open("explorer")} disabled={!bridge}><FolderOpen/>Explorer</button>
        <button onClick={() => open("notepad")} disabled={!bridge}><AppWindow/>Notepad</button>
        <button onClick={() => open("terminal")} disabled={!bridge}><TerminalSquare/>Terminal</button>
        <button onClick={chooseWorkspace} disabled={!bridge}><FolderOpen/>Select workspace</button>
        <button onClick={openWorkspace} disabled={!bridge || !selected}><Code2/>Open project in VS Code</button>
        <button onClick={() => bridge?.notify("NEO OS", "Desktop notification confirmed by Electron.")} disabled={!bridge}><Bell/>Test notification</button>
      </div>

      <p className="desktop-message">{message}</p>
      {selected && <code className="selected-path">{selected}</code>}
    </section>
  );
}
