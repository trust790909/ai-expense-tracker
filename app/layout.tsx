import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_ORIGIN ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000")),
  title: "日常帳本 · AI 記帳",
  description: "一句話記帳，大家一起記。AI 自動分類，共同查看每日帳目與月年統計。",
  applicationName: "日常帳本",
  openGraph: {
    type: "website", locale: "zh_TW", siteName: "日常帳本",
    title: "日常帳本 · AI 共用記帳",
    description: "一句話記帳，大家一起記。AI 分類、共用帳目、月年統計。",
    images: [{ url: "/brand/share-blue-v1.png", width: 1200, height: 630, alt: "日常帳本 AI 記帳與粉藍色雲朵小夥伴" }],
  },
  twitter: {
    card: "summary_large_image", title: "日常帳本 · AI 共用記帳",
    description: "一句話記帳，大家一起記。",
    images: ["/brand/share-blue-v1.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#edf5ff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="zh-Hant"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
