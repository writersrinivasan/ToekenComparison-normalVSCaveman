// Deterministic synthetic dataset: products, 120 days of daily sales, promotions.
// Generated once per server process (see snapshot.ts) — no JSON files to load or re-parse.

export type Product = {
  sku: string;
  name: string;
  category: string;
  price: number;
  unitCost: number;
  onHand: number;
  onOrder: number;
  leadTimeDays: number;
  casePack: number;
};

export type Promotion = {
  id: string;
  sku: string;
  name: string;
  discountPct: number;
  startDay: number; // index into the daily sales array
  endDay: number; // inclusive
};

export type Dataset = {
  days: number;
  products: Product[];
  sales: Record<string, number[]>; // sku -> units per day
  promotions: Promotion[];
};

// Small seeded PRNG so every run sees the same numbers.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const CATALOG: [string, string, number][] = [
  ["Electronics", "Wireless Earbuds", 59],
  ["Electronics", "Phone Charger 30W", 19],
  ["Electronics", "Smart Watch Band", 15],
  ["Electronics", "Bluetooth Speaker", 45],
  ["Electronics", "USB-C Hub", 35],
  ["Electronics", "Laptop Stand", 29],
  ["Home", "Ceramic Mug Set", 24],
  ["Home", "Scented Candle", 14],
  ["Home", "Throw Blanket", 39],
  ["Home", "Bamboo Cutting Board", 22],
  ["Home", "LED Desk Lamp", 32],
  ["Home", "Storage Basket", 18],
  ["Apparel", "Cotton T-Shirt", 16],
  ["Apparel", "Running Socks 3-Pack", 12],
  ["Apparel", "Denim Jacket", 69],
  ["Apparel", "Winter Beanie", 14],
  ["Apparel", "Yoga Leggings", 34],
  ["Apparel", "Rain Poncho", 11],
  ["Beauty", "Vitamin C Serum", 26],
  ["Beauty", "Sunscreen SPF50", 18],
  ["Beauty", "Lip Balm 4-Pack", 9],
  ["Beauty", "Hair Dryer", 49],
  ["Beauty", "Face Mask Sheet 10x", 15],
  ["Sports", "Yoga Mat", 28],
  ["Sports", "Resistance Bands", 17],
  ["Sports", "Water Bottle 1L", 21],
  ["Sports", "Dumbbell 5kg", 33],
  ["Sports", "Jump Rope", 10],
  ["Grocery", "Organic Green Tea", 8],
  ["Grocery", "Protein Bar Box", 25],
  ["Grocery", "Cold Brew Coffee", 13],
  ["Grocery", "Trail Mix 1kg", 16],
];

export function buildDataset(): Dataset {
  const rand = mulberry32(42);
  const days = 120;
  const products: Product[] = [];
  const sales: Record<string, number[]> = {};
  const promotions: Promotion[] = [];

  CATALOG.forEach(([category, name, price], i) => {
    const sku = `SKU-${String(i + 1).padStart(3, "0")}`;
    // Demand profiles: fast, steady, slow, and dying products.
    const profile = rand();
    const base =
      profile < 0.2 ? 0.3 + rand() * 0.8 // slow movers
      : profile < 0.75 ? 4 + rand() * 10 // steady
      : 15 + rand() * 25; // fast movers
    const trend = profile < 0.12 ? -0.006 : (rand() - 0.45) * 0.004; // some decaying
    const daily: number[] = [];
    for (let d = 0; d < days; d++) {
      const weekly = 1 + 0.15 * Math.sin((2 * Math.PI * d) / 7);
      const mean = Math.max(0, base * weekly * (1 + trend * d));
      daily.push(Math.max(0, Math.round(mean + (rand() - 0.5) * mean * 0.6)));
    }
    sales[sku] = daily;

    const avg = daily.slice(-28).reduce((a, b) => a + b, 0) / 28;
    const leadTimeDays = 5 + Math.floor(rand() * 16);
    // Stock positions: some starved, some bloated.
    const coverDays = profile < 0.2 ? 120 + rand() * 200 : rand() < 0.3 ? rand() * 8 : 15 + rand() * 60;
    products.push({
      sku,
      name,
      category,
      price,
      unitCost: +(price * (0.45 + rand() * 0.2)).toFixed(2),
      onHand: Math.round(Math.max(avg, 0.5) * coverDays),
      onOrder: rand() < 0.25 ? Math.round(avg * 10) : 0,
      leadTimeDays,
      casePack: [6, 12, 24][Math.floor(rand() * 3)],
    });
  });

  // Promotions with different true behaviours so the analysis has something to find:
  // real lift, pull-forward (post-promo dip), and dead-weight discounting (no lift).
  const kinds = ["lift", "pullforward", "deadweight"] as const;
  let pid = 1;
  products.forEach((p, i) => {
    if (i % 3 !== 0) return;
    const kind = kinds[pid % 3];
    const discountPct = [10, 15, 20, 25, 30][Math.floor(rand() * 5)];
    const startDay = 40 + Math.floor(rand() * 50);
    const len = 7;
    const endDay = startDay + len - 1;
    const s = sales[p.sku];
    const liftFactor = kind === "lift" ? 2.4 + discountPct / 12 : kind === "pullforward" ? 1.9 : 1.05;
    for (let d = startDay; d <= endDay; d++) s[d] = Math.round(s[d] * liftFactor + (kind === "lift" ? 1 : 0));
    if (kind === "pullforward") {
      for (let d = endDay + 1; d <= Math.min(endDay + 10, days - 1); d++) s[d] = Math.round(s[d] * 0.35);
    }
    promotions.push({
      id: `PRM-${String(pid).padStart(2, "0")}`,
      sku: p.sku,
      name: `${discountPct}% off ${p.name}`,
      discountPct,
      startDay,
      endDay,
    });
    pid++;
  });

  return { days, products, sales, promotions };
}
