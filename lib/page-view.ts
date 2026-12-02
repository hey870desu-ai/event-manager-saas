// 📂 lib/page-view.ts
// 📝 役割：イベントのページを「見た数」（events.pageViews）と、入口ごとの見た数（events.pageViewsBySource）を数える
//   （2026-12-02 塙さん「分析をもっと精度高く」）
//   同じ端末から同じ日に何度開いても1回（端末の localStorage に日付を覚える）。イベントのページと申込フォームだけのページで共通
//   管理画面にログインしている人（主催者が自分で確かめた分）は数えない
//   localStorage が使えない端末（プライベートの窓など）は、そのページを開いた1回として数える
//   入口（lib/traffic-source.ts）：見た数はその日に来た入口。申込に付ける入口は「最初に来た入口」を端末に30日覚えておく
//   書き込みは /api/track（サーバー）で行う
"use client";

import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { cleanSourceKey, detectSource } from "@/lib/traffic-source";

const todayJst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const FIRST_TOUCH_DAYS = 30;

const send = (body: Record<string, string>) => {
  try {
    fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true }).catch(() => {});
  } catch {}
};

// 最初に来た入口（申込に付ける）。30日たったら新しく来た入口に入れかえる
function rememberFirstSource(eventId: string, src: string) {
  const key = `bantaro_src_${eventId}`;
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const [s, d] = raw.split("|");
      if (s && d && Date.now() - Date.parse(d) < FIRST_TOUCH_DAYS * 864e5) return;
    }
    localStorage.setItem(key, `${src}|${todayJst()}`);
  } catch {}
}

export function firstSource(eventId: string): string {
  try {
    const raw = localStorage.getItem(`bantaro_src_${eventId}`);
    const s = cleanSourceKey(raw ? raw.split("|")[0] : "");
    if (s) return s;
  } catch {}
  if (typeof window === "undefined") return "unknown";
  return detectSource(location.search, navigator.userAgent, document.referrer);
}

export function countPageView(eventId: string) {
  if (!eventId || typeof window === "undefined") return;
  const src = detectSource(location.search, navigator.userAgent, document.referrer);
  const key = `bantaro_pv_${eventId}`;
  try { if (localStorage.getItem(key) === todayJst()) { rememberFirstSource(eventId, src); return; } } catch {}
  // ログインの状態が分かってから決める（最初の1回だけ）
  const stop = onAuthStateChanged(auth, (user) => {
    stop();
    if (user) return; // 管理者が開いた
    rememberFirstSource(eventId, src);
    try { if (localStorage.getItem(key) === todayJst()) return; localStorage.setItem(key, todayJst()); } catch {}
    send({ t: "view", eventId, source: src });
  });
}

// 申込のあとに、その申込へ入口を付ける（申込の保存のルールは変えずに、サーバーで足す）
export function tagReservationSource(eventId: string, resId: string) {
  if (!eventId || !resId || typeof window === "undefined") return;
  send({ t: "apply", eventId, resId, source: firstSource(eventId) });
}
