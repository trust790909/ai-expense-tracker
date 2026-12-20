import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { AuthForm } from "./auth-form";

async function Form({ mode }: { mode: "login" | "register" }) {
  let user;
  try { user = await getCurrentUser(); } catch { /* The form can still show a service error on submit. */ }
  if (user) redirect("/");
  return <AuthForm mode={mode} />;
}
export function AuthScreen({ mode }: { mode: "login" | "register" }) {
  return <Suspense fallback={<div className="app-shell app-loading"><span className="loading-mark">日常帳本</span></div>}><Form mode={mode} /></Suspense>;
}
