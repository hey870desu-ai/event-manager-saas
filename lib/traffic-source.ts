// 📂 lib/traffic-source.ts
// 📝 役割：イベントのページに「どこから来たか」（集客の入口）を決める（2026-12-02 塙さん「分析をもっと精度高く」の5）
//   決め方の順：
//     1. URL の ?from=…（入口ごとのURL。主催者がイベントの一覧の「入口」からコピーする。チラシのQRは from=qr）
//     2. 開いたアプリ（LINE・Instagram・Facebook のアプリの中のブラウザ）
//     3. 前のページ（Google・Yahoo! などの検索、各SNSのサイト）
//     4. どれでもない＝unknown（分からない）
//   見た数（events.pageViewsBySource）はその日に来た入口で、申込（reservations.source）は最初に来た入口で数える
//   名前やメールアドレスは使わない

export type SourceLink = { key: string; label: string };

// 入口ごとのURLを出す入口（主催者が貼る場所）
export const LINK_SOURCES: SourceLink[] = [
  { key: "line", label: "LINE" },
  { key: "instagram", label: "Instagram" },
  { key: "facebook", label: "Facebook" },
  { key: "x", label: "X" },
  { key: "mail", label: "メール" },
];

// 自動で分かる入口
const AUTO_LABELS: Record<string, string> = {
  qr: "チラシのQR",
  search: "検索（Google など）",
  unknown: "分からない",
};

// この日より前の申込は入口を記録していない（分析で「分からない」に入れない）
export const SOURCE_START = "2026-12-02";

export const cleanSourceKey = (v: unknown): string => {
  const s = String(v ?? "").trim().toLowerCase();
  return /^[a-z0-9_-]{1,24}$/.test(s) ? s : "";
};

export function sourceLabel(key: string, custom?: SourceLink[] | null): string {
  const c = (custom || []).find((l) => l.key === key);
  if (c) return c.label;
  const b = LINK_SOURCES.find((l) => l.key === key);
  if (b) return b.label;
  return AUTO_LABELS[key] || key;
}

export function detectSource(search: string, ua: string, referrer: string): string {
  try {
    const from = cleanSourceKey(new URLSearchParams(search).get("from"));
    if (from) return from;
  } catch {}
  if (/\bLine\//i.test(ua)) return "line";
  if (/Instagram/i.test(ua)) return "instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return "facebook";
  let host = "";
  try { host = referrer ? new URL(referrer).hostname.toLowerCase() : ""; } catch {}
  if (host) {
    if (/(^|\.)(google|bing|yahoo|duckduckgo|ecosia)\./.test(host) || host === "search.yahoo.co.jp") return "search";
    if (/(^|\.)instagram\.com$/.test(host)) return "instagram";
    if (/(^|\.)facebook\.com$|(^|\.)fb\.me$/.test(host)) return "facebook";
    if (/(^|\.)(t\.co|x\.com|twitter\.com)$/.test(host)) return "x";
    if (/(^|\.)line\.me$/.test(host)) return "line";
  }
  return "unknown";
}

// 入口ごとの URL（?from=…）
export const withSource = (url: string, key: string) => `${url}${url.includes("?") ? "&" : "?"}from=${encodeURIComponent(key)}`;
