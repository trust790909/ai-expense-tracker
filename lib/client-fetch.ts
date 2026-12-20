"use client";

export async function authFetch(url: string, options?: RequestInit) {
  const response = await fetch(url, { ...options, credentials: "same-origin", cache: "no-store" });
  if (response.status === 401) {
    window.location.replace("/login");
    throw new Error("登入已到期，請重新登入。");
  }
  return response;
}
