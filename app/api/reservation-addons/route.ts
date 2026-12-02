// 📂 app/api/reservation-addons/route.ts
// 📝 役割：申込のときに選んだ「追加で選べるもの」（懇親会など）を、その申込に付ける（lib/addons.ts・2026-12-02）
//   申込を作ってから15分以内で、まだ付いていない申込だけ。名前と金額はイベントの記録から決める（画面から来た金額は使わない）
//   カードで払う申込は、このあと /api/stripe/checkout-event が参加費と合わせた金額で決済の画面を作る
import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { eventAddOns, type RsvAddOn } from "@/lib/addons";

const okId = (v: unknown) => typeof v === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(v);

export async function POST(request: Request) {
  let body: any = {};
  try { body = await request.json(); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const { eventId, resId } = body;
  const ids: string[] = Array.isArray(body.ids) ? body.ids.filter((x: unknown) => typeof x === "string").slice(0, 10) : [];
  if (!okId(eventId) || !okId(resId) || ids.length === 0) return NextResponse.json({ ok: false }, { status: 400 });
  try {
    const evSnap = await adminDb.collection("events").doc(eventId).get();
    if (!evSnap.exists) return NextResponse.json({ ok: false }, { status: 404 });
    const choices = eventAddOns(evSnap.data()).filter((a) => a.preorder && ids.includes(a.id));
    if (choices.length === 0) return NextResponse.json({ ok: false }, { status: 400 });
    const ref = evSnap.ref.collection("reservations").doc(resId);
    let done = false;
    await adminDb.runTransaction(async (tx: any) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      const d = snap.data() || {};
      const created = d.createdAt?.toMillis?.() || 0;
      if ((Array.isArray(d.addOns) && d.addOns.length > 0) || !created || Date.now() - created > 15 * 60e3) return;
      const now = new Date().toISOString();
      const addOns: RsvAddOn[] = choices.map((a) => ({ id: a.id, name: a.name, price: a.price, when: "apply", pay: a.price > 0 ? "with_ticket" : "free", at: now }));
      tx.update(ref, { addOns });
      done = true;
    });
    return NextResponse.json({ ok: done });
  } catch (e) {
    console.error("reservation-addons error:", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
