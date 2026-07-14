import { useEffect, useState } from "react";
import { Brain, Pin, Plus, Search, Trash2 } from "lucide-react";
import { api, type MemoryCategory, type MemoryRecord } from "../api";

const categories: MemoryCategory[] = ["general", "preference", "project", "study", "career", "episodic"];

export function MemoryPanel({ usedMemories }: { usedMemories: { id: string; content: string; category: string; source: string }[] }) {
  const [open, setOpen] = useState(false);
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [content, setContent] = useState("");
  const [category, setCategory] = useState<MemoryCategory>("general");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  async function load(query = "") {
    try { const result = await api.listMemories(query); setMemories(result.memories); }
    catch (error) { setStatus(error instanceof Error ? error.message : "Could not load memories."); }
  }
  useEffect(() => { if (open) void load(); }, [open]);

  async function save() {
    if (!content.trim()) return;
    setStatus("Saving…");
    try {
      await api.createMemory({ content: content.trim(), category });
      setContent(""); setStatus("Memory saved."); await load(search);
    } catch (error) { setStatus(error instanceof Error ? error.message : "Could not save memory."); }
  }

  return <section className="memory-shell glass">
    <button className="memory-header" onClick={() => setOpen((value) => !value)}>
      <span><Brain size={18} /> Memory Brain</span><small>{memories.length || "Manage"} memories · {open ? "Close" : "Open"}</small>
    </button>
    {usedMemories.length > 0 && <div className="memory-used"><strong>Used in latest answer:</strong>{usedMemories.map((memory) => <span key={memory.id}>[{memory.category}] {memory.content}</span>)}</div>}
    {open && <div className="memory-body">
      <div className="memory-create">
        <textarea value={content} onChange={(event) => setContent(event.target.value)} placeholder="Example: Explain technical topics to me in simple Hinglish." maxLength={4000} />
        <select value={category} onChange={(event) => setCategory(event.target.value as MemoryCategory)}>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select>
        <button onClick={save}><Plus size={16} /> Remember this</button>
      </div>
      <div className="memory-search"><Search size={15} /><input value={search} onChange={(event) => { setSearch(event.target.value); void load(event.target.value); }} placeholder="Search memories" /></div>
      {status && <small className="memory-status">{status}</small>}
      <div className="memory-list">{memories.map((memory) => <article key={memory._id} className={memory.pinned ? "pinned" : ""}>
        <div><small>{memory.category} · {memory.source}</small><p>{memory.content}</p></div>
        <div className="memory-actions">
          <button title="Pin or unpin" onClick={async () => { await api.updateMemory(memory._id, { pinned: !memory.pinned }); await load(search); }}><Pin size={14} /></button>
          <button title="Forget" onClick={async () => { await api.deleteMemory(memory._id); await load(search); }}><Trash2 size={14} /></button>
        </div>
      </article>)}</div>
    </div>}
  </section>;
}
