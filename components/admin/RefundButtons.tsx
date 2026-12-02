// 📂 components/admin/RefundButtons.tsx
// 📝 役割：参加者リストの「キャンセル者」で、カードでもらった参加費をどうするか決めるボタン（/api/admin/refund・2026-12-02）
"use client";

import React, { useState } from "react";
import { auth } from "@/lib/firebase";

export default function RefundButtons({ eventId, resId, paid }: { eventId: string; resId: string; paid: number }) {
  const [step, setStep] = useState<"" | "full" | "policy" | "none">("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const go = async (mode: "full" | "policy" | "none") => {
    setBusy(true);
    try {
      const res = await fetch("/api/admin/refund", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${await auth.currentUser?.getIdToken()}` }, body: JSON.stringify({ eventId, resId, mode }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "うまくいきませんでした");
      setDone(d.refundAmount > 0 ? `¥${Number(d.refundAmount).toLocaleString()} を返金しました` : "返金しないことにしました");
    } catch (e: any) { setDone(e.message || "うまくいきませんでした"); } finally { setBusy(false); setStep(""); }
  };
  if (done) return <span className="text-xs text-amber-300">{done}</span>;
  if (step) {
    const label = step === "full" ? `全額（¥${paid.toLocaleString()}）を返金` : step === "policy" ? "キャンセル規定どおりに返金" : "返金しない";
    return (
      <span className="flex items-center gap-2 text-xs">
        <span className="text-slate-300">{label}します。返金は取り消せません。</span>
        <button type="button" disabled={busy} onClick={() => go(step)} className="px-2 py-1 rounded bg-red-600 text-white">決める</button>
        <button type="button" disabled={busy} onClick={() => setStep("")} className="px-2 py-1 rounded border border-slate-600">やめる</button>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1.5 text-xs">
      <span className="text-amber-300">カードで払い済み</span>
      <button type="button" onClick={() => setStep("policy")} className="px-2 py-1 rounded border border-slate-600 hover:bg-slate-800">規定どおり返金</button>
      <button type="button" onClick={() => setStep("full")} className="px-2 py-1 rounded border border-slate-600 hover:bg-slate-800">全額返金</button>
      <button type="button" onClick={() => setStep("none")} className="px-2 py-1 rounded border border-slate-600 hover:bg-slate-800">返金しない</button>
    </span>
  );
}
