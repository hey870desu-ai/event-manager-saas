// 📂 lib/in-app-browser.ts
// 📝 役割：LINE・Instagram・Facebook などのアプリの中のブラウザかを見分ける（2026-12-03 塙さん）
//   Google はアプリの中のブラウザでのログインを断る（403 disallowed_useragent）ので、Google のボタンの前に「ブラウザで開いて」と案内する
export type InAppKind = "line" | "instagram" | "facebook" | "other";

export function inAppBrowser(ua: string = typeof navigator !== "undefined" ? navigator.userAgent : ""): InAppKind | null {
  if (/\bLine\//i.test(ua)) return "line";
  if (/Instagram/i.test(ua)) return "instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return "facebook";
  if (/; wv\)/.test(ua) || /MicroMessenger|TikTok|BytedanceWebview|musical_ly/i.test(ua)) return "other";
  return null;
}

export const inAppName = (k: InAppKind) => (k === "line" ? "LINE" : k === "instagram" ? "Instagram" : k === "facebook" ? "Facebook" : "アプリ");

// LINE は URL に openExternalBrowser=1 を付けると、Safari・Chrome で開き直してくれる
export function externalBrowserUrl(href: string): string {
  try {
    const u = new URL(href);
    u.searchParams.set("openExternalBrowser", "1");
    return u.toString();
  } catch {
    return href;
  }
}
