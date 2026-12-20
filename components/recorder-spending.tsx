import { currencyLabel, money, type RecorderSpending as Spending } from "@/lib/ledger";
import { Icon } from "./icons";

export function RecorderSpending({ members, period, currency, recorderId, userId, loading, onSelect }: { members?: Spending[]; period: string; currency: string; recorderId: string; userId: string; loading: boolean; onSelect: (id: string) => void }) {
  return <section className="surface recorder-card" aria-label="每位記帳者支出" aria-busy={loading}>
    <div className="section-heading"><h3>每人支出</h3><span className="stats-currency">{currency}</span></div>
    <p className="recorder-hint">{period} · 點姓名篩選帳目</p>
    {members ? <ul className="recorder-list">{members.map((member) => {
      const total = member.currencies.find((item) => item.currency === currency);
      return <li key={member.id}><button aria-pressed={recorderId === member.id} onClick={() => onSelect(member.id)}><span className="recorder-avatar" aria-hidden="true">{member.name.slice(0, 1)}</span><span className="recorder-person"><strong>{member.name}{member.id === userId ? "（我）" : ""}</strong><small>{total?.expenseCount ?? 0} 筆支出</small></span><strong className="recorder-amount">{currencyLabel(currency)} {money(total?.expense ?? 0)}</strong></button></li>;
    })}</ul> : <p className="muted-placeholder">{loading ? "載入中…" : "尚未載入支出"}</p>}
    {recorderId !== "all" && <button className="text-button recorder-clear" onClick={() => onSelect("all")}>查看全部 <Icon name="right" size={16} /></button>}
  </section>;
}
