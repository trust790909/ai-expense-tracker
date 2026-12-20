import { currencyLabel, money, type LedgerEntry } from "@/lib/ledger";
import { categoryStyle, Icon } from "./icons";

export function EntryRow({ entry, pending = false, showDate = false, onEdit, onDelete }: { entry: Omit<LedgerEntry, "id" | "recordedAt">; pending?: boolean; showDate?: boolean; onEdit?: () => void; onDelete?: () => void }) {
  const style = categoryStyle[entry.category] ?? categoryStyle.其他;
  const content = <>
    <span className="category-icon" style={{ color: style.color, background: style.background }}><Icon name={style.icon} size={21} /></span>
    <div className="entry-description"><p>{entry.description}</p><span>{entry.category} · {pending ? "日期待確認" : entry.type === "income" ? "收入" : "支出"}{showDate && entry.date ? ` · ${entry.date}` : ""}</span>{entry.recordedBy && <small className="entry-author">{entry.recordedBy.name} 記帳</small>}</div>
    <div className={`entry-amount ${entry.type === "income" ? "is-income" : ""}`}>
      <strong>{entry.amount === null ? "待確認" : `${entry.type === "income" ? "+" : "−"}${money(entry.amount)}`}</strong>
      <span>{entry.currency ? currencyLabel(entry.currency) : "幣別待確認"}{entry.currencyIsDefault ? " · 預設" : ""}</span>
    </div>
    {onEdit && <Icon name="right" size={14} className="entry-edit-hint" />}
  </>;
  return <li className={onEdit ? "editable-entry" : "entry-row"}>{onEdit ? <><button type="button" className="entry-row entry-edit-button" onClick={onEdit} aria-label={`查看並編輯${entry.description}`}>{content}</button><div className="entry-actions"><button type="button" onClick={onEdit} aria-label={`編輯${entry.description}`}>編輯</button>{onDelete && <button type="button" className="entry-delete-action" onClick={onDelete} aria-label={`刪除${entry.description}`}>刪除</button>}</div></> : content}</li>;
}
