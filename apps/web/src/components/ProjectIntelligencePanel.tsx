import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, BrainCircuit, CheckCircle2, ChevronDown, ChevronRight, Code2,
  FileCode2, FolderTree, RefreshCw, Search, ShieldCheck, TestTube2, Undo2
} from "lucide-react";

type TreeNode = {
  name: string;
  path: string;
  type: "file" | "directory";
  size?: number;
  extension?: string;
  children?: TreeNode[];
};

type Report = {
  name: string;
  root: string;
  analysedAt: string;
  fileCount: number;
  directoryCount: number;
  totalBytes: number;
  stack: string[];
  scores: {
    projectHealth: number;
    codeQuality: number;
    security: number;
    testing: number;
    deployment: number;
  };
  scripts: Record<string, string>;
  dependencies: string[];
  devDependencies: string[];
  extensionCounts: Record<string, number>;
  missingFiles: Array<{ file: string; reason: string; priority: "low" | "medium" | "high" }>;
  tree: TreeNode[];
};

function ScoreCard({ label, value }: { label: string; value: number }) {
  return (
    <article className="score-card">
      <span>{label}</span>
      <strong>{value}%</strong>
      <div><i style={{ width: `${value}%` }} /></div>
    </article>
  );
}

function TreeItem({ node, onOpen }: { node: TreeNode; onOpen: (path: string) => void }) {
  const [open, setOpen] = useState(false);
  if (node.type === "directory") {
    return (
      <div className="tree-node">
        <button onClick={() => setOpen(!open)}>
          {open ? <ChevronDown size={14}/> : <ChevronRight size={14}/>}
          <FolderTree size={14}/> {node.name}
        </button>
        {open && <div className="tree-children">{node.children?.map((child) =>
          <TreeItem key={child.path} node={child} onOpen={onOpen}/>
        )}</div>}
      </div>
    );
  }

  return (
    <button className="tree-file" onClick={() => onOpen(node.path)}>
      <FileCode2 size={13}/> {node.name}
    </button>
  );
}

