import { FormEvent, useState } from "react";
import { CheckCircle2, Code2, FilePlus2, ShieldAlert } from "lucide-react";

export function CodeActionPanel() {
  const bridge = window.neoDesktop;
  const [relativePath, setRelativePath] = useState("src/neo-generated.ts");
  const [content, setContent] = useState(
`export function greetFromNeo(name: string): string {
  return \`Hello, \${name}. This file was created after explicit confirmation.\`;
}
`
  );
  const [preview, setPreview] = useState<any>(null);
  const [result, setResult] = useState<any>(null);
  const [message, setMessage] = useState("");

  async function prepare(event: FormEvent) {
    event.preventDefault();
    if (!bridge) return;
    setResult(null);
    const response = await bridge.previewWriteFile(relativePath, content);
    if (!response.success) {
      setMessage(response.message);
      setPreview(null);
      return;
    }
    setPreview(response);
    setMessage("Review the exact target and content before applying.");
  }

  async function apply() {
    if (!bridge || !preview) return;
    const response = await bridge.writeFile(relativePath, content, true);
    setResult(response);
    setPreview(null);
    setMessage(response.message);
  }

  return (
    <section className="code-action-panel glass">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">SAFE CODING ACTIONS</span>
          <h3><Code2 size={19}/> Create code inside selected workspace</h3>
          <p>NEO cannot silently edit your computer. Select a workspace, preview the target file, then confirm the write.</p>
        </div>
      </div>

      <form onSubmit={prepare} className="code-write-form">
        <label>
          Relative file path
          <input value={relativePath} onChange={(event) => setRelativePath(event.target.value)} placeholder="src/components/Button.tsx" />
        </label>
        <label>
          Code
          <textarea value={content} onChange={(event) => setContent(event.target.value)} rows={9} />
        </label>
        <button disabled={!bridge}><FilePlus2 size={17}/> Preview file change</button>
      </form>

      {message && <p className="desktop-message">{message}</p>}

      {preview && (
        <div className="file-confirmation">
          <div><ShieldAlert size={19}/><strong>Explicit confirmation required</strong></div>
          <p><b>Operation:</b> {preview.operation}</p>
          <p><b>Target:</b> <code>{preview.target}</code></p>
          <p><b>Size:</b> {preview.bytes} bytes</p>
          <pre>{preview.newPreview}</pre>
          <div className="confirmation-actions">
            <button type="button" className="reject-action" onClick={() => setPreview(null)}>Reject</button>
            <button type="button" className="confirm-action" onClick={apply}>Apply and verify</button>
          </div>
        </div>
      )}

      {result?.success && (
        <div className="write-success"><CheckCircle2 size={17}/> {result.message} <code>{result.relativePath}</code></div>
      )}
    </section>
  );
}
