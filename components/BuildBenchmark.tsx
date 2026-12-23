"use client";
// Build-time tokens: two headless Claude Code runs of the same brief (build-benchmark/run.sh).
import { useEffect, useState } from "react";
import { fmt, pct } from "./store";

type R = {
  fresh: number; cacheWrite: number; cacheRead: number; input: number; output: number; total: number;
  costUsd: number; turns: number; ms: number; replyWords: number; reply: string;
};

export default function BuildBenchmark() {
  const [d, setD] = useState<{ normal: R | null; caveman: R | null } | null>(null);
  const [show, setShow] = useState(false);
  useEffect(() => {
    fetch("/api/build-benchmark").then((r) => r.json()).then(setD).catch(() => setD(null));
  }, []);
  if (!d?.normal || !d?.caveman) return null;
  const { normal: n, caveman: c } = d;
  const rows: [string, number, number][] = [
    ["Output tokens (code + replies)", n.output, c.output],
    ["Cache write (new context)", n.cacheWrite, c.cacheWrite],
    ["Cache read (re-sent context)", n.cacheRead, c.cacheRead],
    ["Total tokens", n.total, c.total],
  ];
  const max = Math.max(...rows.map((r) => Math.max(r[1], r[2])), 1);

  return (
    <section className="card">
      <h2>Build time: Claude Code building the same module, Normal vs Caveman</h2>
      <p className="small muted">
        Two fresh headless Claude Code sessions (Opus 5.5) got the same brief: an inventory module, a stockout module and a test, then an explanation.
        The only difference: the Caveman run had the repo&apos;s <code>skills/caveman/SKILL.md</code> added to its system prompt. These are the token counts the runs reported, from one run each.
      </p>
      <div className="stats" style={{ margin: "12px 0" }}>
        <div className="stat"><span className="muted small">Total tokens</span><b>{fmt(n.total)} → <span className="good">{fmt(c.total)}</span></b><span className="small">{pct(n.total, c.total)}% less</span></div>
        <div className="stat"><span className="muted small">Output tokens</span><b>{fmt(n.output)} → <span className="good">{fmt(c.output)}</span></b><span className="small">{pct(n.output, c.output)}% less</span></div>
        <div className="stat"><span className="muted small">Final explanation</span><b>{fmt(n.replyWords)} → <span className="good">{fmt(c.replyWords)}</span> words</b><span className="small">{pct(n.replyWords, c.replyWords)}% shorter</span></div>
        <div className="stat"><span className="muted small">Cost (reported)</span><b>${n.costUsd.toFixed(3)} → <span className="good">${c.costUsd.toFixed(3)}</span></b><span className="small">{n.turns} vs {c.turns} turns · {(n.ms / 1000).toFixed(0)}s vs {(c.ms / 1000).toFixed(0)}s</span></div>
      </div>
      {rows.map(([label, a, b]) => (
        <div className="qrow" key={label}>
          <span>{label}</span>
          <div className="bars">
            <div className="b" style={{ width: `${(a / max) * 100}%`, background: "var(--normal)" }} />
            <div className="b" style={{ width: `${(b / max) * 100}%`, background: "var(--cave)" }} />
          </div>
          <b className={b <= a ? "good" : "bad"}>{a ? `${b <= a ? "−" : "+"}${Math.abs(pct(a, b))}%` : ""}</b>
        </div>
      ))}
      <button className="no-print" style={{ background: "#555", marginTop: 8 }} onClick={() => setShow(!show)}>{show ? "Hide" : "Show"} final replies</button>
      {show && (
        <div className="pair" style={{ marginTop: 10 }}>
          <div className="a normal"><div className="badge"><b>Normal</b></div><div className="text">{n.reply}</div></div>
          <div className="a cave"><div className="badge"><b>Caveman</b></div><div className="text">{c.reply}</div></div>
        </div>
      )}
    </section>
  );
}
