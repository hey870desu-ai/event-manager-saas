// 📂 lib/page-view.ts
// 📝 役割：イベントのページを「見た数」（events.pageViews）を数える（2026-12-02 塙さん「分析をもっと精度高く」）
//   同じ端末から同じ日に何度開いても1回（端末の localStorage に日付を覚える）。イベントのページと申込フォームだけのページで共通（どちらを見ても1日1回）
//   管理画面にログインしている人（主催者が自分で確かめた分）は数えない
//   localStorage が使えない端末（プライベートの窓など）は、そのページを開いた1回として数える
"use client";

import { doc, increment, updateDoc } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "@/lib/firebase";

const todayJst = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

export function countPageView(eventId: string) {
  if (!eventId || typeof window === "undefined") return;
  const key = `bantaro_pv_${eventId}`;
  try { if (localStorage.getItem(key) === todayJst()) return; } catch {}
  // ログインの状態が分かってから決める（最初の1回だけ）
  const stop = onAuthStateChanged(auth, async (user) => {
    stop();
    if (user) return; // 管理者が開いた
    try { if (localStorage.getItem(key) === todayJst()) return; localStorage.setItem(key, todayJst()); } catch {}
    try { await updateDoc(doc(db, "events", eventId), { pageViews: increment(1) }); } catch (e) { console.error("PV count error:", e); }
  });
}
