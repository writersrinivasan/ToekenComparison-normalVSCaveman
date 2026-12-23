// Agent tools. All read the memoised snapshot (no recomputation per call).
// `lean` controls payload size: compact top-N rows with only decision fields,
// versus the full verbose dump a naive implementation would send.
import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { getSnapshot, slowMovers, stockoutRisks } from "../snapshot";

// Lean: column header + rows (CSV-like) — far fewer tokens than repeated JSON keys.
function table<T extends Record<string, unknown>>(rows: T[], cols: (keyof T)[]) {
  return [cols.join(","), ...rows.map((r) => cols.map((c) => String(r[c])).join(","))].join("\n");
}
const verbose = (x: unknown) => JSON.stringify(x, null, 2);

export function buildTools(lean: boolean) {
  const limitSchema = z.object({ limit: z.number().int().min(1).max(40).optional().describe("max rows") });

  return [
    tool(
      async () => {
        const s = getSnapshot();
        return lean ? table([s.kpis], Object.keys(s.kpis) as (keyof typeof s.kpis)[]) : verbose({ generatedAt: s.generatedAt, kpis: s.kpis });
      },
      { name: "get_kpis", description: "Overall inventory and promotion KPIs.", schema: z.object({}) },
    ),
    tool(
      async ({ limit }) => {
        const rows = stockoutRisks();
        return lean
          ? table(rows.slice(0, limit ?? 10), ["sku", "name", "daysOfCover", "leadTimeDays", "stockoutRisk", "reorderQty", "revenueAtRisk"])
          : verbose(rows);
      },
      { name: "get_stockout_risks", description: "Products at HIGH/MEDIUM stockout risk, most urgent first.", schema: limitSchema },
    ),
    tool(
      async ({ limit }) => {
        const rows = slowMovers();
        return lean
          ? table(rows.slice(0, limit ?? 10), ["sku", "name", "movement", "daysOfCover", "sellThrough30", "excessUnits", "excessValue"])
          : verbose(rows);
      },
      { name: "get_slow_movers", description: "Slow-moving and dead inventory, largest excess value first.", schema: limitSchema },
    ),
    tool(
      async ({ limit }) => {
        const rows = getSnapshot().recommendations;
        return lean ? table(rows.slice(0, limit ?? 12), ["priority", "sku", "name", "action", "qty", "reason"]) : verbose(rows);
      },
      { name: "get_recommendations", description: "Prioritised inventory actions: reorder, expedite, markdown, liquidate, pause.", schema: limitSchema },
    ),
    tool(
      async ({ verdict }) => {
        const rows = getSnapshot().promotions.filter((p) => !verdict || p.verdict === verdict)
          .sort((a, b) => b.incrementalProfit - a.incrementalProfit);
        return lean
          ? table(rows, ["id", "name", "discountPct", "liftPct", "incrementalUnits", "incrementalProfit", "roi", "verdict"])
          : verbose(rows);
      },
      {
        name: "get_promotion_effectiveness",
        description: "Promotion results: lift, pull-forward dip, incremental units and profit, verdict.",
        schema: z.object({ verdict: z.enum(["INCREMENTAL", "PULL_FORWARD", "NO_LIFT", "UNPROFITABLE"]).optional() }),
      },
    ),
    tool(
      async ({ query }) => {
        const q = query.toLowerCase();
        const s = getSnapshot();
        const inv = s.inventory.filter((m) => m.sku.toLowerCase() === q || m.name.toLowerCase().includes(q));
        if (!inv.length) return "not found";
        const skus = new Set(inv.map((m) => m.sku));
        const promos = s.promotions.filter((p) => skus.has(p.sku));
        return lean ? JSON.stringify({ inv, promos }) : verbose({ inventory: inv, promotions: promos, recommendations: s.recommendations.filter((r) => skus.has(r.sku)) });
      },
      { name: "get_product", description: "Full detail for one product by SKU or name.", schema: z.object({ query: z.string() }) },
    ),
  ];
}
