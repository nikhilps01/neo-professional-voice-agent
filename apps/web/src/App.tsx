import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, BrainCircuit, Code2, Files, Languages, LogOut, Mic, MicOff, Send, Settings, ShieldCheck, Sparkles, Square, Volume2 } from "lucide-react";
import neoLogo from "./assets/neo-logo.svg";
import { api, type User } from "./api";
import { useNeoVoice, type VoiceLanguage } from "./voice";
import { useWakeWord } from "./wakeWord";
import { DesktopPanel } from "./components/DesktopPanel";
import { MemoryPanel } from "./components/MemoryPanel";
import { ToolPanel } from "./components/ToolPanel";
import { CodeActionPanel } from "./components/CodeActionPanel";
import { runDesktopCommand } from "./desktopCommands";
import { VisionPanel } from "./components/VisionPanel";
import { ProjectIntelligencePanel } from "./components/ProjectIntelligencePanel";
import { FinalCommandCenter } from "./components/FinalCommandCenter";

type Message = { role: "user" | "assistant"; content: string };

export default function App() {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem("neo_user");
    return saved ? JSON.parse(saved) : null;
  });
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: "Hello Nikhil. NEO is online. Aap voice me command dijiye—main sununga, jawab dunga aur approved desktop work execute karunga." }
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [health, setHealth] = useState<any>(null);
  const [language, setLanguage] = useState<VoiceLanguage>("en-IN");
  const [continuous, setContinuous] = useState(true);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [wakeEnabled, setWakeEnabled] = useState(() => localStorage.getItem("neo_wake_enabled") !== "false");
  const [wakeNotice, setWakeNotice] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const [usedMemories, setUsedMemories] = useState<{ id: string; content: string; category: string; source: string }[]>([]);

  const submitTextRef = useRef<(text: string) => void>(() => undefined);
  const voice = useNeoVoice({
    language,
    continuous,
    onFinalTranscript: (text) => {
      setInput(text);
      window.setTimeout(() => submitTextRef.current(text), 50);
    }
  });

  const wake = useWakeWord({
    enabled: wakeEnabled,
    language,
    paused: voice.listening || voice.speaking || sending,
    onWake: () => {
      setWakeNotice("Wake phrase detected — listening for your command");
      window.neoDesktop?.setWakeStatus?.("detected");
      window.neoDesktop?.showWindow?.();
      window.setTimeout(() => { voice.startListening(); setWakeNotice(""); }, 300);
    }
  });

  useEffect(() => {
    localStorage.setItem("neo_wake_enabled", String(wakeEnabled));
    window.neoDesktop?.setWakeStatus?.(wakeEnabled ? wake.status : "off");
  }, [wakeEnabled, wake.status]);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth({ database: "offline", aiMode: "unknown" }));
  }, []);

  async function submitText(raw: string) {
    const message = raw.trim();
    if (!message || sending || !user) return;

    voice.stopSpeaking();

    const desktopResult = await runDesktopCommand(message);
    if (desktopResult.handled) {
      const reply = desktopResult.reply || "Desktop action completed.";
      setMessages((current) => [
        ...current,
        { role: "user", content: message },
        { role: "assistant", content: reply }
      ]);
      setInput("");
      if (autoSpeak) voice.speak(reply);
      return;
    }

    const history = messages.slice(-10);
    setMessages((current) => [
      ...current,
      { role: "user", content: message },
      { role: "assistant", content: "" }
    ]);
    setInput("");
    setSending(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let completeReply = "";

    try {
      await api.streamChat({ message, history }, (token) => {
        completeReply += token;
        setMessages((current) => {
          const copy = [...current];
          const last = copy[copy.length - 1];
          if (last?.role === "assistant") copy[copy.length - 1] = { ...last, content: completeReply };
          return copy;
        });
      }, controller.signal, setUsedMemories);

      if (autoSpeak && completeReply.trim()) voice.speak(completeReply);
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        const messageText = error instanceof Error ? error.message : "NEO could not complete the request.";
        setMessages((current) => {
          const copy = [...current];
          const last = copy[copy.length - 1];
          if (last?.role === "assistant" && !last.content) copy[copy.length - 1] = { ...last, content: messageText };
          else copy.push({ role: "assistant", content: messageText });
          return copy;
        });
      }
    } finally {
      setSending(false);
      abortRef.current = null;
    }
  }

  submitTextRef.current = submitText;

  if (!user) return <AuthScreen onAuth={setUser} />;

  function sendMessage(event: FormEvent) {
    event.preventDefault();
    void submitText(input);
  }

  function stopCurrentAction() {
    abortRef.current?.abort();
    voice.stopSpeaking();
    voice.stopListening();
    setSending(false);
  }

  function toggleMicrophone() {
    if (voice.listening) voice.stopListening();
    else {
      voice.stopSpeaking();
      voice.startListening();
    }
  }

  function logout() {
    stopCurrentAction();
    localStorage.removeItem("neo_token");
    localStorage.removeItem("neo_user");
    setUser(null);
  }

  return (
    <main className="app-shell">
      <div className="grid-overlay" />
      <aside className="sidebar glass">
        <div className="brand">
          <div className="brand-core logo-core"><img src={neoLogo} alt="NEO logo" /></div>
          <div><strong>NEO</strong><span>Personal Intelligence System</span></div>
        </div>

        <nav>
          <button className="nav-active"><Sparkles size={18} /> Conversation</button>
          <button><Activity size={18} /> Activity</button>
          <button><Code2 size={18} /> Projects</button>
          <button><Files size={18} /> Files</button>
          <button><Settings size={18} /> Settings</button>
        </nav>

        <div className="voice-settings">
          <label><Languages size={15} /> Voice language</label>
          <select value={language} onChange={(event) => setLanguage(event.target.value as VoiceLanguage)}>
            <option value="en-IN">English / Hinglish</option>
            <option value="hi-IN">Hindi</option>
          </select>
          <label className="toggle-row"><input type="checkbox" checked={continuous} onChange={(event) => setContinuous(event.target.checked)} /> Continuous conversation</label>
          <label className="toggle-row"><input type="checkbox" checked={autoSpeak} onChange={(event) => setAutoSpeak(event.target.checked)} /> Speak NEO responses</label>
          <label className="toggle-row wake-toggle"><input type="checkbox" checked={wakeEnabled} onChange={(event) => setWakeEnabled(event.target.checked)} /> Enable “Hey NEO” listener</label>
          <div className={`wake-state ${wake.status}`}>Wake core: {wake.status}</div>
        </div>

        <div className="status-card">
          <span><i className={health?.database === "connected" ? "dot online" : "dot"} /> Database: {health?.database ?? "checking"}</span>
          <span><i className="dot online" /> AI mode: {health?.aiMode ?? "checking"}</span>
          <span><i className={voice.supported ? "dot online" : "dot"} /> Browser voice: {voice.supported ? "ready" : "unsupported"}</span>
          <span><i className={wakeEnabled && wake.status === "armed" ? "dot online" : "dot"} /> Wake word: {wakeEnabled ? wake.status : "off"}</span>
        </div>

        <button className="logout" onClick={logout}><LogOut size={17} /> Sign out</button>
      </aside>

      <section className="workspace">
        <header className="topbar glass">
          <div><p>NEO COMMAND CENTER</p><h1>Good to see you, {user.name}</h1></div>
          <div className="top-actions"><span className="system-pill"><i className="dot online" /> NEO ONLINE</span><div className="secure"><ShieldCheck size={17} /> Privacy protected</div></div>
        </header>

        <section className="hero voice-hero neo-stage">
          <motion.button
            type="button"
            className={`neo-core ${voice.listening ? "listening" : ""} ${voice.speaking ? "speaking" : ""}`}
            style={{ transform: `scale(${1 + voice.level * 0.12})` }}
            animate={{ rotate: [0, 3, 0] }}
            transition={{ repeat: Infinity, duration: 4 }}
            onClick={toggleMicrophone}
            aria-label={voice.listening ? "Stop microphone" : "Start microphone"}
          >
            <div className="ring ring-one" />
            <div className="ring ring-two" />
            {voice.listening ? <Mic size={54} /> : <img className="hero-logo" src={neoLogo} alt="NEO" />}
          </motion.button>
          <div>
            <span className="eyebrow"><i className="dot online" /> VOICE CORE: {voice.listening ? "LISTENING" : voice.speaking ? "SPEAKING" : "READY"}</span>
            <h2>{voice.listening ? "I’m listening…" : "How can I help you today?"}</h2>
            <p>Speak naturally in English, Hindi or Hinglish. Say “Hey NEO”, then give a command such as opening VS Code, creating a project, searching the web or managing approved files.</p>
            {voice.interimTranscript && <div className="live-caption">“{voice.interimTranscript}”</div>}
            {voice.confidence !== null && <small className="confidence">Last recognition confidence: {Math.round(voice.confidence * 100)}%</small>}
            {wakeNotice && <div className="wake-notice">{wakeNotice}</div>}
            {wakeEnabled && wake.status === "armed" && <div className="wake-hint">Say “Hey NEO”, “NEO wake up”, or “Hello NEO”</div>}
            {wake.error && <div className="voice-error">{wake.error}</div>}
            {voice.error && <div className="voice-error">{voice.error}</div>}
            <div className="quick-commands">
              {["Open VS Code", "Create my portfolio", "Open YouTube", "Analyse my screen"].map((command) => (
                <button key={command} onClick={() => void submitText(command)}>{command}</button>
              ))}
            </div>
          </div>
          <aside className="agent-rail">
            <div className="rail-title"><span>ACTIVE AGENTS</span><small>5 systems</small></div>
            {["Desktop Agent", "Coding Agent", "Browser Agent", "File Agent", "Memory Agent"].map((agent, index) => (
              <div className="agent-row" key={agent}><i className={index < 2 ? "dot online" : "dot"} /><div><strong>{agent}</strong><small>{index < 2 ? "Active" : "Ready"}</small></div></div>
            ))}
          </aside>
        </section>

        <DesktopPanel />
        <MemoryPanel usedMemories={usedMemories} />
        <ToolPanel />
        <CodeActionPanel />
        <VisionPanel />
        <ProjectIntelligencePanel />
        <FinalCommandCenter />

        <section className="chat glass">
          <div className="messages">
            <AnimatePresence initial={false}>
              {messages.map((message, index) => (
                <motion.div key={`${message.role}-${index}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={`message ${message.role}`}>
                  <span>{message.role === "assistant" ? "NEO" : user.name}</span>
                  <p>{message.content || <em className="thinking">Generating response…</em>}</p>
                  {message.role === "assistant" && message.content && (
                    <button className="speak-inline" onClick={() => voice.speak(message.content)} title="Read response aloud"><Volume2 size={14} /> Speak</button>
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          <div className="waveform" aria-hidden="true">
            {Array.from({ length: 24 }).map((_, index) => (
              <i key={index} style={{ height: `${6 + Math.max(voice.level, voice.speaking ? .35 : 0) * (((index * 13) % 28) + 8)}px` }} />
            ))}
          </div>

          <form onSubmit={sendMessage} className="composer">
            <button type="button" className={`icon-button ${voice.listening ? "active-mic" : ""}`} onClick={toggleMicrophone} title={voice.listening ? "Stop listening" : "Start listening"}>
              {voice.listening ? <MicOff size={20} /> : <Mic size={20} />}
            </button>
            <input value={input} onChange={(event) => setInput(event.target.value)} placeholder={voice.listening ? "Listening for your voice…" : "Ask NEO anything..."} maxLength={8000} />
            {(sending || voice.speaking) && <button type="button" className="stop-button" onClick={stopCurrentAction} title="Stop"><Square size={18} /></button>}
            <button className="send-button" disabled={sending || !input.trim()}><Send size={20} /></button>
          </form>
        </section>
      </section>
    </main>
  );
}

function AuthScreen({ onAuth }: { onAuth: (user: User) => void }) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const title = useMemo(() => mode === "login" ? "Access NEO" : "Create your NEO identity", [mode]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = mode === "login"
        ? await api.login({ email: form.email, password: form.password })
        : await api.register(form);

      localStorage.setItem("neo_token", response.token);
      localStorage.setItem("neo_user", JSON.stringify(response.user));
      onAuth(response.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="grid-overlay" />
      <motion.section className="auth-card glass" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <div className="brand auth-brand">
          <div className="brand-core logo-core"><img src={neoLogo} alt="NEO logo" /></div>
          <div><strong>NEO</strong><span>Personal Intelligence System</span></div>
        </div>

        <h1>{title}</h1>
        <p>Secure personal AI workspace with a real backend and database-ready authentication.</p>

        <form onSubmit={submit}>
          {mode === "register" && (
            <input placeholder="Your name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          )}
          <input type="email" placeholder="Email address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          <input type="password" placeholder="Password (minimum 8 characters)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} minLength={8} required />
          {error && <div className="error-box">{error}</div>}
          <button className="primary" disabled={loading}>{loading ? "Connecting…" : title}</button>
        </form>

        <button className="mode-switch" onClick={() => setMode(mode === "login" ? "register" : "login")}>
          {mode === "login" ? "Need an account? Register" : "Already registered? Sign in"}
        </button>
      </motion.section>
    </main>
  );
}
