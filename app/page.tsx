import { Suspense } from "react";
import { connection } from "next/server";
import { LedgerApp } from "@/components/ledger-app";
import { taipeiToday } from "@/lib/ledger";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";

async function DailyLedger() {
  await connection();
  let user;
  try { user = await getCurrentUser(); }
  catch { return <div className="app-shell app-loading"><p>暫時無法確認登入狀態。</p><form action="/" method="get"><button type="submit">重新載入</button></form></div>; }
  if (!user) redirect("/login");
  return <LedgerApp key={user.id} today={taipeiToday()} user={user} />;
}

export default function Home() {
  return <Suspense fallback={<div className="app-shell app-loading"><span className="loading-mark">日常帳本</span><p>載入中…</p></div>}><DailyLedger /></Suspense>;
}
