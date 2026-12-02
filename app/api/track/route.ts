// 📂 app/api/track/route.ts
// 📝 役割：イベントのページの「見た数」と「入口」を数える（lib/page-view.ts から呼ぶ・2026-12-02 塙さん「分析をもっと精度高く」）
//   t=view  ：events.pageViews と events.pageViewsBySource.{入口} を1ずつ増やす（公開中・受付終了のイベントだけ）
//   t=apply ：申込（reservations）に source を付ける。作ってから15分以内で、まだ入口が付いていない申込だけ
//   名前やメールアドレスは受け取らない・返さない
import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
import { cleanSourceKey } from "@/lib/traffic-source";

const okId = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v);

export async function POST(request: Request) {
  let body: Record<string, unknown> = {};
  try { body = await request.json(); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const { t, eventId, resId } = body;
  const source = cleanSourceKey(body.source) || "unknown";
  if (!okId(eventId)) return NextResponse.json({ ok: false }, { status: 400 });
  try {
    const evRef = adminDb.collection("events").doc(eventId as string);
    if (t === "view") {
      const ev = await evRef.get();
      const st = ev.exists ? ev.data()?.status : "";
      if (!ev.exists || st === "draft") return NextResponse.json({ ok: false }, { status: 404 });
      await evRef.update({ pageViews: FieldValue.increment(1), [`pageViewsBySource.${source}`]: FieldValue.increment(1) });
      return NextResponse.json({ ok: true });
    }
    if (t === "apply" && okId(resId)) {
      const ref = evRef.collection("reservations").doc(resId as string);
      await adminDb.runTransaction(async (tx: any) => {
        const snap = await tx.get(ref);
        if (!snap.exists) return;
        const d = snap.data() || {};
        const created = d.createdAt?.toMillis?.() || 0;
        if (d.source || !created || Date.now() - created > 15 * 60e3) return;
        tx.update(ref, { source });
      });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ ok: false }, { status: 400 });
  } catch (e) {
    console.error("track error:", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
