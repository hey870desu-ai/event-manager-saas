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

// 外のブラウザで開き直す（2026-12-04 塙さん「開くを押しても開かない」＝LINE の中のページから openExternalBrowser=1 へ移っても外に出なかった）
//   iPhone：x-safari-https://…（iOS 17 から。アプリの中のブラウザからも Safari を呼べる）
//   Android：intent://…（Chrome を指定して開く）
//   ほか：LINE の印を付けた URL へ
export function openInExternalBrowser(href: string = typeof window !== "undefined" ? window.location.href : ""): void {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  const url = externalBrowserUrl(href);
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && typeof navigator !== "undefined" && navigator.maxTouchPoints > 1)) {
    window.location.href = "x-safari-" + url;
  } else if (/Android/i.test(ua)) {
    const u = new URL(url);
    window.location.href = `intent://${u.host}${u.pathname}${u.search}${u.hash}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;end`;
  } else {
    window.location.href = url;
  }
}
