// 📂 lib/konbini-mail.ts
// 📝 役割：コンビニ払いの「お支払いのご案内」（申込の直後）と「お支払いは明日まで」（期限の前の日の朝9時）のメール
//   （2026-11-29 塙さん：Stripe の催促メールは送り主が「イベントシステム絆太郎」、研修名が途中で切れ、問い合わせ先がはなひろになる
//    → Stripe のコンビニのメールを止めて、絆太郎から主催者の名前で送る。色は Stripe の紫）
//   差出人は主催者の名前 <info@event-manager.app>、返信先はイベントの問い合わせ先 → 会社（lib/reply-to）
//   支払いコードと確認番号は Stripe の konbini_display_details から（申込の記録にも残し、前の日の催促で使う）
import { Resend } from 'resend';
import { isScheduleLater, SCHEDULE_LATER_TEXT } from '@/lib/event-schedule';
import { adminDb } from '@/lib/firebase-admin';
import { givenReplyTo, fallbackReplyTo, NO_REPLY_ADDRESS } from '@/lib/reply-to';

const resend = new Resend(process.env.RESEND_API_KEY);
const PURPLE = '#635BFF';

export type KonbiniCode = { stores: string[]; paymentCode: string; confirmationNumber: string };
export type KonbiniInfo = { voucherUrl: string; expiresAt: Date | null; codes: KonbiniCode[] };

const STORE_NAMES: [string, string][] = [
  ['familymart', 'ファミリーマート'],
  ['lawson', 'ローソン'],
  ['ministop', 'ミニストップ'],
  ['seicomart', 'セイコーマート'],
];

