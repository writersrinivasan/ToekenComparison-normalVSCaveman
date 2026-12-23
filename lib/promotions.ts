// Promotion effectiveness: separates real incremental sales from
// pull-forward (customers buying early) and dead-weight discounting.
import type { Product, Promotion } from "./data";
import { mean, round, sum } from "./inventory";

export type PromoVerdict = "INCREMENTAL" | "PULL_FORWARD" | "NO_LIFT" | "UNPROFITABLE";

export type PromoResult = {
  id: string;
  sku: string;
  name: string;
  category: string;
  discountPct: number;
  days: number;
  baselineDaily: number;
  promoDaily: number;
  liftPct: number;
  grossLiftUnits: number;
  postDipUnits: number; // units lost in the 10 days after the promo
  incrementalUnits: number; // gross lift minus pull-forward dip
  discountCost: number; // discount given away on all promo units
  incrementalProfit: number;
  roi: number; // incremental profit per $ of discount
  verdict: PromoVerdict;
};

const BASELINE_WINDOW = 28;
const POST_WINDOW = 10;

export function analyzePromotion(promo: Promotion, p: Product, daily: number[]): PromoResult {
  const pre = daily.slice(Math.max(0, promo.startDay - BASELINE_WINDOW), promo.startDay);
  const during = daily.slice(promo.startDay, promo.endDay + 1);
  const post = daily.slice(promo.endDay + 1, promo.endDay + 1 + POST_WINDOW);
  const baseline = mean(pre);
  const days = during.length;

  const promoUnits = sum(during);
  const grossLiftUnits = promoUnits - baseline * days;
  const postDipUnits = Math.max(0, baseline * post.length - sum(post));
  const incrementalUnits = grossLiftUnits - postDipUnits;

  const promoPrice = p.price * (1 - promo.discountPct / 100);
  const discountCost = promoUnits * p.price * (promo.discountPct / 100);
  // Profit vs. a no-promo world: all promo units at promo margin, minus baseline + dip units at full margin.
  const promoProfit = promoUnits * (promoPrice - p.unitCost);
  const counterfactualProfit = (baseline * days) * (p.price - p.unitCost) + postDipUnits * (p.price - p.unitCost);
  const incrementalProfit = promoProfit - counterfactualProfit;

  const liftPct = baseline > 0 ? (grossLiftUnits / (baseline * days)) * 100 : 0;
  const verdict: PromoVerdict =
    liftPct < 15 ? "NO_LIFT"
    : postDipUnits > grossLiftUnits * 0.5 ? "PULL_FORWARD"
    : incrementalProfit <= 0 ? "UNPROFITABLE"
    : "INCREMENTAL";

  return {
    id: promo.id,
    sku: p.sku,
    name: promo.name,
    category: p.category,
    discountPct: promo.discountPct,
    days,
    baselineDaily: round(baseline),
    promoDaily: round(promoUnits / Math.max(days, 1)),
    liftPct: round(liftPct),
    grossLiftUnits: Math.round(grossLiftUnits),
    postDipUnits: Math.round(postDipUnits),
    incrementalUnits: Math.round(incrementalUnits),
    discountCost: Math.round(discountCost),
    incrementalProfit: Math.round(incrementalProfit),
    roi: discountCost > 0 ? round(incrementalProfit / discountCost, 2) : 0,
    verdict,
  };
}
