"use client";
import { useEffect, useRef, useState } from "react";
import { addRun, ask, fmt, getRuns, pct, type RunResult } from "./store";

type Mode = "normal" | "caveman" | "compare";
type Msg = { q: string; normal?: RunResult; caveman?: RunResult; error?: string };

const SUGGESTIONS = [
  "Which products are at risk of stocking out and how much should I reorder?",
  "Which promotions generated real incremental sales?",
  "What should I do with slow-moving inventory?",
  "Give me the top 5 inventory actions for this week.",
];

function Badge({ r, label }: { r: RunResult; label: string }) {
  return (
    <div className="badge">
      <b>{label}</b> in {fmt(r.usage.input)} · out {fmt(r.usage.output)} · <b>total {fmt(r.usage.total)}</b> · {r.usage.llmCalls} LLM / {r.usage.toolCalls} tool calls · {(r.ms / 1000).toFixed(1)}s
    </div>
  );
}

export default function Assistant() {
  const [mode, setMode] = useState<Mode>("compare");
  const [isolate, setIsolate] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [totals, setTotals] = useState({ n: 0, c: 0 });
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const load = () => {
      const r = getRuns().filter((x) => x.normal && x.caveman);
      setTotals({ n: r.reduce((a, x) => a + x.normal!.total, 0), c: r.reduce((a, x) => a + x.caveman!.total, 0) });
    };
    load();
    window.addEventListener("iopt-runs", load);
    return () => window.removeEventListener("iopt-runs", load);
  }, []);
  // Braces matter: newer Chrome returns a Promise from scrollIntoView, and React
  // would treat a returned value as a cleanup function and crash.
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs]);

  async function send(q: string) {
    if (!q.trim() || busy) return;
    setInput("");
    setBusy(true);
    const history = msgs.filter((m) => !m.error).flatMap((m) => [
      { role: "user" as const, content: m.q },
      { role: "assistant" as const, content: (m.normal ?? m.caveman)!.answer },
    ]);
    setMsgs((m) => [...m, { q }]);
    try {
      const r = await ask({ question: q, history, mode, isolateVoice: isolate });
      addRun({ ts: Date.now(), question: q, source: "chat", isolateVoice: isolate, normal: r.normal?.usage, caveman: r.caveman?.usage });
      setMsgs((m) => [...m.slice(0, -1), { q, ...r }]);
    } catch (e) {
      setMsgs((m) => [...m.slice(0, -1), { q, error: (e as Error).message }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card assistant">
      <div className="row between">
        <h2>AI Assistant <span className="muted small">LangGraph + Groq</span></h2>
        <div className="seg">
          {(["normal", "caveman", "compare"] as Mode[]).map((m) => (
            <button key={m} className={mode === m ? "on" : ""} onClick={() => setMode(m)}>{m}</button>
          ))}
        </div>
      </div>
      {mode === "compare" && (
        <label className="small muted">
          <input type="checkbox" checked={isolate} onChange={(e) => setIsolate(e.target.checked)} /> Isolate voice effect (Normal also gets lean context)
        </label>
      )}
      {totals.n > 0 && (
        <div className="totals">
          Session (compare runs): Normal <b>{fmt(totals.n)}</b> tokens · Caveman <b>{fmt(totals.c)}</b> tokens · saved <b className="good">{pct(totals.n, totals.c)}%</b>
        </div>
      )}

      <div className="chat">
        {!msgs.length && (
          <div className="suggest">
            {SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i}>
            <div className="q">{m.q}</div>
            {m.error && <div className="err">{m.error}</div>}
            {!m.error && !m.normal && !m.caveman && <div className="muted small">Thinking…</div>}
            <div className={m.normal && m.caveman ? "pair" : ""}>
              {m.normal && (
                <div className="a normal">
                  <Badge r={m.normal} label="Normal" />
                  <div className="text">{m.normal.answer}</div>
                </div>
              )}
              {m.caveman && (
                <div className="a cave">
                  <Badge r={m.caveman} label="Caveman" />
                  <div className="text">{m.caveman.answer}</div>
                </div>
              )}
            </div>
            {m.normal && m.caveman && (
              <div className="saving">
                Caveman used <b>{fmt(m.normal.usage.total - m.caveman.usage.total)}</b> fewer tokens ({pct(m.normal.usage.total, m.caveman.usage.total)}% less) · output {pct(m.normal.usage.output, m.caveman.usage.output)}% less
              </div>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>

      <form className="row" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <input className="grow" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about inventory, stockouts, promotions…" />
        <button disabled={busy}>{busy ? "…" : "Send"}</button>
      </form>
    </section>
  );
}