// PaymentIntent の next_action から、払い方のページ・期限・お店ごとの番号を取り出す（同じ番号のお店はまとめる）
export function konbiniInfoFrom(nextAction: any): KonbiniInfo {
  const k = nextAction?.konbini_display_details;
  const voucherUrl = /^https:\/\//.test(k?.hosted_voucher_url || '') ? k.hosted_voucher_url : '';
  const expiresAt = k?.expires_at ? new Date(k.expires_at * 1000) : null;
  const codes: KonbiniCode[] = [];
  for (const [key, label] of STORE_NAMES) {
    const s = k?.stores?.[key];
    const paymentCode = String(s?.payment_code || '');
    if (!paymentCode) continue;
    const confirmationNumber = String(s?.confirmation_number || '');
    const same = codes.find((c) => c.paymentCode === paymentCode && c.confirmationNumber === confirmationNumber);
    if (same) same.stores.push(label);
    else codes.push({ stores: [label], paymentCode, confirmationNumber });
  }
  return { voucherUrl, expiresAt, codes };
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const WEEK = '日月火水木金土';
const wareki = (y: number) => (y >= 2019 ? `令和${y - 2018 === 1 ? '元' : y - 2018}年` : `${y}年`);

// 期限（世界時の Date）→「令和8年12月2日（水）23:59」
export function jstDeadline(d: Date) {
  const j = new Date(d.getTime() + 9 * 3600e3);
  return `${wareki(j.getUTCFullYear())}${j.getUTCMonth() + 1}月${j.getUTCDate()}日（${WEEK[j.getUTCDay()]}）${String(j.getUTCHours()).padStart(2, '0')}:${String(j.getUTCMinutes()).padStart(2, '0')}`;
}

// イベントの日付（"2026-12-12"）と時刻 →「令和8年12月12日（土）13:30〜16:30」
function eventWhen(e: any) {
  if (isScheduleLater(e)) return SCHEDULE_LATER_TEXT;
  const m = String(e?.date || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return '';
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  const time = e?.startTime ? ` ${e.startTime}${e.endTime ? `〜${e.endTime}` : ''}` : '';
  return `${wareki(+m[1])}${+m[2]}月${+m[3]}日（${WEEK[d.getUTCDay()]}）${time}`;
}

const row = (k: string, v: string, style = '') =>
  v ? `<tr><td style="background:#f3f1ee;color:#6b7076;font-size:13px;padding:7px 12px;border-top:1px solid #ddd8d3;width:7em;white-space:nowrap;vertical-align:top;">${k}</td><td style="padding:7px 12px;border-top:1px solid #ddd8d3;${style}">${v}</td></tr>` : '';

function codesBlock(codes: KonbiniCode[]) {
  if (!codes.length) return '';
  const one = (c: KonbiniCode) => `
    <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr>
      <td style="padding:0 28px 0 0;vertical-align:top;"><div style="color:#6b7076;font-size:12px;">支払いコード</div><div style="font-size:20px;font-weight:bold;letter-spacing:.06em;">${esc(c.paymentCode)}</div></td>
      ${c.confirmationNumber ? `<td style="vertical-align:top;"><div style="color:#6b7076;font-size:12px;">確認番号</div><div style="font-size:20px;font-weight:bold;letter-spacing:.06em;">${esc(c.confirmationNumber)}</div></td>` : ''}
    </tr></table>
    <div style="color:#6b7076;font-size:12px;margin-top:6px;">${c.stores.map(esc).join('・')}</div>`;
  return `<div style="background:#f3f1ee;border-radius:4px;padding:12px 14px;margin:14px 0;">${codes.map(one).join('<div style="border-top:1px solid #ddd8d3;margin:10px 0;"></div>')}</div>`;
}

export type KonbiniMailInput = {
  kind: 'guide' | 'reminder';
  tenantId?: string | null;
  eventId: string;
  eData: any;
  rData: any;
  amount: number;
  info: KonbiniInfo;
};

// 主催者の名前（差出人と帯）。無ければ「イベント事務局」
async function orgNameOf(tenantId?: string | null) {
  if (!tenantId) return 'イベント事務局';
  const t: any = (await adminDb.collection('tenants').doc(String(tenantId)).get()).data() || {};
  return String(t.orgName || t.name || 'イベント事務局');
}

export function buildKonbiniMail(p: KonbiniMailInput & { orgName: string }) {
  const { kind, eData, rData, amount, info, orgName } = p;
  const title = String(eData?.title || 'イベント');
  const name = esc(rData?.name || 'お客');
  const deadline = info.expiresAt ? jstDeadline(info.expiresAt) : '';
  const when = esc(eventWhen(eData));
  const venue = esc(eData?.venueName || eData?.location || '');
  const yen = amount > 0 ? `${amount.toLocaleString()}円` : '';
  const contactName = esc(eData?.contactName || orgName);
  const contactLines = [contactName, esc(eData?.contactEmail || ''), esc(eData?.contactPhone || '')].filter(Boolean).join('<br>');

  const subject = kind === 'guide' ? `【お支払いのご案内】${title}` : `【お支払いは明日まで】${title}`;
  const lead = kind === 'guide'
    ? 'お申し込みありがとうございます。コンビニでのお支払いをお待ちしています。'
    : '参加費のお支払いの期限が、明日です。お近くのコンビニでお支払いください。';
  const rows = kind === 'guide'
    ? row(isScheduleLater(eData) ? '日程' : '日時', when) + row('会場', venue) + row('チケット', esc(rData?.selectedTicket || '')) + row('参加費', esc(yen), 'font-weight:bold;') + row('お支払い期限', esc(deadline), `color:${PURPLE};font-weight:bold;`)
    : row('参加費', esc(yen), 'font-weight:bold;') + row('お支払い期限', esc(deadline), `color:${PURPLE};font-weight:bold;`) + row(isScheduleLater(eData) ? '日程' : '日時', when);
  const after = kind === 'guide'
    ? '期限までにお支払いがないと、お申し込みは取り消しになります。お支払いが確認できたら、受付のメールをお送りします。'
    : '期限を過ぎると、お申し込みは自動で取り消しになります。すでにお支払いの場合は、このメールへの対応はいりません。';

  const html = `<div style="font-family:'Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans JP',Meiryo,sans-serif;color:#2f3437;font-size:15px;line-height:1.8;max-width:560px;margin:0 auto;">
  <div style="background:${PURPLE};color:#ffffff;border-radius:4px;padding:14px 16px;">
    <div style="font-size:12px;">${esc(orgName)}</div>
    <div style="font-size:17px;font-weight:bold;line-height:1.5;margin-top:2px;">${esc(title)}</div>
  </div>
  <p style="margin:14px 0;">${name} 様<br>${lead}</p>
  <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;border:1px solid #ddd8d3;border-top:0;font-size:14px;">${rows}</table>
  ${codesBlock(info.codes)}
  ${info.voucherUrl ? `<a href="${esc(info.voucherUrl)}" style="display:block;text-align:center;background:${PURPLE};color:#ffffff;text-decoration:none;font-weight:bold;padding:12px;border-radius:4px;margin:16px 0 6px;">お店ごとの払い方を見る</a>` : ''}
  <p style="margin:14px 0;">${after}</p>
  <div style="border-top:1px solid #ddd8d3;margin-top:18px;padding-top:12px;font-size:13px;">お問い合わせ：${contactLines}<br>このメールに返信すると、主催者に届きます。</div>
  <div style="color:#6b7076;font-size:12px;margin-top:12px;">このメールは、イベントの申込システム「絆太郎」から送っています。</div>
</div>`;
  return { subject, html };
}

// 送る（失敗したら投げる＝呼んだ側で記録する）
export async function sendKonbiniMail(p: KonbiniMailInput) {
  const to = String(p.rData?.email || '').trim();
  if (!to) return { skipped: 'no-email' as const };
  const orgName = await orgNameOf(p.tenantId);
  const { subject, html } = buildKonbiniMail({ ...p, orgName });
  const replyTo = givenReplyTo(p.eData?.contactEmail) || await fallbackReplyTo(p.tenantId, p.eventId) || NO_REPLY_ADDRESS;
  const from = orgName.replace(/["\r\n]/g, '');
  const r: any = await resend.emails.send({ from: `"${from}" <info@event-manager.app>`, to: [to], replyTo, subject, html });
  if (r?.error) throw new Error(r.error.message || 'resend error');
  return { id: r?.data?.id || null };
}
