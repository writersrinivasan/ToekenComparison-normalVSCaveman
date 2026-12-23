import Assistant from "@/components/Assistant";
import { getSnapshot, slowMovers, stockoutRisks } from "@/lib/snapshot";

const usd = (n: number) => "$" + n.toLocaleString("en-US");

export default function Dashboard() {
  const { kpis, promotions, recommendations } = getSnapshot();
  const risks = stockoutRisks();
  const slow = slowMovers();
  const maxLift = Math.max(...promotions.map((p) => Math.abs(p.liftPct)), 1);

  return (
    <div className="layout">
      <div className="dash">
        <div className="kpis">
          <div className="kpi"><span>Inventory value</span><b>{usd(kpis.inventoryValue)}</b></div>
          <div className="kpi warn"><span>Excess stock value</span><b>{usd(kpis.excessValue)}</b></div>
          <div className="kpi bad"><span>Revenue at risk</span><b>{usd(kpis.revenueAtRisk)}</b></div>
          <div className="kpi bad"><span>Stockout risk (high / med)</span><b>{kpis.highRisk} / {kpis.mediumRisk}</b></div>
          <div className="kpi warn"><span>Slow / dead SKUs</span><b>{kpis.slowOrDead}</b></div>
          <div className="kpi good"><span>Promos with real lift</span><b>{kpis.promosIncremental} / {kpis.promosTotal}</b></div>
        </div>

        <section className="card">
          <h2>Inventory recommendations</h2>
          <table>
            <thead><tr><th>P</th><th>SKU</th><th>Product</th><th>Action</th><th>Qty</th><th>Why</th></tr></thead>
            <tbody>
              {recommendations.slice(0, 14).map((r) => (
                <tr key={r.sku}>
                  <td><span className={`chip p${r.priority}`}>P{r.priority}</span></td>
                  <td>{r.sku}</td><td>{r.name}</td>
                  <td><span className={`chip ${r.action}`}>{r.action.replace("_", " ")}</span></td>
                  <td>{r.qty ?? "—"}</td><td className="small">{r.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <div className="two">
          <section className="card">
            <h2>Stockout risk</h2>
            <table>
              <thead><tr><th>Product</th><th>Cover</th><th>Lead</th><th>Risk</th><th>Reorder</th></tr></thead>
              <tbody>
                {risks.map((m) => (
                  <tr key={m.sku}>
                    <td>{m.name}</td><td>{m.daysOfCover}d</td><td>{m.leadTimeDays}d</td>
                    <td><span className={`chip ${m.stockoutRisk}`}>{m.stockoutRisk}</span></td><td>{m.reorderQty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="card">
            <h2>Slow-moving inventory</h2>
            <table>
              <thead><tr><th>Product</th><th>Status</th><th>Cover</th><th>Sell-thru</th><th>Excess $</th></tr></thead>
              <tbody>
                {slow.map((m) => (
                  <tr key={m.sku}>
                    <td>{m.name}</td><td><span className={`chip ${m.movement}`}>{m.movement}</span></td>
                    <td>{m.daysOfCover >= 9999 ? "∞" : `${m.daysOfCover}d`}</td><td>{m.sellThrough30}%</td><td>{usd(m.excessValue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>

        <section className="card">
          <h2>Promotion effectiveness <span className="muted small">gross lift minus post-promo dip = incremental</span></h2>
          <table>
            <thead><tr><th>Promotion</th><th>Lift</th><th></th><th>Incr. units</th><th>Incr. profit</th><th>ROI</th><th>Verdict</th></tr></thead>
            <tbody>
              {[...promotions].sort((a, b) => b.incrementalProfit - a.incrementalProfit).map((p) => (
                <tr key={p.id}>
                  <td>{p.name}</td><td>{p.liftPct}%</td>
                  <td className="barcell"><div className="bar" style={{ width: `${(Math.max(0, p.liftPct) / maxLift) * 100}%` }} /></td>
                  <td>{p.incrementalUnits}</td>
                  <td className={p.incrementalProfit >= 0 ? "good" : "bad"}>{usd(p.incrementalProfit)}</td>
                  <td>{p.roi}</td>
                  <td><span className={`chip ${p.verdict}`}>{p.verdict.replace("_", " ")}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
      <Assistant />
    </div>
  );
}
