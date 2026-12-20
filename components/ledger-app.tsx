"use client";

import { useEffect, useRef, useState } from "react";
import { currencyLabel, daysInMonth, money, shiftMonth, taipeiToday, validMonth, validYear, type CurrencySummary, type LedgerMonth, type LedgerYear, type LedgerEntry } from "@/lib/ledger";
import { Icon } from "./icons";
import { EntryRow } from "./entry-row";
import { CategoryBreakdown } from "./category-breakdown";
import { ExpenseComposer } from "./expense-composer";
import { EntryEditor } from "./entry-editor";
import { YearOverview } from "./year-overview";
import type { PublicUser } from "@/lib/auth-validation";
import { authFetch } from "@/lib/client-fetch";
import { AiMascot } from "./ai-mascot";
import { RecorderSpending } from "./recorder-spending";

const weekdays = ["日", "一", "二", "三", "四", "五", "六"];

export function LedgerApp({ today: initialToday, user }: { today: string; user: PublicUser }) {
  const [today, setToday] = useState(initialToday);
  const [loggingOut, setLoggingOut] = useState(false);
  const [recorderId, setRecorderId] = useState("all");
  const [selectedDate, setSelectedDate] = useState(today);
  const [tab, setTab] = useState<"ledger" | "stats">("ledger");
  const [composerOpen, setComposerOpen] = useState(false);
  const [editing, setEditing] = useState<{ entry: LedgerEntry; action: "edit" | "delete" } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [statsPeriod, setStatsPeriod] = useState<"month" | "year">("month");
  const [statsMonth, setStatsMonth] = useState(today.slice(0, 7));
  const [statsYear, setStatsYear] = useState(today.slice(0, 4));
  const [yearResult, setYearResult] = useState<{ key: string; data?: LedgerYear; error?: string } | null>(null);
  const [currency, setCurrency] = useState("TWD");
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: LedgerMonth; error?: string } | null>(null);
  const dateStripRef = useRef<HTMLDivElement>(null);
  const selectedChipRef = useRef<HTMLButtonElement>(null);
  const yearly = tab === "stats" && statsPeriod === "year";
  const month = tab === "stats" && !yearly ? statsMonth : selectedDate.slice(0, 7);
  const key = `${user.id}:${recorderId}:${month}:${revision}`;
  const data = result?.key === key ? result.data : undefined;
  const yearKey = `${user.id}:${recorderId}:${statsYear}:${revision}`;
  const annual = yearResult?.key === yearKey ? yearResult.data : undefined;
  const yearError = yearResult?.key === yearKey ? yearResult.error : undefined;
  const error = yearly ? yearError : result?.key === key ? result.error : undefined;
  const displayData = yearly ? annual : data;
  const loading = !displayData && !error;

  useEffect(() => {
    if (!yearly) return;
    const controller = new AbortController();
    async function loadYear() {
      try {
        const response = await authFetch(`/api/ledger?year=${statsYear}&recorderId=${recorderId}`, { signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "暫時無法讀取年度統計。");
        if (!controller.signal.aborted) setYearResult({ key: yearKey, data: body.data });
      } catch (error) {
        if (!controller.signal.aborted) setYearResult({ key: yearKey, error: error instanceof Error ? error.message : "暫時無法讀取年度統計。" });
      }
    }
    void loadYear();
    return () => controller.abort();
  }, [yearly, statsYear, yearKey, recorderId]);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await authFetch(`/api/ledger?month=${month}&recorderId=${recorderId}`, { signal: controller.signal });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "暫時無法讀取帳目。");
        if (!controller.signal.aborted) setResult({ key, data: body.data });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ key, error: error instanceof Error ? error.message : "暫時無法讀取帳目。" });
      }
    }
    void load();
    return () => controller.abort();
  }, [month, key, recorderId]);

  useEffect(() => {
    const strip = dateStripRef.current;
    const chip = selectedChipRef.current;
    if (strip && chip) strip.scrollTo({ left: chip.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + chip.clientWidth / 2, behavior: "smooth" });
  }, [selectedDate, tab]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function verifySession(refreshData = false) {
      if (document.visibilityState === "hidden") return;
      try {
        const response = await fetch("/api/auth/me", { cache: "no-store", signal: controller.signal });
        if (response.status === 401) { window.location.replace("/login"); return; }
        if (response.ok) {
          if ((await response.json()).user.id !== user.id) { window.location.replace("/"); return; }
          const currentToday = taipeiToday();
          if (currentToday !== today) setToday(currentToday);
          if (refreshData && !controller.signal.aborted) setRevision((value) => value + 1);
        }
      } catch { /* Protected APIs still verify every request when connectivity resumes. */ }
    }
    function scheduleRefresh() {
      if (document.visibilityState === "hidden") return;
      clearTimeout(timer);
      timer = setTimeout(() => { void verifySession(true); }, 250);
    }
    const storage = (event: StorageEvent) => { if (event.key === "expense-auth-change" || event.key === "expense-ledger-change") scheduleRefresh(); };
    const pageshow = (event: PageTransitionEvent) => { if (event.persisted) scheduleRefresh(); };
    window.addEventListener("pageshow", pageshow);
    window.addEventListener("focus", scheduleRefresh);
    window.addEventListener("online", scheduleRefresh);
    window.addEventListener("storage", storage);
    document.addEventListener("visibilitychange", scheduleRefresh);
    void verifySession();
    return () => { controller.abort(); clearTimeout(timer); window.removeEventListener("pageshow", pageshow); window.removeEventListener("focus", scheduleRefresh); window.removeEventListener("online", scheduleRefresh); window.removeEventListener("storage", storage); document.removeEventListener("visibilitychange", scheduleRefresh); };
  }, [user.id, today]);

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) { setMessage("暫時無法登出，請稍後重試。"); return; }
      try { localStorage.setItem("expense-auth-change", Date.now().toString()); } catch { /* Cookie state remains authoritative. */ }
      window.location.replace("/login");
    } catch { setMessage("連線中斷，無法確認登出結果，請稍後重試。"); }
    finally { setLoggingOut(false); }
  }

  function selectMonth(next: string) {
    if (!validMonth(next)) return;
    if (tab === "stats") { setStatsMonth(next); return; }
    const day = next === today.slice(0, 7) ? Number(today.slice(8)) : Math.min(Number(selectedDate.slice(8)), daysInMonth(next));
    setSelectedDate(`${next}-${String(day).padStart(2, "0")}`);
  }

  function refresh() {
    setRevision((value) => value + 1);
    try { localStorage.setItem("expense-ledger-change", String(Date.now())); } catch { /* Focus and manual refresh remain available. */ }
  }
  function showMonthStatistics() { setStatsMonth(month); setStatsPeriod("month"); setTab("stats"); }
  function editEntry(entry: LedgerEntry) { setMessage(null); setEditing({ entry, action: "edit" }); }
  function deleteEntry(entry: LedgerEntry) { setMessage(null); setEditing({ entry, action: "delete" }); }
  function changePeriod(period: "month" | "year") {
    if (period === statsPeriod) return;
    if (period === "year") setStatsYear(statsMonth.slice(0, 4));
    else setStatsMonth(`${statsYear}-${statsMonth.slice(5)}`);
    setStatsPeriod(period);
  }

  const recorders = displayData?.recorders ?? result?.data?.recorders ?? yearResult?.data?.recorders ?? [];
  const recorderName = recorderId === "all" ? "全部記帳者" : recorders.find((member) => member.id === recorderId)?.name ?? "指定記帳者";
  const currencyCodes = [...new Set(["TWD", ...(displayData?.summary.currencies.map((item) => item.currency) ?? []), ...(displayData?.recorderSpending.flatMap((member) => member.currencies.map((item) => item.currency)) ?? [])])];
  const activeCurrency = currencyCodes.includes(currency) ? currency : "TWD";
  const summary: CurrencySummary = displayData?.summary.currencies.find((item) => item.currency === activeCurrency) ?? { currency: activeCurrency, expense: 0, income: 0, expenseCount: 0, categories: [] };
  const dailyEntries = data?.entries.filter((entry) => entry.date === selectedDate) ?? [];
  const dailyExpense = dailyEntries.filter((entry) => entry.type === "expense" && entry.currency === summary.currency).reduce((sum, entry) => sum + (entry.amount ?? 0), 0);
  const days = Array.from({ length: daysInMonth(month) }, (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`);
  const recordedDates = new Set(data?.entries.map((entry) => entry.date));
  const isThisMonth = month === today.slice(0, 7);
  const monthNumber = Number(month.slice(5));
  const dayNumber = Number(selectedDate.slice(8));
  const weekday = weekdays[new Date(`${selectedDate}T12:00:00Z`).getUTCDay()];
  const elapsedDays = yearly
    ? statsYear === today.slice(0, 4) ? Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${statsYear}-01-01T00:00:00Z`)) / 86400000) + 1 : statsYear < today.slice(0, 4) ? daysInMonth(`${statsYear}-02`) === 29 ? 366 : 365 : 0
    : isThisMonth ? Number(today.slice(8)) : month < today.slice(0, 7) ? daysInMonth(month) : 0;
  const periodName = yearly ? `${statsYear} 年` : isThisMonth ? "本月" : `${monthNumber} 月`;

  return <div className="app-shell">
    <header className="app-header"><div className="brand"><span className="brand-mark"><Icon name="book" size={22} /></span><div><h1>日常帳本<span className="ai-label">AI</span></h1><span className="header-user" title={user.name}>{user.name}</span></div></div><div className="header-actions"><button className="icon-button header-refresh" onClick={() => setRevision((value) => value + 1)} aria-label="重新整理帳目" disabled={loading}><Icon name="refresh" size={20} className={loading ? "spin" : ""} /></button><button className="header-logout" disabled={loggingOut} onClick={() => void logout()}>{loggingOut ? "登出中…" : "登出"}<Icon name="arrow" size={15} /></button></div></header>
    <main className="app-content">
      <div className="page-intro"><h2>{tab === "ledger" ? "共用帳目" : "花費統計"}</h2><span className="today-tag"><Icon name="calendar" size={16} />{today.slice(5).replace("-", "/")}</span></div>

      {tab === "ledger" && <section className="ai-feature-card" aria-label="AI 智能記帳"><div className="ai-feature-copy"><h3>一句話，AI 幫你記</h3><p>自動拆筆、分類。</p><button className="primary-button" onClick={() => setComposerOpen(true)}><Icon name="sparkle" size={18} />AI 記帳<Icon name="arrow" size={17} /></button></div><AiMascot parallax /></section>}

      <section className="recorder-filter" aria-label="記帳者篩選"><label htmlFor="recorder-filter">記帳者<select id="recorder-filter" value={recorderId} onChange={(event) => setRecorderId(event.target.value)}><option value="all">全部記帳者</option>{recorders.map((member) => <option key={member.id} value={member.id}>{member.name}{member.id === user.id ? "（我）" : ""}</option>)}</select></label></section>

      {message && <div className="change-message" role="status"><Icon name="check" size={16} /><span>{message}</span><button className="icon-button" aria-label="關閉提示" onClick={() => setMessage(null)}><Icon name="close" size={15} /></button></div>}
      {tab === "stats" && <div className="stats-period-toggle" role="group" aria-label="統計範圍"><button aria-pressed={statsPeriod === "month"} onClick={() => changePeriod("month")}>月統計</button><button aria-pressed={statsPeriod === "year"} onClick={() => changePeriod("year")}>年統計</button></div>}

      <section className="balance-card" aria-label={yearly ? "年度收支摘要" : "月份收支摘要"} aria-busy={loading}>
        <div className="balance-decoration" aria-hidden="true" />
        <div className="balance-topline"><span>{periodName}累計支出</span>{currencyCodes.length > 1 ? <select aria-label="統計幣別" value={summary.currency} onChange={(event) => setCurrency(event.target.value)}>{currencyCodes.map((code) => <option key={code} value={code}>{code}</option>)}</select> : <span className="currency-badge">{summary.currency}</span>}</div>
        <p className="balance-scope">{recorderName}</p>
        <p className="balance-amount"><span>{currencyLabel(summary.currency)}</span>{displayData ? money(summary.expense) : "—"}</p>
        <p className="balance-caption">{yearly ? statsYear === today.slice(0, 4) ? "本年截至今天" : statsYear < today.slice(0, 4) ? "全年累計" : "尚未到這個年份" : isThisMonth ? "截至今天" : month < today.slice(0, 7) ? `${monthNumber} 月整月` : "尚未到這個月份"}<span>·</span>{displayData ? `${summary.expenseCount} 筆支出` : loading ? "正在讀取帳目…" : "帳目讀取失敗"}</p>
        <div className="balance-footer"><div><span><span className="tiny-arrow">↗</span> {yearly ? "年度" : isThisMonth ? "本月" : `${monthNumber} 月`}收入</span><strong>{displayData ? `${currencyLabel(summary.currency)} ${money(summary.income)}` : "—"}</strong></div><span className="balance-divider" /><div><span>平均每日支出</span><strong>{displayData ? `${currencyLabel(summary.currency)} ${money(elapsedDays ? summary.expense / elapsedDays : 0)}` : "—"}</strong></div></div>
      </section>

      {yearly ? <div className="month-toolbar"><div className="month-switcher"><button className="icon-button" aria-label="上一年" disabled={statsYear === "1900"} onClick={() => setStatsYear(String(Number(statsYear) - 1))}><Icon name="left" size={17} /></button><label className="year-picker"><input key={statsYear} type="number" aria-label="選擇統計年份" min="1900" max="9999" defaultValue={statsYear} onBlur={(event) => { if (validYear(event.target.value)) setStatsYear(event.target.value); else event.target.value = statsYear; }} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} /><span>年</span></label><button className="icon-button" aria-label="下一年" disabled={statsYear === "9999"} onClick={() => setStatsYear(String(Number(statsYear) + 1))}><Icon name="right" size={17} /></button></div><button className="today-button" onClick={() => setStatsYear(today.slice(0, 4))}>回本年</button></div> : <div className="month-toolbar"><div className="month-switcher"><button className="icon-button" aria-label="上一個月" disabled={month === "1900-01"} onClick={() => selectMonth(shiftMonth(month, -1))}><Icon name="left" size={17} /></button><label className="month-picker"><span>{month.slice(0, 4)} 年 {monthNumber} 月</span><input type="month" aria-label="選擇月份" min="1900-01" max="9999-12" value={month} onChange={(event) => selectMonth(event.target.value)} /></label><button className="icon-button" aria-label="下一個月" disabled={month === "9999-12"} onClick={() => selectMonth(shiftMonth(month, 1))}><Icon name="right" size={17} /></button></div><button className="today-button" onClick={() => tab === "stats" ? setStatsMonth(today.slice(0, 7)) : setSelectedDate(today)}>{tab === "stats" ? "回本月" : "回今天"}</button></div>}
      {tab === "stats" && !yearly && <div className="month-quick-picker" role="group" aria-label="快速選擇統計月份">{Array.from({ length: 12 }, (_, index) => { const value = `${month.slice(0, 4)}-${String(index + 1).padStart(2, "0")}`; return <button key={value} aria-pressed={value === month} onClick={() => setStatsMonth(value)}>{index + 1} 月</button>; })}</div>}

      {error && <div role="alert" className="notice error-notice load-error"><p>{error}</p><button className="text-button" onClick={() => setRevision((value) => value + 1)}>重新載入 <Icon name="refresh" size={14} /></button></div>}

      {tab === "ledger" ? <>
        <div className="date-strip" ref={dateStripRef} role="group" aria-label="左右滑動選擇日期">
          {days.map((date) => <button key={date} ref={date === selectedDate ? selectedChipRef : undefined} aria-pressed={date === selectedDate} aria-label={`${monthNumber}月${Number(date.slice(8))}日${date === today ? "，今天" : ""}`} className={`date-chip ${date === selectedDate ? "selected" : ""} ${date === today ? "is-today" : ""}`} onClick={() => setSelectedDate(date)}><span>{date === today ? "今天" : weekdays[new Date(`${date}T12:00:00Z`).getUTCDay()]}</span><strong>{Number(date.slice(8))}</strong><i className={recordedDates.has(date) ? "has-records" : ""} /></button>)}
        </div>
        <div className="section-heading daily-heading"><div><h3>{monthNumber} 月 {dayNumber} 日 <span>星期{weekday}</span></h3><p>{data ? `${dailyEntries.length} 筆帳目` : loading ? "正在讀取帳目…" : "未載入帳目"}</p></div><div className="daily-total"><span>當日支出 · {summary.currency}</span><strong>{data ? money(dailyExpense) : "—"}</strong></div></div>
        <section className="surface daily-card" aria-label="當日帳目" aria-busy={loading}>
          {loading ? <div className="ledger-skeleton"><span /><span /><span /></div> : error ? <div className="empty-state"><Icon name="refresh" size={25} /><h4>帳目暫時沒有載入</h4><p>請點選重新載入。</p></div> : dailyEntries.length ? <ul className="entry-list">{dailyEntries.map((entry) => <EntryRow key={entry.id} entry={entry} onEdit={entry.canEdit ? () => editEntry(entry) : undefined} onDelete={entry.canEdit ? () => deleteEntry(entry) : undefined} />)}</ul> : <div className="empty-state"><span className="empty-illustration"><Icon name="book" size={31} /><i /></span><h4>當天沒有帳目</h4><p>點下方按鈕新增記帳。</p><button className="text-button" onClick={() => setComposerOpen(true)}>AI 記一筆 <Icon name="sparkle" size={14} /></button></div>}
        </section>
        <section className="surface category-card"><div className="section-heading"><div><h3>{isThisMonth ? "本月" : `${monthNumber} 月`}花費去向</h3></div><button className="text-button" onClick={showMonthStatistics}>查看統計 <Icon name="right" size={14} /></button></div>{data ? <CategoryBreakdown summary={summary} compact /> : <p className="muted-placeholder">{loading ? "正在整理花費…" : "載入後顯示分類統計"}</p>}</section>
      </> : <><section className="surface category-card full-statistics" aria-label="各項目花費統計"><div className="section-heading"><div><h3>{periodName}分類支出</h3></div><span className="stats-currency">{summary.currency}</span></div>{displayData ? <CategoryBreakdown summary={summary} /> : <p className="muted-placeholder">{loading ? "正在整理花費…" : "載入後顯示分類統計"}</p>}<p className="stats-footnote">依所選記帳者統計截至今天的支出；不同幣別分開計算。</p></section>{yearly && annual && <YearOverview data={annual} currency={summary.currency} onMonth={(value) => { setStatsMonth(value); setStatsPeriod("month"); }} />}</>}

      <RecorderSpending members={displayData?.recorderSpending} period={yearly ? `${statsYear} 年` : `${month.slice(0, 4)} 年 ${monthNumber} 月`} currency={summary.currency} recorderId={recorderId} userId={user.id} loading={loading} onSelect={setRecorderId} />

      {displayData && (displayData.summary.incompleteCount > 0 || displayData.summary.futureCount > 0) && <p className="data-footnote">{displayData.summary.incompleteCount > 0 && `${displayData.summary.incompleteCount} 筆金額或幣別待確認。`}{displayData.summary.futureCount > 0 && `${displayData.summary.futureCount} 筆日期尚未到。`}以上未計入統計。</p>}
      {yearly && !!annual?.undatedCount && <p className="data-footnote">本年建立的 {annual.undatedCount} 筆紀錄日期待確認，未計入年統計。可回日常帳目補上日期。</p>}
      {!yearly && !!data?.undatedEntries.length && <section className="surface undated-card"><div className="section-heading"><h3>日期待確認 <span className="count-pill">{data.undatedEntries.length}</span></h3></div><p className="data-footnote">以下是這個月建立、尚未提供交易日期的紀錄，未計入月統計。</p><ul className="entry-list">{data.undatedEntries.map((entry) => <EntryRow key={entry.id} entry={entry} pending onEdit={entry.canEdit ? () => editEntry(entry) : undefined} onDelete={entry.canEdit ? () => deleteEntry(entry) : undefined} />)}</ul></section>}
      {data?.entries.some((entry) => entry.currencyIsDefault) && !yearly && <p className="data-footnote">舊紀錄未填幣別時，以預設 TWD 計入並標示；記帳者可點選帳目修改幣別。</p>}
    </main>
    <nav className="bottom-nav" aria-label="主要導覽"><button className={`nav-tab ${tab === "ledger" ? "active" : ""}`} aria-current={tab === "ledger" ? "page" : undefined} onClick={() => setTab("ledger")}><Icon name="book" size={22} /><span>共同帳目</span></button><button className="nav-add ai-nav-add" onClick={() => setComposerOpen(true)} aria-label="AI 記帳"><span><Icon name="sparkle" size={26} /></span><small>AI 記帳</small></button><button className={`nav-tab ${tab === "stats" ? "active" : ""}`} aria-current={tab === "stats" ? "page" : undefined} onClick={() => setTab("stats")}><Icon name="chart" size={22} /><span>花費統計</span></button></nav>
    {composerOpen && <ExpenseComposer open initialDate={selectedDate} author={{ id: user.id, name: user.name }} onClose={() => setComposerOpen(false)} onManageEntry={(entry, action) => { setComposerOpen(false); setMessage(null); setEditing({ entry, action }); }} onSaved={(record) => {
      const entry = record.analysis.entries.find((item) => item.date);
      const date = entry?.date ?? today;
      setSelectedDate(date); setStatsMonth(date.slice(0, 7)); setStatsYear(date.slice(0, 4));
      setCurrency(entry?.currency ?? "TWD"); setTab("ledger");
      if (recorderId !== "all" && recorderId !== user.id) { setRecorderId(user.id); setMessage("已儲存，並切換至我的帳目。"); }
      refresh();
    }} />}
    {editing && <EntryEditor entry={editing.entry} initialAction={editing.action} onClose={() => setEditing(null)} onRefresh={refresh} onChanged={(date, deleted, currency) => {
      if (!deleted && date) { setSelectedDate(date); setStatsMonth(date.slice(0, 7)); setStatsYear(date.slice(0, 4)); }
      if (!deleted && currency) setCurrency(currency);
      setMessage(deleted ? "已刪除帳目。" : "已儲存修改。");
      refresh();
    }} />}
  </div>;
}