export function ProjectIntelligencePanel() {
  const bridge = window.neoDesktop;
  const [report, setReport] = useState<Report | null>(null);
  const [message, setMessage] = useState(bridge ? "Select a workspace, then analyse it." : "Project intelligence requires the Electron desktop app.");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [selectedPath, setSelectedPath] = useState("");
  const [editorContent, setEditorContent] = useState("");
  const [originalContent, setOriginalContent] = useState("");
  const [previewReady, setPreviewReady] = useState(false);
  const [history, setHistory] = useState<any[]>([]);

  async function refreshHistory() {
    if (!bridge) return;
    const response = await bridge.getPatchHistory();
    if (response.success) setHistory(response.history);
  }

  useEffect(() => { void refreshHistory(); }, []);

  async function selectAndAnalyse() {
    if (!bridge) return;
    setBusy(true);
    try {
      const selected = await bridge.selectFolder();
      if (!selected.success) {
        setMessage("Workspace selection cancelled.");
        return;
      }
      const response = await bridge.analyseProject();
      if (!response.success) {
        setMessage(response.message);
        return;
      }
      setReport(response.report);
      setMessage(`Analysed ${response.report.fileCount} files in ${response.report.name}.`);
    } finally {
      setBusy(false);
    }
  }

  async function analyseCurrent() {
    if (!bridge) return;
    setBusy(true);
    try {
      const response = await bridge.analyseProject();
      if (!response.success) {
        setMessage(response.message);
        return;
      }
      setReport(response.report);
      setMessage("Project report refreshed.");
    } finally {
      setBusy(false);
    }
  }

  async function searchProject(event: FormEvent) {
    event.preventDefault();
    if (!bridge || !query.trim()) return;
    setBusy(true);
    try {
      const response = await bridge.searchProject(query);
      if (!response.success) {
        setMessage(response.message);
        return;
      }
      setSearchResults(response.results);
      setMessage(`Found ${response.results.length} matching files.`);
    } finally {
      setBusy(false);
    }
  }

  async function openFile(path: string) {
    if (!bridge) return;
    const response = await bridge.readProjectFile(path);
    if (!response.success) {
      setMessage(response.message);
      return;
    }
    setSelectedPath(path);
    setOriginalContent(response.content);
    setEditorContent(response.content);
    setPreviewReady(false);
    setMessage(`Loaded ${path}.`);
  }

  async function applyPatch() {
    if (!bridge || !selectedPath || !previewReady) return;
    const response = await bridge.applyPatch(selectedPath, editorContent, true);
    setMessage(response.message);
    if (response.success) {
      setOriginalContent(editorContent);
      setPreviewReady(false);
      await refreshHistory();
      await analyseCurrent();
    }
  }

  async function undo(historyId: string) {
    if (!bridge) return;
    const response = await bridge.undoPatch(historyId);
    setMessage(response.message);
    if (response.success) {
      await refreshHistory();
      if (selectedPath === response.relativePath) await openFile(selectedPath);
      await analyseCurrent();
    }
  }

  const diffSummary = useMemo(() => {
    if (!selectedPath) return null;
    const before = originalContent.split(/\r?\n/);
    const after = editorContent.split(/\r?\n/);
    let changed = 0;
    const total = Math.max(before.length, after.length);
    for (let index = 0; index < total; index++) if (before[index] !== after[index]) changed++;
    return { before: before.length, after: after.length, changed };
  }, [originalContent, editorContent, selectedPath]);

  return (
    <section className="project-intelligence glass">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">PHASE 9 · PROJECT INTELLIGENCE</span>
          <h3><BrainCircuit size={19}/> Advanced Coding Workspace</h3>
          <p>Analyse a real project, inspect its structure, search code, preview changes, apply verified patches and undo them.</p>
        </div>
        <button className="small-action" onClick={analyseCurrent} disabled={!bridge || busy} title="Refresh report">
          <RefreshCw size={15}/>
        </button>
      </div>

      <div className="project-toolbar">
        <button onClick={selectAndAnalyse} disabled={!bridge || busy}><FolderTree size={17}/> Select and analyse project</button>
        {report && <span>{report.root}</span>}
      </div>

      {message && <p className="desktop-message">{message}</p>}

      {report && (
        <>
          <div className="score-grid">
            <ScoreCard label="Project Health" value={report.scores.projectHealth}/>
            <ScoreCard label="Code Quality" value={report.scores.codeQuality}/>
            <ScoreCard label="Security" value={report.scores.security}/>
            <ScoreCard label="Testing" value={report.scores.testing}/>
            <ScoreCard label="Deployment" value={report.scores.deployment}/>
          </div>

          <div className="project-summary-grid">
            <article>
              <span>Detected stack</span>
              <div className="stack-tags">{report.stack.map((item) => <i key={item}>{item}</i>)}</div>
            </article>
            <article>
              <span>Project size</span>
              <strong>{report.fileCount} files · {report.directoryCount} folders</strong>
              <small>{(report.totalBytes / 1024 / 1024).toFixed(2)} MB scanned</small>
            </article>
            <article>
              <span>Available scripts</span>
              <div className="script-list">{Object.entries(report.scripts).slice(0, 8).map(([name, script]) =>
                <code key={name}>npm run {name} → {script}</code>
              )}</div>
            </article>
          </div>

          {!!report.missingFiles.length && (
            <div className="missing-report">
              <h4><AlertTriangle size={16}/> Missing or recommended items</h4>
              {report.missingFiles.map((item) => (
                <article key={item.file}>
                  <span className={`priority-${item.priority}`}>{item.priority}</span>
                  <div><strong>{item.file}</strong><p>{item.reason}</p></div>
                </article>
              ))}
            </div>
          )}

          <form className="project-search" onSubmit={searchProject}>
            <Search size={17}/>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search files and code…"/>
            <button disabled={!query.trim() || busy}>Search</button>
          </form>

          {!!searchResults.length && (
            <div className="search-results">
              {searchResults.map((result) => (
                <button key={result.path} onClick={() => openFile(result.path)}>
                  <strong>{result.path}</strong>
                  {result.matches?.[0] && <small>Line {result.matches[0].line}: {result.matches[0].preview}</small>}
                </button>
              ))}
            </div>
          )}

          <div className="coding-grid">
            <div className="project-tree">
              <h4>Folder tree</h4>
              {report.tree.map((node) => <TreeItem key={node.path} node={node} onOpen={openFile}/>)}
            </div>

            <div className="project-editor">
              <div className="editor-heading">
                <div><Code2 size={16}/><strong>{selectedPath || "Select a text file"}</strong></div>
                {diffSummary && <small>{diffSummary.changed} changed lines · {diffSummary.before} → {diffSummary.after} lines</small>}
              </div>
              <textarea
                value={editorContent}
                onChange={(event) => { setEditorContent(event.target.value); setPreviewReady(false); }}
                disabled={!selectedPath}
                spellCheck={false}
                placeholder="Select a file from the tree or search results."
              />
              <div className="editor-actions">
                <button disabled={!selectedPath || editorContent === originalContent} onClick={() => setPreviewReady(true)}>
                  <ShieldCheck size={16}/> Preview patch
                </button>
                <button disabled={!previewReady} className="apply-patch" onClick={applyPatch}>
                  <CheckCircle2 size={16}/> Apply and verify
                </button>
              </div>

              {previewReady && (
                <div className="patch-preview">
                  <strong>Patch confirmation</strong>
                  <p>Target: <code>{selectedPath}</code></p>
                  <p>{diffSummary?.changed || 0} lines differ. Applying will create an undo history entry.</p>
                  <pre>{editorContent.slice(0, 3000)}</pre>
                </div>
              )}
            </div>
          </div>

          <div className="patch-history">
            <h4><Undo2 size={16}/> Patch history</h4>
            {!history.length ? <p>No reversible patch has been applied in this session.</p> :
              history.map((entry) => (
                <article key={entry.id}>
                  <div><strong>{entry.relativePath}</strong><small>{entry.operation} · {new Date(entry.createdAt).toLocaleString()}</small></div>
                  <button onClick={() => undo(entry.id)}><Undo2 size={14}/> Undo</button>
                </article>
              ))
            }
          </div>

          <div className="quality-notes">
            <article><TestTube2/><div><strong>Testing guidance</strong><p>{report.scores.testing < 60 ? "Add unit tests, integration tests and a standard npm test script." : "Automated test signals were detected."}</p></div></article>
            <article><ShieldCheck/><div><strong>Security guidance</strong><p>{report.scores.security < 70 ? "Review secrets, validation, authentication and dependency security." : "Basic security signals were detected; manual review is still required."}</p></div></article>
          </div>
        </>
      )}
    </section>
  );
}
