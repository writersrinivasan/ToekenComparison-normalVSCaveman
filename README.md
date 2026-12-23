# Intelligent Inventory & Promotion Optimizer

Next.js app with a LangGraph + Groq AI assistant (bring your own key). It shows token consumption for a **Normal** assistant against one that uses the **Caveman** rules ([JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman), `skills/caveman/SKILL.md`).

## Run
```bash
npm install
npm run dev        # http://localhost:3000
```
Paste your Groq API key in the header bar and click **Save key**. The key is kept in the browser's localStorage. It is sent with each request in the `x-groq-key` header and is never stored on the server.

## Pages
- **/**: the dashboard (KPIs, recommendations, stockout risk, slow movers, promotion effectiveness) plus the AI assistant. The assistant has three modes: Normal, Caveman and Compare (side by side, with token counts).
- **/insights**: the token infographic. **Run 5-turn benchmark** plays the same 5-turn conversation in both scenarios. The page then shows total tokens, input vs output, per-question savings, growth over the conversation, and cost at scale. **Export PDF** prints the page.

## API
`GET /api/inventory`, `/api/stockouts`, `/api/promotions`, `/api/recommendations`; `POST /api/chat`.

## Structure (one place for each concern)
```
lib/data.ts          seeded synthetic dataset (32 SKUs, 120 days, 11 promos)
lib/inventory.ts     reusable formulas: safety stock, ROP, reorder qty, cover, risk, movement
lib/promotions.ts    lift, pull-forward dip, incremental units/profit, verdict
lib/snapshot.ts      computed ONCE and memoised; used by the dashboard, API and agent
lib/agent/prompts.ts Normal prompt vs Caveman prompt (rules from the caveman repo)
lib/agent/tools.ts   6 tools; lean = CSV top-N, otherwise full JSON
lib/agent/graph.ts   LangGraph StateGraph (agent <-> ToolNode) + token accounting
```

## The two scenarios
| | Normal | Caveman |
|---|---|---|
| Voice | friendly, thorough, recap + closer | caveman rules: answer first, no fluff, facts exact |
| History | full conversation | last 4 turns |
| Tool payload | pretty JSON, every row and field | CSV-style, top-N, decision fields only |

Tick **Isolate voice effect** in Compare mode to give Normal the lean context too. Then only the output voice differs between the two runs.

Token counts are the `usage_metadata` that Groq returns, summed across every LLM call in the graph run.

## Build-time benchmark (Claude Code, Normal vs Caveman)
`build-benchmark/` holds an A/B test of the coding agent itself. Two fresh headless Claude Code sessions (Opus 5.5) build the same inventory module from `brief.txt`. The Caveman run adds the repo's `SKILL.md` to its system prompt. Results appear on `/insights` under "Build time".

| | Normal | Caveman | Change |
|---|---|---|---|
| Total tokens | 233,694 | 180,227 | −23% |
| Output tokens | 13,711 | 11,158 | −19% |
| Cache read (re-sent context) | 191,380 | 120,489 | −37% |
| Turns | 7 | 6 | −1 |
| Reported cost | $0.541 | $0.636 | +18%* |

\*The Normal run went second and probably reused the prompt cache built by the Caveman run, which makes its cost look lower. These figures come from one run per side. Rerun with `bash build-benchmark/run.sh` (needs the `claude` CLI).

## Credits
`build-benchmark/caveman-SKILL.md` and the Caveman prompt rules come from [JuliusBrussee/caveman](https://github.com/JuliusBrussee/caveman), Apache-2.0 (see `build-benchmark/CAVEMAN-LICENSE`).
