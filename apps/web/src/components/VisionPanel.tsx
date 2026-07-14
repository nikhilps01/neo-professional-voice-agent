import { ChangeEvent, useRef, useState } from "react";
import { AlertTriangle, Camera, Eye, FileImage, Loader2, MonitorUp, ShieldCheck, X } from "lucide-react";
import { api } from "../api";

type Analysis = {
  summary?: string;
  visibleText?: string[];
  detectedErrors?: Array<{ text: string; likelyCause: string; severity: "low" | "medium" | "high" }>;
  layoutIssues?: Array<{ area: string; issue: string; suggestion: string }>;
  nextSteps?: string[];
  confidence?: number;
};

export function VisionPanel() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState("");
  const [prompt, setPrompt] = useState(
    "Analyse this screenshot. Find visible errors, likely causes, broken layout areas and give ordered safe next steps."
  );
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [mode, setMode] = useState<"demo" | "live" | null>(null);
  const [limitation, setLimitation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  function acceptFile(file?: File) {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setMessage("Only PNG, JPEG and WebP files are supported.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMessage("Image must be smaller than 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setImage(String(reader.result || ""));
      setAnalysis(null);
      setMessage(`${file.name} ready for analysis.`);
    };
    reader.readAsDataURL(file);
  }

  async function captureDesktop() {
    const bridge = window.neoDesktop;
    if (!bridge) {
      setMessage("Desktop capture is available only in the Electron application. You can upload a screenshot in browser mode.");
      return;
    }
    setBusy(true);
    try {
      const result = await bridge.captureScreen();
      if (!result.success || !result.imageDataUrl) {
        setMessage(result.message || "Screen capture failed.");
        return;
      }
      setImage(result.imageDataUrl);
      setAnalysis(null);
      setMessage(`Captured ${result.sourceName || "screen"} after your explicit action.`);
    } finally {
      setBusy(false);
    }
  }

  async function analyse() {
    if (!image || busy) return;
    setBusy(true);
    setMessage("");
    setLimitation("");
    try {
      const response = await api.analyseVision({ imageDataUrl: image, prompt });
      setAnalysis(response.analysis);
      setMode(response.mode);
      setLimitation(response.limitation || "");
      setMessage(response.mode === "live" ? "Vision analysis completed." : "Image validated in demo mode.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Vision analysis failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="vision-panel glass">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">PHASE 8 · VISION</span>
          <h3><Eye size={19}/> Screen Understanding</h3>
          <p>Capture only after permission, inspect visible errors and receive grounded UI or debugging guidance.</p>
        </div>
        <div className="vision-privacy"><ShieldCheck size={16}/> No background recording</div>
      </div>

      <div className="vision-actions">
        <button onClick={captureDesktop} disabled={busy || !window.neoDesktop}>
          <MonitorUp size={17}/> Capture current screen
        </button>
        <button onClick={() => fileInput.current?.click()} disabled={busy}>
          <FileImage size={17}/> Upload screenshot
        </button>
        <input
          ref={fileInput}
          hidden
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(event: ChangeEvent<HTMLInputElement>) => acceptFile(event.target.files?.[0])}
        />
      </div>

      {image && (
        <div className="vision-preview">
          <img src={image} alt="Screenshot selected for NEO vision analysis" />
          <button onClick={() => { setImage(""); setAnalysis(null); }} title="Remove image"><X size={16}/></button>
        </div>
      )}

      <label className="vision-prompt">
        Analysis instruction
        <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={3}/>
      </label>

      <button className="analyse-button" disabled={!image || busy || !prompt.trim()} onClick={analyse}>
        {busy ? <Loader2 className="spin" size={18}/> : <Camera size={18}/>}
        {busy ? "Analysing…" : "Analyse screenshot"}
      </button>

      {message && <p className="desktop-message">{message}</p>}
      {limitation && <div className="vision-limitation"><AlertTriangle size={16}/>{limitation}</div>}

      {analysis && (
        <div className="vision-results">
          <div className="vision-summary">
            <span>{mode === "live" ? "LIVE VISION" : "DEMO VALIDATION"}</span>
            <h4>{analysis.summary || "No summary returned."}</h4>
            <small>Confidence: {Math.round((analysis.confidence || 0) * 100)}%</small>
          </div>

          {!!analysis.detectedErrors?.length && (
            <div>
              <h4>Detected errors</h4>
              {analysis.detectedErrors.map((error, index) => (
                <article className={`vision-error severity-${error.severity}`} key={index}>
                  <strong>{error.text}</strong>
                  <p>{error.likelyCause}</p>
                </article>
              ))}
            </div>
          )}

          {!!analysis.layoutIssues?.length && (
            <div>
              <h4>Layout issues</h4>
              {analysis.layoutIssues.map((issue, index) => (
                <article className="vision-issue" key={index}>
                  <strong>{issue.area}: {issue.issue}</strong>
                  <p>{issue.suggestion}</p>
                </article>
              ))}
            </div>
          )}

          {!!analysis.visibleText?.length && (
            <details>
              <summary>Important visible text</summary>
              <ul>{analysis.visibleText.map((text, index) => <li key={index}>{text}</li>)}</ul>
            </details>
          )}

          {!!analysis.nextSteps?.length && (
            <div>
              <h4>Recommended next steps</h4>
              <ol>{analysis.nextSteps.map((step, index) => <li key={index}>{step}</li>)}</ol>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
