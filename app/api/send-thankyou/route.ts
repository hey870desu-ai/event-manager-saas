import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase-admin';
import { sendEmail } from '@/lib/mailer';
import { verifyCaller, assertTenant, authErrorResponse } from '@/lib/admin-auth';
import { buildDeliveries, saveDeliveries, itemFromSend, itemFromError, type DeliveryItem } from '@/lib/mail-delivery';
import { givenReplyTo, fallbackReplyTo, NO_REPLY_ADDRESS } from '@/lib/reply-to';
import { COPY_PREFIX, TEST_PREFIX, withNote, copyNote, testNote } from '@/lib/event-mail-copy';

// 申込者が入れた名前を HTML に入れるときの置き換え
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

// 📅 カレンダーURL生成（既存機能を完全維持）
function createGoogleCalendarUrl(title: string, dateStr: string, timeStr: string, details: string) {
  try {
    const cleanDate = dateStr.replace(/-/g, ''); 
    const startTimeRaw = timeStr ? timeStr.split('-')[0].trim() : "13:00";
    const endTimeRaw = timeStr && timeStr.includes('-') ? timeStr.split('-')[1].trim() : "";
    const toTimeCode = (t: string) => { const [hh, mm] = t.split(':'); return `${hh.padStart(2, '0')}${mm.padStart(2, '0')}00`; };
    const startDateTime = `${cleanDate}T${toTimeCode(startTimeRaw)}`;
    let endDateTime = "";
    if (endTimeRaw) { endDateTime = `${cleanDate}T${toTimeCode(endTimeRaw)}`; } 
    else { const [hh, mm] = startTimeRaw.split(':'); const endHour = (parseInt(hh) + 2).toString().padStart(2, '0'); endDateTime = `${cleanDate}T${endHour}${mm}00`; }
    const params = new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${startDateTime}/${endDateTime}`, details: details, ctz: 'Asia/Tokyo' });
    return `https://www.google.com/calendar/render?${params.toString()}`;
  } catch (e) { return "https://calendar.google.com/"; }
}

