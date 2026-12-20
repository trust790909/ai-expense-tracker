import { money, type LedgerYear } from "@/lib/ledger";

export function YearOverview({ data, currency, onMonth }: { data: LedgerYear; currency: string; onMonth: (month: string) => void }) {
  const months = data.months.map((item) => ({ month: item.month, expense: item.summary.currencies.find((summary) => summary.currency === currency)?.expense ?? 0 }));
  const max = Math.max(...months.map((item) => item.expense), 1);
  return <section className="surface category-card year-overview"><div className="section-heading"><h3>{data.year} 年每月支出</h3><span className="stats-currency">{currency}</span></div><p className="year-chart-hint">點選月份查看分類。</p><div className="year-month-chart">{months.map((item) => <button key={item.month} onClick={() => onMonth(item.month)} aria-label={`查看${item.month.replace("-", "年")}月統計`}><span>{Number(item.month.slice(5))} 月</span><span className="year-bar-track"><i style={{ width: `${item.expense / max * 100}%` }} /></span><strong>{money(item.expense)}</strong></button>)}</div></section>;
}
