"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { Icon } from "./icons";
import { AiMascot } from "./ai-mascot";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const register = mode === "register";
  const lock = useRef(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const fields = new FormData(event.currentTarget);
    lock.current = true; setLoading(true); setError(null);
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: fields.get("email"), password: fields.get("password"), ...(register ? { name: fields.get("name"), verificationCode: fields.get("verificationCode") } : {}) }),
      });
      const body = await response.json();
      if (!response.ok) { setError(body.error ?? "暫時無法完成操作。"); return; }
      try { localStorage.setItem("expense-auth-change", Date.now().toString()); } catch { /* Cookie sessions work even if local storage is unavailable. */ }
      window.location.replace("/");
    } catch { setError("連線中斷，請稍後重試。若註冊已完成，可以改用登入。"); }
    finally { lock.current = false; setLoading(false); }
  }
  return <main className="app-shell auth-shell"><div className="auth-brand"><AiMascot className="auth-mascot" /><h1>日常帳本<span className="ai-label">AI</span></h1><p>一句話記帳，大家一起記。</p></div><nav className="auth-navigation" aria-label="帳號功能"><Link href="/login" aria-current={!register ? "page" : undefined}>登入</Link><Link href="/register" aria-current={register ? "page" : undefined}>註冊</Link></nav><section className="surface auth-card"><h2>{register ? "建立帳號" : "歡迎回來"}</h2><p className="auth-intro">{register ? "填寫資料與驗證碼，即可加入共用帳本。" : "登入後查看共用帳目。"}</p><form onSubmit={submit} aria-busy={loading}>
    {register && <label className="edit-field" htmlFor={`${mode}-name`}><span>姓名</span><input id={`${mode}-name`} name="name" autoComplete="name" required maxLength={50} disabled={loading} placeholder="怎麼稱呼你？" /></label>}
    <label className="edit-field" htmlFor={`${mode}-email`}><span>Email</span><input id={`${mode}-email`} type="email" name="email" autoComplete="email" inputMode="email" autoCapitalize="none" spellCheck={false} required maxLength={254} disabled={loading} placeholder="you@example.com" /></label>
    <div className="edit-field"><label htmlFor={`${mode}-password`}>密碼</label><div className="password-input"><input id={`${mode}-password`} type={showPassword ? "text" : "password"} name="password" autoComplete={register ? "new-password" : "current-password"} required minLength={8} maxLength={128} disabled={loading} placeholder={register ? "至少 8 個字元" : "輸入你的密碼"} /><button type="button" aria-label={showPassword ? "隱藏密碼" : "顯示密碼"} aria-pressed={showPassword} aria-controls={`${mode}-password`} disabled={loading} onClick={() => setShowPassword((value) => !value)}>{showPassword ? "隱藏" : "顯示"}</button></div></div>
    {register && <label className="edit-field" htmlFor={`${mode}-code`}><span>註冊驗證碼</span><input id={`${mode}-code`} name="verificationCode" autoComplete="off" autoCapitalize="none" spellCheck={false} required maxLength={64} disabled={loading} placeholder="輸入帳本的註冊驗證碼" /></label>}
    {error && <p role="alert" className="notice error-notice">{error}</p>}<button className="primary-button auth-submit" type="submit" disabled={loading}>{loading ? "處理中…" : register ? "建立帳號" : "登入帳本"}<Icon name="arrow" size={18} /></button>
    </form><p className="auth-switch">{register ? "已有帳號？" : "還沒有帳號？"} <Link href={register ? "/login" : "/register"}>{register ? "登入" : "註冊"}</Link></p></section></main>;
}
