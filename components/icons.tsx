import type { CSSProperties } from "react";

const paths = {
  sparkle: "m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z M20 3v4 M18 5h4",
  book: "M4 4h12a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3V4Z M4 16h15 M8 8h7 M8 11h4",
  chart: "M5 20V10 M12 20V4 M19 20v-8",
  plus: "M12 5v14 M5 12h14",
  close: "m6 6 12 12 M18 6 6 18",
  left: "m14 6-6 6 6 6",
  right: "m10 6 6 6-6 6",
  arrow: "M5 12h14 m-5-5 5 5-5 5",
  food: "M4 3v6a3 3 0 0 0 6 0V3 M7 3v18 M18 3c-3 3-3 7 0 8h2 M20 3v18",
  transport: "M6 4h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z M4 11h16 M7 18l-2 3 M17 18l2 3 M8 15h.01 M16 15h.01 M9 4V2h6v2",
  bag: "M5 8h14l1 13H4L5 8Z M8 8V6a4 4 0 0 1 8 0v2",
  home: "m3 11 9-8 9 8 M5 10v11h14V10 M9 21v-7h6v7",
  fun: "M7 7h10a4 4 0 0 1 4 4v5a2 2 0 0 1-3.5 1.3L15 15H9l-2.5 2.3A2 2 0 0 1 3 16v-5a4 4 0 0 1 4-4Z M7 10v4 M5 12h4 M16 11h.01 M18 13h.01",
  health: "M4 4h16v16H4V4Z M12 8v8 M8 12h8",
  education: "m2 8 10-5 10 5-10 5L2 8Z M6 10v7c4 3 8 3 12 0v-7 M22 8v8",
  wallet: "M3 6h16v15H3V6Z M3 6V3h14v3 M15 11h6v5h-6v-5Z M17 13.5h.01",
  other: "M5 5h4v4H5V5Z M15 5h4v4h-4V5Z M5 15h4v4H5v-4Z M15 15h4v4h-4v-4Z",
  check: "m5 12 4 4L19 6",
  calendar: "M4 5h16v16H4V5Z M4 10h16 M8 3v4 M16 3v4 M8 14h2 M14 14h2",
  refresh: "M20 7v5h-5 M4 17v-5h5 M6 6a8 8 0 0 1 13 2 M18 18a8 8 0 0 1-13-2",
} as const;

export type IconName = keyof typeof paths;
export function Icon({ name, size = 20, className = "", style }: { name: IconName; size?: number; className?: string; style?: CSSProperties }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className} style={style}><path d={paths[name]} /></svg>;
}

export const categoryStyle: Record<string, { icon: IconName; color: string; background: string }> = {
  餐飲: { icon: "food", color: "#d38945", background: "#fff1df" },
  交通: { icon: "transport", color: "#5984cd", background: "#edf2ff" },
  購物: { icon: "bag", color: "#b17db9", background: "#f6ecf8" },
  居住: { icon: "home", color: "#668ac5", background: "#eaf1ff" },
  娛樂: { icon: "fun", color: "#d88495", background: "#fcecf0" },
  醫療: { icon: "health", color: "#5c9dbd", background: "#e8f5ff" },
  教育: { icon: "education", color: "#8a83bd", background: "#f0edff" },
  薪資: { icon: "wallet", color: "#5081b8", background: "#e5f0ff" },
  其他: { icon: "other", color: "#89959a", background: "#eff2f3" },
};