export async function POST(request: Request) {
  try {
    // ログインした管理者だけ。イベント・テナント・宛先は記録から決め、画面から来た宛先・差出人名・返信先は使わない
    const caller = await verifyCaller(request);
    const body = await request.json();
    const { subject, body: baseBody, scheduledAt, eventId } = body;
    const test = body.test === true;          // 自分にテスト送信：ログインしている本人へ1通だけ（参加者には送らない・履歴にも残さない）
    const copyToMe = body.copyToMe === true;  // 控えを自分にも送る：参加者へ送るとき、同じメールを本人へも1通
    if (typeof eventId !== 'string' || !eventId || eventId.includes('/')) {
      return NextResponse.json({ success: false, error: 'イベントが指定されていません' }, { status: 400 });
    }
    if (!subject || !baseBody) return NextResponse.json({ success: false, error: '件名と本文を入力してください' }, { status: 400 });
    const eventSnap = await adminDb.collection('events').doc(eventId).get();
    if (!eventSnap.exists) return NextResponse.json({ success: false, error: 'イベントが見つかりません' }, { status: 404 });
    const ev: any = eventSnap.data();
    const tenantId = assertTenant(caller, ev.tenantId);

    // 宛先はこのイベントの申込者だけ（名前とメールアドレスは申込の記録のもの）
    const resSnap = await eventSnap.ref.collection('reservations').get();
    const byId = new Map<string, any>(resSnap.docs.map((d: any) => [d.id, d.data()]));
    const recipients: { name: string; email: string; id: string }[] = [];
    for (const r of Array.isArray(body.recipients) ? body.recipients : []) {
      const id = String(r?.id || '');
      const rec = byId.get(id);
      if (!rec) return NextResponse.json({ success: false, error: 'このイベントの申込者でない宛先が含まれています' }, { status: 400 });
      const email = String(rec.email || '').trim();
      if (email && !recipients.some(x => x.id === id)) recipients.push({ name: String(rec.name || ''), email, id });
    }
    if (recipients.length === 0 && !test) return NextResponse.json({ success: false, error: '送る相手がいません' }, { status: 400 });

    const eventTitle = ev.title || '';
    const eventDate = ev.date || '';
    const venueName = ev.venueName || '詳細は本文をご確認ください';
    const contactEmail = ev.contactEmail || '';

    // 事後アンケートのURL（本文に {survey} があれば回答ボタンに置換）
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://www.event-manager.app';
    // アンケートページは eventId だけで解決するため、tenantId 欠落時も 'default' で有効なURLになる
    const surveyUrl = eventId
      ? `${baseUrl}/t/${tenantId || 'default'}/e/${eventId}/survey`
      : '';
    const surveyHtml = surveyUrl ? `
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin: 30px 0;">
<tr><td align="center">
<a href="${surveyUrl}" target="_blank" style="display: inline-block; background: #3b82f6; color: #ffffff; padding: 14px 36px; border-radius: 8px; text-decoration: none; font-weight: bold; font-size: 15px;">アンケートに回答する</a>
<p style="margin: 12px 0 0; font-size: 11px; color: #94a3b8;">ボタンが押せない場合は次のURLをご利用ください<br>${surveyUrl}</p>
</td></tr>
</table>` : '';
    // {survey} を全受信者共通で置換（予約配信・即時配信どちらにも反映）
    const bodyWithSurvey = String(baseBody || '').replace(/\{survey\}/g, surveyHtml);

    // 🏆 差出人名はテナントの記録（orgName → name）から決める（画面から来た名前は使わない）。
    //    以前は未指定時に "CARE DESIGN WORKS" 固定へ落ちており、全テナントのメールが
    //    その名前で送られてしまっていた（マルチテナント事故）ため、特定テナント名の固定を廃止。
    let resolvedName = "";
    try {
      const tSnap = await adminDb.collection('tenants').doc(tenantId).get();
      if (tSnap.exists) { const td: any = tSnap.data(); resolvedName = (td.orgName || td.name || "").trim(); }
    } catch (e) { console.warn('差出人テナント名の解決に失敗:', e); }
    const rawName = resolvedName || "イベント事務局";
    const cleanName = (rawName.replace(/[\s　]*事務局$/, "").trim()) || "イベント事務局"; // 「事務局」のダブり掃除

    const senderForInbox = cleanName;                // 差出人：テナントの実名
    const headerForEmail = `${cleanName} 事務局`;      // ヘッダー：〇〇 事務局

    // 返信先：イベントの問い合わせ先 → 送った人（ログインした本人）。info@event-manager.app は受け取れないので使わない
    const replyTo = givenReplyTo(contactEmail, caller.email) || await fallbackReplyTo(tenantId, eventId) || NO_REPLY_ADDRESS;

    const from = `"${senderForInbox}" <info@event-manager.app>`;

    // 1人分の文面（宛名・QR・カレンダー）。参加者へ送るメールも、テスト送信と控えも、これで作る
    const calendarUrl = createGoogleCalendarUrl(`【${headerForEmail}】${eventTitle}`, eventDate || "", "13:00", venueName || "");
    const buildHtml = (recipient: { name: string; email: string; id: string }) => {
      let personalBody = bodyWithSurvey;

      // 1. 本文置換
      personalBody = personalBody.replace(/{email}/g, recipient.email);
      if (personalBody.includes("参加者各位")) {
        personalBody = personalBody.replace(/参加者各位/g, `${esc(recipient.name)} 様`);
      } else {
        personalBody = `${esc(recipient.name)} 様\n\n${personalBody}`;
      }

      // 2. 🏆 【QRデザイン修正】メールソフトで崩れない「Table固定デザイン」だっぺ！
      if (recipient.id && personalBody.includes("{qr}")) {
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${recipient.id}&bgcolor=ffffff`;
        const qrHtml = `
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin: 35px 0;">
            <tr>
              <td align="center">
                <table role="presentation" width="280" cellspacing="0" cellpadding="0" border="0" style="background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 20px; box-shadow: 0 10px 15px -3px rgba(0,0,0,0.08);">
                  <tr>
                    <td align="center" style="padding: 30px;">
                      <div style="font-size: 11px; font-weight: 800; color: #3b82f6; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 15px;">Check-in Pass</div>
                      <img src="${qrUrl}" width="160" height="160" style="display: block; border: 1px solid #f1f5f9; border-radius: 12px;" />
                      <p style="margin: 15px 0 0; font-size: 10px; color: #94a3b8; font-family: monospace;">ID: ${recipient.id}</p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        `;
        personalBody = personalBody.replace(/{qr}/g, qrHtml);
      } else {
        personalBody = personalBody.replace(/{qr}/g, "");
      }
      // 改行を<br>に変換（メールクライアントのwhite-space非対応対策）
      personalBody = personalBody.replace(/\n/g, '<br>');

      const showEventCard = venueName && venueName !== "―" && venueName !== "オンライン";

      const htmlContent = `<!DOCTYPE html>
<html lang="ja" xmlns="http://www.w3.org/1999/xhtml">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta http-equiv="X-UA-Compatible" content="IE=edge"><meta name="x-apple-disable-message-reformatting"><style>body,table,td{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;}table,td{mso-table-lspace:0pt;mso-table-rspace:0pt;}</style></head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:'Helvetica Neue',Arial,sans-serif;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f8fafc;">
  <tr>
    <td align="center" style="padding:0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
        <tr>
          <td style="background-color:#1e293b;padding:15px 5px;text-align:center;border-bottom:4px solid #3b82f6;">
            <span style="color:#ffffff;font-size:16px;font-weight:bold;letter-spacing:1px;">${headerForEmail}</span>
          </td>
        </tr>
        <tr>
          <td style="padding:15px 5px;">
            <div style="font-size:11px;line-height:1.8;color:#334155;word-break:break-word;overflow-wrap:break-word;">${personalBody}</div>
            ${showEventCard ? `
              <div style="background-color:#f1f5f9;border-radius:8px;padding:20px;margin-top:30px;">
                <div style="border-left:4px solid #3b82f6;padding-left:15px;">
                  <div style="font-size:11px;color:#64748b;font-weight:700;margin-bottom:4px;">イベント名</div>
                  <div style="font-size:15px;font-weight:700;color:#0f172a;margin-bottom:12px;">${eventTitle}</div>
                  <div style="font-size:11px;color:#64748b;font-weight:700;margin-bottom:4px;">開催日</div>
                  <div style="font-size:15px;font-weight:700;color:#0f172a;">${eventDate}</div>
                  <a href="${calendarUrl}" target="_blank" style="color:#0284c7;font-size:12px;font-weight:bold;text-decoration:none;">📅 Googleカレンダーに追加</a>
                </div>
              </div>
            ` : ''}
          </td>
        </tr>
        <tr>
          <td style="background-color:#f8fafc;color:#94a3b8;padding:15px 5px;text-align:center;font-size:10px;border-top:1px solid #e2e8f0;">
            © ${new Date().getFullYear()} ${headerForEmail} All rights reserved.
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body></html>`;
      return htmlContent;
    };

    // 🧪 自分にテスト送信：いま1通だけ（予約の日時が入っていても）。宛名は1人目の方・参加者がいなければ「〇〇」
    if (test) {
      if (!caller.email) return NextResponse.json({ success: false, error: 'ログインしているメールアドレスが分かりません' }, { status: 400 });
      const sample = recipients[0];
      await sendEmail({
        from,
        to: caller.email,
        subject: `${TEST_PREFIX}${subject}`,
        replyTo,
        html: withNote(buildHtml(sample || { name: '〇〇', email: caller.email, id: '' }), testNote(sample?.name || '')),
      });
      return NextResponse.json({ success: true, test: true, to: caller.email, sampleName: sample?.name || '' });
    }

    // 控えの送り先は、ログインして送った本人（画面から来たアドレスは使わない）
    const copyTo: string | null = copyToMe && caller.email ? caller.email : null;

    // 🅰️ 予約配信ロジック（返信先と控えの送り先も予約のときに決めて残す）
    if (scheduledAt) {
      await adminDb.collection('mail_queue').add({
        tenantId: tenantId || null, eventId: eventId || null,  // ★テナント分離用（配信履歴の絞り込みに必須）
        recipients, subject, body: bodyWithSurvey, senderName: headerForEmail, tenantName: senderForInbox,
        eventTitle: eventTitle || null, eventDate: eventDate || null, venueName: venueName || null,
        replyTo, copyTo,
        scheduledAt: new Date(scheduledAt), status: 'pending', createdAt: new Date(),
      });
      return NextResponse.json({ success: true, message: 'Reservation saved', replyTo, copyTo });
    }

    // 🅱️ 即時配信ロジック
    const items: DeliveryItem[] = [];
    let firstHtml = '';

    for (const recipient of recipients) {
      const htmlContent = buildHtml(recipient);
      if (!firstHtml) firstHtml = htmlContent;

      // 1通ずつ送った結果を残す（途中の1通が送れなくても、残りの人には送る）
      try {
        const sent = await sendEmail({
          from,
          to: recipient.email,
          subject: subject,
          replyTo,
          html: htmlContent,
        });
        items.push(itemFromSend(recipient, sent));
      } catch (e) {
        console.error('お礼メールの送信エラー:', (e as any)?.message || e);
        items.push(itemFromError(recipient, e));
      }

      await new Promise(resolve => setTimeout(resolve, 700));
    }
    const successCount = items.filter(i => !i.error).length;
    const errorCount = items.length - successCount;

    // 📥 送信履歴として保存：即時送信も配信履歴(mail_queue)に残す（予約配信と同じ形・status='sent'）
    //    ※これが無かったため「今すぐ送信」したお礼・リマインドは履歴に出ていなかった
    //    1通ずつの記録（相手のサーバーに届いたか）は履歴を書いてから残す
    try {
      const histRef = adminDb.collection('mail_queue').doc();
      const built = buildDeliveries({ tenantId: tenantId || null, source: 'mail_queue', sourceId: histRef.id, items, replyTo });
      await histRef.set({
        tenantId: tenantId || null, eventId: eventId || null,
        recipients, subject, body: bodyWithSurvey, senderName: headerForEmail, tenantName: senderForInbox,
        eventTitle: eventTitle || null, eventDate: eventDate || null, venueName: venueName || null,
        replyTo, copyTo, result: { success: successCount, failed: errorCount }, delivery: built.summary,
        status: 'sent', sentAt: new Date(), createdAt: new Date(),
      });
      await saveDeliveries(built);
    } catch (e) {
      console.warn('mail_queue(sent) 記録に失敗（メール送信自体は成功しています）:', e);
    }

    if (successCount === 0) {
      return NextResponse.json({ success: false, successCount, errorCount, error: 'メールを送れませんでした（だれにも届いていません）' }, { status: 502 });
    }

    // 📨 控え：送った本人へ1通（1人目の方に送った文面の上に「控え」のしるし）。送れなくても参加者への送信は済んでいる
    //    （前はここで、問い合わせ先へ「【新規申込】…新しい参加者だぞい！」を送っていた＝申込ではないのに申込の知らせ）
    let copySent: string | null = null;
    if (copyTo) {
      try {
        await sendEmail({
          from,
          to: copyTo,
          subject: `${COPY_PREFIX}${subject}`,
          replyTo,
          html: withNote(firstHtml, copyNote({ sent: successCount, failed: errorCount, sampleName: recipients[0].name, at: new Date() })),
        });
        copySent = copyTo;
      } catch (e) {
        console.warn('控えを送れませんでした（参加者への送信は済んでいます）:', (e as any)?.message || e);
      }
    }

    return NextResponse.json({ success: true, successCount, errorCount, replyTo, copyTo: copySent });
  } catch (error: any) {
    const denied = authErrorResponse(error);
    if (denied) return denied;
    console.error('Email Send Error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}