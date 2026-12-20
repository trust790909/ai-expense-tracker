import { currencyLabel, money, type CurrencySummary } from "@/lib/ledger";
import { categoryStyle, Icon } from "./icons";

export function CategoryBreakdown({ summary, compact = false }: { summary: CurrencySummary; compact?: boolean }) {
  const { categories, expense, currency } = summary;
  const positive = categories.filter((item) => item.amount > 0);
  const gradient = positive.map((item, index) => {
    const start = expense ? positive.slice(0, index).reduce((total, entry) => total + entry.amount, 0) / expense * 100 : 0;
    const end = start + (expense ? item.amount / expense * 100 : 0);
    return `${categoryStyle[item.category].color} ${start}% ${end}%`;
  }).join(", ");
  return <>
    {!compact && <div className="chart-overview">
      <div className="donut" style={{ background: gradient ? `conic-gradient(${gradient})` : "#e8f1fc" }} role="img" aria-label={`各分類支出分布，共 ${categories.length} 個分類`}>
        <div><span>支出分類</span><strong>{categories.length}<small>類</small></strong></div>
      </div>
      <div className="chart-caption"><h3>{expense > 0 ? `${categories[0]?.category}花費最多` : "還沒有支出"}</h3>{expense > 0 && <p>占支出的 {Math.round((categories[0]?.amount ?? 0) / expense * 100)}%</p>}</div>
    </div>}
    {categories.length ? <ul className="category-list">
      {(compact ? categories.slice(0, 3) : categories).map((item) => {
        const style = categoryStyle[item.category];
        const percent = expense > 0 ? item.amount / expense * 100 : 0;
        return <li key={item.category} className="category-stat">
          <span className="category-icon small" style={{ color: style.color, background: style.background }}><Icon name={style.icon} size={18} /></span>
          <div className="category-stat-body"><div className="category-stat-label"><span>{item.category}<small>{item.count} 筆</small></span><strong>{currencyLabel(currency)} {money(item.amount)}</strong></div><div className="category-track" aria-label={`${item.category}占 ${percent.toFixed(1)}%`}><span style={{ width: `${percent}%`, background: style.color }} /></div></div>
          {!compact && <span className="category-percent">{percent.toFixed(1)}%</span>}
        </li>;
      })}
    </ul> : <div className="mini-empty"><Icon name="chart" size={25} /><p>尚無支出</p></div>}
  </>;
}
