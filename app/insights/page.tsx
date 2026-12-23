"use client";
import { useEffect, useMemo, useState } from "react";
import { addRun, ask, clearRuns, fmt, getRuns, pct, type TokenRun } from "@/components/store";
import BuildBenchmark from "@/components/BuildBenchmark";

// A fixed 5-turn conversation, played once per scenario with each scenario's own history,
// so the Normal run carries its verbose answers forward exactly like a real chat would.
const BENCH = [
  "Give me an overview of our inventory health.",
  "Which products are at risk of stocking out and how much should I reorder?",
  "Which promotions generated real incremental sales, and which ones just pulled sales forward?",
  "What should I do with slow-moving and dead inventory?",
  "Summarise the top 5 actions for this week.",
];

type Turn = { role: "user" | "assistant"; content: string };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function askRetry(p: Parameters<typeof ask>[0]) {
  for (let i = 0; ; i++) {
    try {
      return await ask(p);
    } catch (e) {
      if (i < 2 && /429|rate/i.test((e as Error).message)) { await sleep(20000); continue; }
      throw e;
    }
  }
}

export default function Insights() {
  const [runs, setRuns] = useState<TokenRun[]>([]);
  const [status, setStatus] = useState("");
  const [priceIn, setPriceIn] = useState(0.59); // USD per 1M input tokens (edit to your model's price)
  const [priceOut, setPriceOut] = useState(0.79);
  const [scale, setScale] = useState(10000);

  useEffect(() => {
    const load = () => setRuns(getRuns());
    load();
    window.addEventListener("iopt-runs", load);
    return () => window.removeEventListener("iopt-runs", load);
  }, []);

  // Prefer benchmark runs (same questions both sides); fall back to chat compare runs.
  const data = useMemo(() => {
    const paired = runs.filter((r) => r.normal && r.caveman);
    const bench = paired.filter((r) => r.source === "benchmark");
    return (bench.length ? bench.slice(-BENCH.length) : paired).slice(-12);
  }, [runs]);

  const agg = useMemo(() => {
    const s = (f: (r: TokenRun) => number) => data.reduce((a, r) => a + f(r), 0);
    const n = { input: s((r) => r.normal!.input), output: s((r) => r.normal!.output), total: s((r) => r.normal!.total), calls: s((r) => r.normal!.llmCalls) };
    const c = { input: s((r) => r.caveman!.input), output: s((r) => r.caveman!.output), total: s((r) => r.caveman!.total), calls: s((r) => r.caveman!.llmCalls) };
    const cost = (x: typeof n) => (x.input * priceIn + x.output * priceOut) / 1e6;
    return { n, c, costN: cost(n), costC: cost(c) };
  }, [data, priceIn, priceOut]);

  async function runBenchmark() {
    let hn: Turn[] = [], hc: Turn[] = [];
    try {
      for (let i = 0; i < BENCH.length; i++) {
        const q = BENCH[i];
        setStatus(`Turn ${i + 1}/${BENCH.length}: ${q}`);
        const [n, c] = await Promise.all([
          askRetry({ question: q, history: hn, mode: "normal", isolateVoice: false }),
          askRetry({ question: q, history: hc, mode: "caveman", isolateVoice: false }),
        ]);
        hn = [...hn, { role: "user", content: q }, { role: "assistant", content: n.normal!.answer }];
        hc = [...hc, { role: "user", content: q }, { role: "assistant", content: c.caveman!.answer }];
        addRun({ ts: Date.now(), question: q, source: "benchmark", isolateVoice: false, normal: n.normal!.usage, caveman: c.caveman!.usage });
      }
      setStatus("Done.");
    } catch (e) {
      setStatus("Error: " + (e as Error).message);
    }
  }

  const saved = pct(agg.n.total, agg.c.total);
  const maxQ = Math.max(1, ...data.map((r) => r.normal!.total));
  let cumN = 0, cumC = 0;
  const growth = data.map((r) => ({ n: (cumN += r.normal!.total), c: (cumC += r.caveman!.total) }));
  const maxG = Math.max(1, cumN);

  return (
    <div className="info">
      <div className="row between no-print">
        <h1>Token consumption: Normal vs Caveman</h1>
        <div className="row">
          <button onClick={runBenchmark} disabled={status.startsWith("Turn")}>Run 5-turn benchmark</button>
          <button onClick={() => window.print()} style={{ background: "#555" }}>Export PDF</button>
          <button onClick={clearRuns} style={{ background: "#999" }}>Reset</button>
        </div>
      </div>
      {status && <div className="muted no-print">{status}</div>}

      {!data.length ? (
        <div className="card">
          No measured runs yet. Save your Groq key above, then click <b>Run 5-turn benchmark</b>, or use <b>Compare</b> mode in the assistant on the Dashboard.
          Every number here is the token usage Groq reports for each run. Nothing is estimated.
        </div>
      ) : (
        <>
          <div className="hero">
            <div className="side n">
              <div>① NORMAL SCENARIO</div>
              <div className="big">{fmt(agg.n.total)}</div>
              <div>tokens consumed</div>
              <div className="small" style={{ marginTop: 8 }}>Verbose voice · full chat history · full JSON tool dumps</div>
            </div>
            <div className="mid">
              <div className="pct">−{saved}%</div>
              <div className="muted">{fmt(agg.n.total - agg.c.total)} tokens saved<br />over {data.length} questions</div>
            </div>
            <div className="side c">
              <div>② WITH CAVEMAN</div>
              <div className="big">{fmt(agg.c.total)}</div>
              <div>tokens consumed</div>
              <div className="small" style={{ marginTop: 8 }}>Caveman voice · last 4 turns · compact tool tables</div>
            </div>
          </div>

          <div className="stats">
            <div className="stat"><span className="muted small">Output tokens cut (voice)</span><b className="good">−{pct(agg.n.output, agg.c.output)}%</b><span className="small">{fmt(agg.n.output)} → {fmt(agg.c.output)}</span></div>
            <div className="stat"><span className="muted small">Input tokens cut (context)</span><b className="good">−{pct(agg.n.input, agg.c.input)}%</b><span className="small">{fmt(agg.n.input)} → {fmt(agg.c.input)}</span></div>
            <div className="stat"><span className="muted small">Avg tokens / question</span><b>{fmt(Math.round(agg.n.total / data.length))} → {fmt(Math.round(agg.c.total / data.length))}</b></div>
            <div className="stat"><span className="muted small">LLM calls</span><b>{agg.n.calls} → {agg.c.calls}</b></div>
          </div>

          <section className="card">
            <h2>Where the tokens go</h2>
            <div className="legend"><span><i style={{ background: "#7a8bb5" }} />Input (prompt, history, tool results)</span><span><i style={{ background: "#e8743b" }} />Output (answer)</span></div>
            {[["Normal", agg.n], ["Caveman", agg.c]].map(([label, x]) => {
              const v = x as typeof agg.n;
              return (
                <div key={label as string} style={{ margin: "10px 0" }}>
                  <div className="small"><b>{label as string}</b>: {fmt(v.total)}</div>
                  <div className="hbar" style={{ width: `${(v.total / agg.n.total) * 100}%` }}>
                    <div style={{ width: `${(v.input / v.total) * 100}%`, background: "#7a8bb5" }}>{fmt(v.input)}</div>
                    <div style={{ width: `${(v.output / v.total) * 100}%`, background: "#e8743b" }}>{fmt(v.output)}</div>
                  </div>
                </div>
              );
            })}
          </section>

          <div className="two">
            <section className="card">
              <h2>Per question</h2>
              <div className="legend" style={{ marginBottom: 8 }}><span><i style={{ background: "var(--normal)" }} />Normal</span><span><i style={{ background: "var(--cave)" }} />Caveman</span></div>
              {data.map((r, i) => (
                <div className="qrow" key={i}>
                  <span title={r.question}>{i + 1}. {r.question.length > 46 ? r.question.slice(0, 46) + "…" : r.question}</span>
                  <div className="bars">
                    <div className="b" style={{ width: `${(r.normal!.total / maxQ) * 100}%`, background: "var(--normal)" }} />
                    <div className="b" style={{ width: `${(r.caveman!.total / maxQ) * 100}%`, background: "var(--cave)" }} />
                  </div>
                  <b className="good">−{pct(r.normal!.total, r.caveman!.total)}%</b>
                </div>
              ))}
            </section>

            <section className="card">
              <h2>Cumulative tokens as the conversation grows</h2>
              <svg viewBox="0 0 400 200" width="100%">
                {[0, 1, 2, 3].map((g) => <line key={g} x1="30" x2="390" y1={20 + g * 50} y2={20 + g * 50} stroke="#e4e7ee" />)}
                {(["n", "c"] as const).map((k) => (
                  <polyline key={k} fill="none" strokeWidth="3" stroke={k === "n" ? "#e8743b" : "#19a979"}
                    points={growth.map((g, i) => `${30 + (i * 360) / Math.max(1, growth.length - 1)},${170 - (g[k] / maxG) * 150}`).join(" ")} />
                ))}
                {growth.map((g, i) => (
                  <text key={i} x={30 + (i * 360) / Math.max(1, growth.length - 1)} y="190" fontSize="10" textAnchor="middle" fill="#6b7385">Q{i + 1}</text>
                ))}
                <text x="390" y={165 - (cumN / maxG) * 150} fontSize="11" textAnchor="end" fill="#e8743b">{fmt(cumN)}</text>
                <text x="390" y={185 - (cumC / maxG) * 150} fontSize="11" textAnchor="end" fill="#19a979">{fmt(cumC)}</text>
              </svg>
              <p className="small muted">Normal re-sends every earlier verbose answer, so its input grows each turn. Caveman answers are short and history is capped at 4 turns.</p>
            </section>
          </div>

          <section className="card">
            <h2>Cost at scale</h2>
            <div className="row small no-print" style={{ marginBottom: 10 }}>
              $/1M input <input type="number" step="0.01" value={priceIn} onChange={(e) => setPriceIn(+e.target.value)} style={{ width: 80 }} />
              $/1M output <input type="number" step="0.01" value={priceOut} onChange={(e) => setPriceOut(+e.target.value)} style={{ width: 80 }} />
              conversations <input type="number" value={scale} onChange={(e) => setScale(+e.target.value)} style={{ width: 100 }} />
              <span className="muted">Set these to your Groq model&apos;s current prices.</span>
            </div>
            <div className="stats">
              <div className="stat"><span className="muted small">Normal, this run</span><b>${agg.costN.toFixed(4)}</b></div>
              <div className="stat"><span className="muted small">Caveman, this run</span><b className="good">${agg.costC.toFixed(4)}</b></div>
              <div className="stat"><span className="muted small">Normal × {fmt(scale)}</span><b>${(agg.costN * scale).toFixed(2)}</b></div>
              <div className="stat"><span className="muted small">Caveman × {fmt(scale)}</span><b className="good">${(agg.costC * scale).toFixed(2)}</b></div>
            </div>
          </section>
        </>
      )}

      <BuildBenchmark />

      <section className="card">
        <h2>What changed between the two scenarios</h2>
        <ul className="rules">
          <li><b>Caveman voice</b> (from <code>skills/caveman/SKILL.md</code>, JuliusBrussee/caveman): answer first, no greeting, recap or closer.</li>
          <li>Articles are dropped, but never not/no/only. SKUs and numbers stay exact.</li>
          <li>One idea per sentence, max 20 words. Lists rather than prose.</li>
          <li><b>Lean tool payloads</b>: CSV-style top-N tables with decision fields only, instead of pretty-printed JSON of every row.</li>
          <li><b>Trimmed history</b>: last 4 turns, instead of the whole conversation.</li>
          <li><b>Shared analytics</b>: one memoised snapshot reused by the dashboard, the API and the agent tools, so nothing is recomputed.</li>
        </ul>
      </section>
    </div>
  );
}
