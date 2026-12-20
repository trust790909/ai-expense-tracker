"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { categories } from "@/lib/expense-analysis";
import { entryEditSchema } from "@/lib/entry-edit";
import { currencyLabel, money, type LedgerEntry } from "@/lib/ledger";
import { Icon } from "./icons";
import { authFetch } from "@/lib/client-fetch";

export function EntryEditor({ entry, initialAction = "edit", onClose, onChanged, onRefresh }: { entry: LedgerEntry; initialAction?: "edit" | "delete"; onClose: () => void; onChanged: (date: string | null, deleted: boolean, currency?: string) => void; onRefresh: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const [date, setDate] = useState(entry.date ?? "");
  const [amount, setAmount] = useState(entry.amount?.toString() ?? "");
  const [category, setCategory] = useState(entry.category);
  const [currency, setCurrency] = useState(entry.currency ?? "TWD");
  const [confirmDelete, setConfirmDelete] = useState(initialAction === "delete");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    dialogRef.current?.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, []);

  async function commit(remove: boolean) {
    if (lock.current || stale) return;
    const edit = entryEditSchema.safeParse({ date, amount: amount.trim() === "" ? null : Number(amount), category, currency, version: entry.version ?? 0 });
    if (!remove && !edit.success) { setError(edit.error.issues[0].message); return; }
    lock.current = true; setLoading(true); setError(null);
    try {
      const response = await authFetch(`/api/entries/${encodeURIComponent(entry.id)}`, {
        method: remove ? "DELETE" : "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(remove ? { version: entry.version ?? 0 } : edit.data),
      });
      const body = await response.json();
      if (!response.ok) {
        setError(body.error ?? "暫時無法儲存，請稍後重試。");
        if ([404, 409, 503].includes(response.status)) { setStale(true); onRefresh(); }
        return;
      }
      onChanged(remove ? entry.date : date, remove, remove ? undefined : currency);
      onClose();
    } catch {
      setError("連線中斷，無法確認變更結果。請重新整理後確認帳目。"); setStale(true); onRefresh();
    } finally { lock.current = false; setLoading(false); }
  }

  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); void commit(false); }

  return <dialog ref={dialogRef} className="composer-dialog" aria-labelledby="editor-title" onClose={onClose} onCancel={(event) => { if (loading) event.preventDefault(); }} onClick={(event) => { if (event.target === event.currentTarget && !loading) onClose(); }}>
    <div className="composer-content editor-content"><div className="sheet-handle" /><div className="composer-heading"><div><span className="eyebrow">A LITTLE UPDATE</span><h2 id="editor-title">{confirmDelete ? "刪除這筆帳目？" : "編輯帳目"}</h2></div><button className="icon-button" disabled={loading} onClick={onClose} aria-label="關閉編輯視窗"><Icon name="close" /></button></div>
      <div className="editing-summary"><strong>{entry.description}</strong><span>{entry.type === "income" ? "收入" : "支出"} · {entry.currency ? currencyLabel(entry.currency) : "幣別待確認"}</span></div>
      {confirmDelete ? <div><p className="delete-explanation">{entry.amount === null ? "這筆帳目" : `${currencyLabel(entry.currency ?? "未確認幣別")} ${money(entry.amount)}`} 將從每日帳目與統計中移除，其他帳目不受影響。</p><button className="danger-button" disabled={loading || stale} onClick={() => void commit(true)}>{loading ? "正在刪除…" : "確認刪除"}</button><button className="secondary-button" disabled={loading} onClick={() => initialAction === "delete" ? onClose() : setConfirmDelete(false)}>取消，保留這筆帳目</button></div> : <form onSubmit={submit} aria-busy={loading}>
        <label className="edit-field" htmlFor="edit-date"><span>記帳日期</span><input id="edit-date" type="date" min="1900-01-01" max="9999-12-31" required value={date} disabled={loading || stale} onChange={(event) => setDate(event.target.value)} /></label>
        <label className="edit-field" htmlFor="edit-amount"><span>金額 <small>{entry.currency ?? "幣別待確認"}</small></span><input id="edit-amount" type="number" inputMode="decimal" min="0" max="999999999999" step="any" required value={amount} disabled={loading || stale} onChange={(event) => setAmount(event.target.value)} /></label>
        <label className="edit-field" htmlFor="edit-category"><span>分類</span><select id="edit-category" value={category} disabled={loading || stale} onChange={(event) => setCategory(event.target.value as typeof category)}>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <label className="edit-field" htmlFor="edit-currency"><span>幣別{entry.currencyIsDefault && <small>此筆原未填幣別，目前預設 TWD</small>}</span><input id="edit-currency" value={currency} maxLength={3} minLength={3} pattern="[A-Z]{3}" list="currency-options" required disabled={loading || stale} onChange={(event) => setCurrency(event.target.value.toUpperCase())} /><datalist id="currency-options">{["TWD", "USD", "JPY", "EUR", "HKD", "CNY"].map((code) => <option value={code} key={code} />)}</datalist></label>
        <p className="edit-helper">修改後會同步更新每日帳目、月統計與年統計。</p><button className="primary-button" type="submit" disabled={loading || stale}>{loading ? "正在儲存…" : "儲存修改"}<Icon name="check" size={18} /></button><button type="button" className="delete-entry-button" disabled={loading || stale} onClick={() => { setConfirmDelete(true); setError(null); }}>刪除這筆帳目</button>
      </form>}
      {error && <p role="alert" className="notice error-notice">{error}</p>}{stale && <button className="secondary-button" onClick={onClose}>關閉並查看最新帳目</button>}
    </div>
  </dialog>;
}
