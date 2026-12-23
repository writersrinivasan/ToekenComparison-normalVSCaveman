// Reusable inventory math. Every module (dashboard, API, agent tools) calls these —
// no copy-pasted formulas anywhere else.
import type { Product } from "./data";

export const Z_SERVICE_95 = 1.65; // ~95% cycle service level
export const REVIEW_PERIOD_DAYS = 7;

export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export const mean = (a: number[]) => (a.length ? sum(a) / a.length : 0);
export const stdDev = (a: number[]) => {
  const m = mean(a);
  return Math.sqrt(mean(a.map((x) => (x - m) ** 2)));
};
export const round = (n: number, dp = 1) => Math.round(n * 10 ** dp) / 10 ** dp;

export const safetyStock = (sigmaDaily: number, leadTime: number, z = Z_SERVICE_95) =>
  z * sigmaDaily * Math.sqrt(leadTime);

export const reorderPoint = (avgDaily: number, leadTime: number, ss: number) => avgDaily * leadTime + ss;

export const daysOfCover = (stock: number, avgDaily: number) => (avgDaily > 0 ? stock / avgDaily : Infinity);

/** Order-up-to quantity, rounded up to case pack. */
export function reorderQty(avgDaily: number, leadTime: number, ss: number, position: number, casePack: number) {
  const target = avgDaily * (leadTime + REVIEW_PERIOD_DAYS) + ss;
  const need = Math.max(0, target - position);
  return need === 0 ? 0 : Math.ceil(need / casePack) * casePack;
}

export type StockoutRisk = "HIGH" | "MEDIUM" | "LOW";
export type Movement = "FAST" | "NORMAL" | "SLOW" | "DEAD";

export type InventoryMetrics = {
  sku: string;
  name: string;
  category: string;
  onHand: number;
  onOrder: number;
  avgDaily: number;
  sold30: number;
  daysOfCover: number;
  leadTimeDays: number;
  safetyStock: number;
  reorderPoint: number;
  reorderQty: number;
  stockoutRisk: StockoutRisk;
  movement: Movement;
  sellThrough30: number; // %
  excessUnits: number;
  inventoryValue: number;
  excessValue: number;
  revenueAtRisk: number; // lost revenue if stockout before replenishment
};

export function analyzeProduct(p: Product, daily: number[]): InventoryMetrics {
  const last28 = daily.slice(-28);
  const avgDaily = mean(last28);
  const sigma = stdDev(last28);
  const sold30 = sum(daily.slice(-30));
  const sold14 = sum(daily.slice(-14));
  const ss = safetyStock(sigma, p.leadTimeDays);
  const rop = reorderPoint(avgDaily, p.leadTimeDays, ss);
  const position = p.onHand + p.onOrder;
  const cover = daysOfCover(p.onHand, avgDaily);
  const qty = reorderQty(avgDaily, p.leadTimeDays, ss, position, p.casePack);

  const stockoutRisk: StockoutRisk =
    cover < p.leadTimeDays ? "HIGH" : position <= rop ? "MEDIUM" : "LOW";

  const sellThrough30 = sold30 + p.onHand > 0 ? (sold30 / (sold30 + p.onHand)) * 100 : 0;
  const movement: Movement =
    sold14 === 0 ? "DEAD" : cover > 90 || sellThrough30 < 15 ? "SLOW" : avgDaily >= 15 ? "FAST" : "NORMAL";

  const maxUseful = avgDaily * 60; // anything beyond 60 days of cover is excess
  const excessUnits = Math.max(0, Math.round(p.onHand - maxUseful));
  const shortDays = Math.max(0, p.leadTimeDays - cover);

  return {
    sku: p.sku,
    name: p.name,
    category: p.category,
    onHand: p.onHand,
    onOrder: p.onOrder,
    avgDaily: round(avgDaily),
    sold30,
    daysOfCover: Number.isFinite(cover) ? round(cover) : 9999,
    leadTimeDays: p.leadTimeDays,
    safetyStock: Math.ceil(ss),
    reorderPoint: Math.ceil(rop),
    reorderQty: qty,
    stockoutRisk,
    movement,
    sellThrough30: round(sellThrough30),
    excessUnits,
    inventoryValue: Math.round(p.onHand * p.unitCost),
    excessValue: Math.round(excessUnits * p.unitCost),
    revenueAtRisk: stockoutRisk === "HIGH" ? Math.round(shortDays * avgDaily * p.price) : 0,
  };
}
