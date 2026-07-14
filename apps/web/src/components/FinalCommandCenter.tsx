import { FormEvent, useEffect, useState } from "react";
import {
  Bot, BriefcaseBusiness, CalendarClock, CheckCircle2, CloudCog, GraduationCap,
  Link2, ListTodo, Play, Plus, RefreshCw, Workflow
} from "lucide-react";
import { api } from "../api";

export function FinalCommandCenter() {
  const [data, setData] = useState<any>(null);
  const [message, setMessage] = useState("");
  const [task, setTask] = useState("");
  const [topic, setTopic] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [agentGoal, setAgentGoal] = useState("");
  const [agentResult, setAgentResult] = useState("");
  const [busy, setBusy] = useState(false);
  const [localAi, setLocalAi] = useState<any>(null);

  async function refresh() {
    setBusy(true);
    try {
      const [dashboard, local] = await Promise.all([api.finalDashboard(), api.localAiStatus()]);
      setData(dashboard);
      setLocalAi(local);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Dashboard could not load.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { void refresh(); }, []);

  async function addTask(event: FormEvent) {
    event.preventDefault();
    if (!task.trim()) return;
    await api.createTask({ title: task, priority: "high", tags: ["neo"] });
    setTask("");
    setMessage("Task created and confirmed by backend.");
    await refresh();
  }

  async function addStudy(event: FormEvent) {
    event.preventDefault();
    if (!topic.trim()) return;
    await api.saveStudyProgress({ topic, category: "dsa", mastery: 10, notes: "Created from NEO final dashboard." });
    setTopic("");
    setMessage("Study topic saved.");
    await refresh();
  }

  async function addJob(event: FormEvent) {
    event.preventDefault();
    if (!company.trim() || !role.trim()) return;
    await api.createJob({ company, role, status: "saved" });
    setCompany(""); setRole("");
    setMessage("Job opportunity saved.");
    await refresh();
  }

  async function runAgents(event: FormEvent) {
    event.preventDefault();
    if (!agentGoal.trim()) return;
    setBusy(true);
    try {
      const response = await api.runAgents({
        goal: agentGoal,
        agents: ["manager","architect","coding","testing","security","devops"]
      });
      setAgentResult(response.result);
      setMessage(response.mode === "live" ? "Multi-agent review completed." : response.limitation);
    } finally { setBusy(false); }
  }

  async function createWeeklyAutomation() {
    await api.createAutomation({
      name: "Weekly placement report",
      trigger: { type: "schedule", config: { cron: "0 19 * * 0" } },
      conditions: [],
      actions: [{ type: "generate_report", report: "placement_weekly" }, { type: "notification" }]
    });
    setMessage("Automation definition saved. A production scheduler worker is still required.");
    await refresh();
  }

  if (!data) return <section className="final-center glass"><p>{busy ? "Loading final command center…" : message}</p></section>;

  return (
    <section className="final-center glass">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">NEO OS · FINAL ADVANCED EDITION</span>
          <h3><Bot size={20}/> Unified Command Center</h3>
          <p>Study, career, tasks, agents, automations, integrations and local-AI readiness in one authenticated workspace.</p>
        </div>
        <button className="small-action" onClick={refresh}><RefreshCw size={15}/></button>
      </div>

      <div className="final-stats">
        <article><ListTodo/><span>Tasks</span><strong>{data.tasks.length}</strong></article>
        <article><GraduationCap/><span>Study topics</span><strong>{data.study.length}</strong></article>
        <article><BriefcaseBusiness/><span>Job tracker</span><strong>{data.jobs.length}</strong></article>
        <article><Workflow/><span>Automations</span><strong>{data.automations.length}</strong></article>
        <article><CheckCircle2/><span>Readiness</span><strong>{data.readiness}%</strong></article>
      </div>

      <div className="final-grid">
        <article className="final-card">
          <h4><ListTodo size={17}/> Smart Tasks</h4>
          <form onSubmit={addTask}><input value={task} onChange={e => setTask(e.target.value)} placeholder="Complete authentication module"/><button><Plus size={15}/></button></form>
          <div className="mini-list">{data.tasks.slice(0,5).map((x:any)=><span key={x._id}>{x.title}<i>{x.status}</i></span>)}</div>
        </article>

        <article className="final-card">
          <h4><GraduationCap size={17}/> Study Command Center</h4>
          <form onSubmit={addStudy}><input value={topic} onChange={e => setTopic(e.target.value)} placeholder="Linked List"/><button><Plus size={15}/></button></form>
          <div className="mini-list">{data.study.slice(0,5).map((x:any)=><span key={x._id}>{x.topic}<i>{x.mastery}%</i></span>)}</div>
        </article>

        <article className="final-card">
          <h4><BriefcaseBusiness size={17}/> Career Tracker</h4>
          <form onSubmit={addJob} className="two-inputs"><input value={company} onChange={e => setCompany(e.target.value)} placeholder="Company"/><input value={role} onChange={e => setRole(e.target.value)} placeholder="Role"/><button><Plus size={15}/></button></form>
          <div className="mini-list">{data.jobs.slice(0,5).map((x:any)=><span key={x._id}>{x.company} · {x.role}<i>{x.status}</i></span>)}</div>
        </article>

        <article className="final-card agent-card">
          <h4><Bot size={17}/> Multi-Agent Brain</h4>
          <form onSubmit={runAgents}><textarea value={agentGoal} onChange={e => setAgentGoal(e.target.value)} rows={4} placeholder="Review my project architecture and create a safe implementation plan."/><button><Play size={15}/> Run review</button></form>
          {agentResult && <pre>{agentResult}</pre>}
        </article>

        <article className="final-card">
          <h4><Workflow size={17}/> Automation Studio</h4>
          <p>Create a weekly placement report workflow with schedule, report generation and notification actions.</p>
          <button onClick={createWeeklyAutomation}><CalendarClock size={15}/> Create weekly automation</button>
          <div className="mini-list">{data.automations.slice(0,4).map((x:any)=><span key={x._id}>{x.name}<i>{x.lastStatus}</i></span>)}</div>
        </article>

        <article className="final-card">
          <h4><Link2 size={17}/> Integrations</h4>
          <div className="integration-list">{data.integrations.map((x:any)=><span key={x.provider}>{x.provider}<i className={`connector-${x.status}`}>{x.status}</i></span>)}</div>
          <small>No connector is shown as connected without an OAuth token and health check.</small>
        </article>

        <article className="final-card">
          <h4><CloudCog size={17}/> Local AI Privacy</h4>
          <p>Mode: <b>{localAi?.currentMode}</b></p>
          <div className="integration-list">
            {localAi && Object.entries(localAi.configured).map(([name,value])=><span key={name}>{name}<i>{value ? "configured" : "not configured"}</i></span>)}
          </div>
        </article>
      </div>

      {message && <p className="desktop-message">{message}</p>}
    </section>
  );
}
