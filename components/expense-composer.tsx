"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { MAX_TEXT_LENGTH, type AnalyzeResponse, type ExpenseAnalysis, type SavedAnalysis } from "@/lib/expense-analysis";
import { Icon } from "./icons";
import { EntryRow } from "./entry-row";
import { authFetch } from "@/lib/client-fetch";
import type { LedgerEntry } from "@/lib/ledger";

export function ExpenseComposer({ open, initialDate, author, onClose, onSaved, onManageEntry }: { open: boolean; initialDate: string; author: { id: string; name: string }; onClose: () => void; onSaved: (record: SavedAnalysis) => void; onManageEntry: (entry: LedgerEntry, action: "edit" | "delete") => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const inFlight = useRef(false);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<ExpenseAnalysis | null>(null);
  const [saved, setSaved] = useState(false);
  const [date, setDate] = useState(initialDate);
  const [currency, setCurrency] = useState("TWD");
  const [savedRecord, setSavedRecord] = useState<SavedAnalysis | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
    if (open) {
      const previous = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => { document.body.style.overflow = previous; };
    }
  }, [open]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!text.trim() || inFlight.current) return;
    inFlight.current = true;
    setLoading(true); setError(null); setAnalysis(null); setSaved(false);
    try {
      const response = await authFetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, date, currency }) });
      const result: AnalyzeResponse = await response.json();
      if (response.ok && result.saved) {
        setAnalysis(result.data.analysis); setSavedRecord(result.data); setSaved(true); onSaved(result.data);
      } else if (!result.saved) {
        setError(result.error); setAnalysis(result.analysis ?? null);
      } else setError("暫時無法確認儲存結果，請先確認帳目再重送。");
    } catch {
      setError("連線中斷，無法確認是否儲存。請先確認帳目再重送，避免重複記帳。");
    } finally { inFlight.current = false; setLoading(false); }
  }

  function reset() {
    setText(""); setError(null); setAnalysis(null); setSaved(false); setSavedRecord(null);
    requestAnimationFrame(() => textRef.current?.focus());
  }

  return <dialog ref={dialogRef} className="composer-dialog" aria-labelledby="composer-title" onCancel={(event) => { if (loading) event.preventDefault(); }} onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget && !loading) onClose(); }}>
    <div className="composer-content">
      <div className="sheet-handle" />
      <div className="composer-heading"><div><h2 id="composer-title">{saved ? "已完成記帳" : "AI 記帳"}</h2></div><button className="icon-button" aria-label="關閉記帳視窗" onClick={onClose} disabled={loading}><Icon name="close" /></button></div>
      {!saved && <form onSubmit={handleSubmit} aria-busy={loading}>
        <div className="ai-default-fields"><label htmlFor="ai-date">預設日期<input id="ai-date" type="date" value={date} min="1900-01-01" max="9999-12-31" required disabled={loading} onChange={(event) => setDate(event.target.value)} /></label><label htmlFor="ai-currency">預設幣別<select id="ai-currency" value={currency} disabled={loading} onChange={(event) => setCurrency(event.target.value)}><option value="TWD">TWD 新台幣</option>{["USD", "JPY", "EUR", "HKD", "CNY"].map((code) => <option key={code} value={code}>{code}</option>)}</select></label></div>
        <label htmlFor="expense-text" className="composer-label">輸入一筆或多筆花費</label>
        <textarea ref={textRef} id="expense-text" value={text} onChange={(event) => setText(event.target.value)} disabled={loading} required maxLength={MAX_TEXT_LENGTH} rows={5} placeholder="例如：今天午餐 120 元，搭捷運 35 元，都是新台幣。" />
        <div className="composer-meta"><span>未提日期、幣別時使用上方設定</span><span>{text.length} / 4,000</span></div>
        <button type="button" className="example-button" disabled={loading} onClick={() => setText("今天午餐花了 120 元，搭捷運 35 元，都是新台幣。")}>試試一段範例 <Icon name="arrow" size={14} /></button>
        <button className="primary-button" type="submit" disabled={loading || !text.trim()}><Icon name={loading ? "refresh" : "sparkle"} size={19} className={loading ? "spin" : ""} />{loading ? "AI 分析中…" : "AI 分析並儲存"}</button>
        <p className="composer-disclosure">文字將交由 AI 分析並儲存，完成後請核對金額與日期。</p>
      </form>}
      <div aria-live="polite">
        {error && <p role="alert" className="notice error-notice">{error}</p>}
        {analysis && <div className="saved-result">
          <div className={`result-status ${saved ? "" : "unconfirmed"}`}><Icon name={saved ? "check" : "calendar"} size={17} />{saved ? "已儲存到帳本" : "儲存狀態待確認"}</div>
          <p className="result-summary">{analysis.summary}</p>
          <ul className="entry-list">{analysis.entries.map((entry, index) => {
            const savedEntry: LedgerEntry | null = savedRecord ? { ...entry, id: `${savedRecord.id}:${index}`, recordedAt: savedRecord.createdAt, version: 0, recordedBy: savedRecord.recordedBy, canEdit: true } : null;
            return <EntryRow key={index} entry={{ ...entry, recordedBy: savedRecord?.recordedBy ?? author }} pending={!entry.date} showDate onEdit={savedEntry ? () => onManageEntry(savedEntry, "edit") : undefined} onDelete={savedEntry ? () => onManageEntry(savedEntry, "delete") : undefined} />;
          })}</ul>
          {analysis.warnings.length > 0 && <div className="notice"><strong>還有幾件事需要確認</strong><ul>{analysis.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></div>}
          {saved && <><button className="primary-button" onClick={onClose}>完成，查看帳目<Icon name="arrow" size={18} /></button><button className="text-button composer-another" onClick={reset}>再記一筆</button></>}
        </div>}
      </div>
    </div>
  </dialog>;
}
