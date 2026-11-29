// 📂 app/api/cron/konbini-reminder/route.ts
// 📝 役割：コンビニ払いの期限が「明日」の申込に、朝9時（日本時間）に「お支払いは明日まで」のメールを送る（まだ払っていない人だけ・1回だけ）
//   （2026-11-29 塙さん：Stripe の催促メールを止めて、絆太郎から主催者の名前で送る）
//   一覧は konbini_pending（webhook が申込の直後に入れる）。期限を過ぎたものは片づける
//   Vercel は CRON_SECRET を「Authorization: Bearer …」で付けて呼ぶ。付いていない呼び出しは断る
//   ?dry=1 で、送らずに「送る相手の数」だけ返す
import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { sendKonbiniMail, type KonbiniInfo } from '@/lib/konbini-mail';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const DAY = 24 * 3600e3;
const JST = 9 * 3600e3;

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const dry = new URL(request.url).searchParams.get('dry') === '1';
  const now = Date.now();
  // 日本時間の「明日」の0時〜24時（世界時で表す）
  const todayJst0 = Math.floor((now + JST) / DAY) * DAY - JST;
  const from = new Date(todayJst0 + DAY);
  const to = new Date(todayJst0 + 2 * DAY);

  const out = { due: 0, sent: 0, skipped: 0, failed: 0, cleaned: 0, dry };
  try {
    const snap = await adminDb.collection('konbini_pending').where('expiresAt', '>=', from).where('expiresAt', '<', to).get();
    for (const d of snap.docs) {
      const p: any = d.data();
      if (p.remindedAt) { out.skipped++; continue; }
      const resRef = adminDb.collection('events').doc(String(p.eventId)).collection('reservations').doc(String(p.reservationId));
      const rData: any = (await resRef.get()).data();
      if (!rData || rData.status !== 'payment_pending' || rData.paymentMethod !== 'konbini') {
        out.skipped++;
        if (!dry) await d.ref.delete();
        continue;
      }
      out.due++;
      if (dry) continue;
      // 先に「送った」を付ける（同時に2回動いても2通にならないように）
      const claimed = await adminDb.runTransaction(async (tx: any) => {
        const cur = await tx.get(d.ref);
        if (!cur.exists || cur.data().remindedAt) return false;
        tx.update(d.ref, { remindedAt: new Date() });
        return true;
      });
      if (!claimed) { out.skipped++; continue; }
      try {
        const eData: any = (await adminDb.collection('events').doc(String(p.eventId)).get()).data() || {};
        const exp = rData.konbiniExpiresAt?.toDate ? rData.konbiniExpiresAt.toDate() : (p.expiresAt?.toDate ? p.expiresAt.toDate() : null);
        const info: KonbiniInfo = {
          voucherUrl: String(rData.konbiniVoucherUrl || ''),
          expiresAt: exp,
          codes: Array.isArray(rData.konbiniCodes) ? rData.konbiniCodes : [],
        };
        await sendKonbiniMail({ kind: 'reminder', tenantId: p.tenantId, eventId: String(p.eventId), eData, rData, amount: Number(rData.konbiniAmount || 0), info });
        await resRef.update({ konbiniReminderSentAt: new Date() });
        out.sent++;
      } catch (e: any) {
        out.failed++;
        console.error('❌ コンビニ払いの催促を送れませんでした:', p.eventId, p.reservationId, e?.message || e);
        await d.ref.update({ remindedAt: null, lastError: String(e?.message || e).slice(0, 200) }).catch(() => {});
      }
    }
    // 期限を過ぎて1日たったものを片づける
    if (!dry) {
      const old = await adminDb.collection('konbini_pending').where('expiresAt', '<', new Date(now - DAY)).limit(200).get();
      for (const d of old.docs) { await d.ref.delete(); out.cleaned++; }
    }
    return NextResponse.json({ success: true, from, to, ...out });
  } catch (e: any) {
    console.error('❌ コンビニ払いの催促に失敗:', e?.message || e);
    return NextResponse.json({ error: e?.message || 'error', ...out }, { status: 500 });
  }
}
