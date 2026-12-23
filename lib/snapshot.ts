// Single source of truth. The dataset is built and analysed ONCE per server process
// and memoised; dashboard, REST API and agent tools all read this snapshot.
// (Token-optimization challenge: "avoid redundant data processing".)
import { buildDataset } from "./data";
import { analyzeProduct, type InventoryMetrics } from "./inventory";
import { analyzePromotion, type PromoResult } from "./promotions";

export type Recommendation = {
  sku: string;
  name: string;
  action: "EXPEDITE_REORDER" | "REORDER" | "MARKDOWN" | "LIQUIDATE" | "PAUSE_REORDER" | "HOLD";
  priority: 1 | 2 | 3;
  qty?: number;
  reason: string;
};

export type Snapshot = {
  generatedAt: string;
  inventory: InventoryMetrics[];
  promotions: PromoResult[];
  recommendations: Recommendation[];
  kpis: {
    skus: number;
    inventoryValue: number;
    excessValue: number;
    revenueAtRisk: number;
    highRisk: number;
    mediumRisk: number;
    slowOrDead: number;
    promosIncremental: number;
    promosTotal: number;
    promoIncrementalProfit: number;
  };
};

function recommend(m: InventoryMetrics, promosForSku: PromoResult[]): Recommendation {
  const base = { sku: m.sku, name: m.name };
  if (m.stockoutRisk === "HIGH")
    return { ...base, action: "EXPEDITE_REORDER", priority: 1, qty: m.reorderQty,
      reason: `${m.daysOfCover}d cover < ${m.leadTimeDays}d lead time; $${m.revenueAtRisk} revenue at risk` };
  if (m.stockoutRisk === "MEDIUM")
    return { ...base, action: "REORDER", priority: 2, qty: m.reorderQty,
      reason: `stock position below reorder point ${m.reorderPoint}` };
  if (m.movement === "DEAD")
    return { ...base, action: "LIQUIDATE", priority: 1,
      reason: `no sales in 14d; $${m.excessValue} tied up` };
  if (m.movement === "SLOW") {
    const worked = promosForSku.some((p) => p.verdict === "INCREMENTAL");
    return { ...base, action: "MARKDOWN", priority: m.excessValue > 1000 ? 1 : 2,
      reason: `${m.daysOfCover}d cover, sell-through ${m.sellThrough30}%${worked ? "; past promo drove real lift" : ""}` };
  }
  if (m.excessUnits > 0)
    return { ...base, action: "PAUSE_REORDER", priority: 3, reason: `${m.excessUnits} units above 60d cover` };
  return { ...base, action: "HOLD", priority: 3, reason: "stock healthy" };
}

let cache: Snapshot | null = null;

export function getSnapshot(): Snapshot {
  if (cache) return cache;
  const ds = buildDataset();
  const bySku = new Map(ds.products.map((p) => [p.sku, p]));

  const inventory = ds.products.map((p) => analyzeProduct(p, ds.sales[p.sku]));
  const promotions = ds.promotions.map((pr) => analyzePromotion(pr, bySku.get(pr.sku)!, ds.sales[pr.sku]));
  const recommendations = inventory
    .map((m) => recommend(m, promotions.filter((p) => p.sku === m.sku)))
    .filter((r) => r.action !== "HOLD")
    .sort((a, b) => a.priority - b.priority);

  const s = (f: (m: InventoryMetrics) => number) => inventory.reduce((a, m) => a + f(m), 0);
  cache = {
    generatedAt: new Date().toISOString(),
    inventory,
    promotions,
    recommendations,
    kpis: {
      skus: inventory.length,
      inventoryValue: s((m) => m.inventoryValue),
      excessValue: s((m) => m.excessValue),
      revenueAtRisk: s((m) => m.revenueAtRisk),
      highRisk: inventory.filter((m) => m.stockoutRisk === "HIGH").length,
      mediumRisk: inventory.filter((m) => m.stockoutRisk === "MEDIUM").length,
      slowOrDead: inventory.filter((m) => m.movement === "SLOW" || m.movement === "DEAD").length,
      promosIncremental: promotions.filter((p) => p.verdict === "INCREMENTAL").length,
      promosTotal: promotions.length,
      promoIncrementalProfit: promotions.reduce((a, p) => a + p.incrementalProfit, 0),
    },
  };
  return cache;
}

// Convenience selectors shared by API routes and agent tools.
export const stockoutRisks = () => getSnapshot().inventory.filter((m) => m.stockoutRisk !== "LOW")
  .sort((a, b) => a.daysOfCover - b.daysOfCover);
export const slowMovers = () => getSnapshot().inventory.filter((m) => m.movement === "SLOW" || m.movement === "DEAD")
  .sort((a, b) => b.excessValue - a.excessValue);
