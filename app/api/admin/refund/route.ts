// 📂 app/api/admin/refund/route.ts
// 📝 役割：キャンセルした申込の、カードでもらった参加費を返金する／返金しないと決める（管理者だけ・2026-12-02 塙さん「返金は管理者だけ」）
//   受付（当日キャンセル）では返金しない。参加者リストの「キャンセル者」から、ここを呼ぶ
//   mode: full（全額）／policy（キャンセル規定どおり）／none（返金しない＝キャンセル料として受け取る）
import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { adminDb } from '@/lib/firebase-admin';
import { verifyCaller, assertTenant, authErrorResponse } from '@/lib/admin-auth';
import { refundRateFor } from '@/lib/cancel-policy';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2023-10-16' as any });
const okId = (v: unknown) => typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);

export async function POST(request: Request) {
  try {
    const caller = await verifyCaller(request);
    const body = await request.json().catch(() => ({}));
    const { eventId, resId, mode } = body || {};
    if (!okId(eventId) || !okId(resId) || !['full', 'policy', 'none'].includes(mode)) return NextResponse.json({ error: 'bad request' }, { status: 400 });
    const evSnap = await adminDb.collection('events').doc(eventId).get();
    if (!evSnap.exists) return NextResponse.json({ error: 'イベントが見つかりません' }, { status: 404 });
    const ev: any = evSnap.data();
    assertTenant(caller, ev.tenantId);
    const ref = evSnap.ref.collection('reservations').doc(resId);
    const snap = await ref.get();
    const r: any = snap.data();
    if (!r || r.status !== 'cancelled') return NextResponse.json({ error: 'キャンセルした申込ではありません' }, { status: 400 });
    if (!r.stripeSessionId || r.paymentStatus !== 'paid') return NextResponse.json({ error: 'カードで払い済みの申込ではないか、すでに決めてあります' }, { status: 400 });

    if (mode === 'none') {
      await ref.update({ paymentStatus: 'no_refund', refundAmount: 0, refundDecidedBy: caller.email, refundDecidedAt: new Date() });
      return NextResponse.json({ ok: true, refundAmount: 0 });
    }
    const cs = await stripe.checkout.sessions.retrieve(r.stripeSessionId, { expand: ['payment_intent'] });
    const pi: any = cs.payment_intent;
    const piId = typeof pi === 'string' ? pi : pi?.id;
    const toExpress = !!pi && typeof pi !== 'string' && !!pi.transfer_data?.destination;
    const paid = cs.amount_total || 0;
    const rate = mode === 'full' ? 100 : refundRateFor(ev.cancelPolicy, ev.date);
    const amount = rate === 100 ? paid : Math.floor(paid * rate / 100);
    if (!piId) return NextResponse.json({ error: '決済が見つかりません' }, { status: 400 });
    if (amount <= 0) {
      await ref.update({ paymentStatus: 'no_refund', refundAmount: 0, refundDecidedBy: caller.email, refundDecidedAt: new Date() });
      return NextResponse.json({ ok: true, refundAmount: 0 });
    }
    try {
      const refund = await stripe.refunds.create({ payment_intent: piId, amount, ...(toExpress ? { reverse_transfer: true, refund_application_fee: false } : {}) });
      await ref.update({ paymentStatus: 'refunded', refundAmount: refund.amount || amount, refundedAt: new Date(), refundDecidedBy: caller.email, refundDecidedAt: new Date() });
      return NextResponse.json({ ok: true, refundAmount: refund.amount || amount });
    } catch (e: any) {
      console.error('admin refund error:', e?.message || e);
      await ref.update({ paymentStatus: 'refund_failed', refundDecidedBy: caller.email, refundDecidedAt: new Date() });
      return NextResponse.json({ error: '返金できませんでした。Stripe の画面で確かめてください' }, { status: 502 });
    }
  } catch (e) {
    const r = authErrorResponse(e); if (r) return r;
    console.error('refund route error:', e);
    return NextResponse.json({ error: 'エラーが起きました' }, { status: 500 });
  }
}
