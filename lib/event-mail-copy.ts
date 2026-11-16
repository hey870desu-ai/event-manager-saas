// 参加者へのメール（リマインド・お礼など）の「控え」と「テスト送信」
//   送り先は、ログインして送った本人だけ（画面から来たアドレスは使わない）。申込をしなくても受け取れる
//   1人目の方に送る文面の上に、ひとこと（控え・テストのしるし）を足して送る。届いたかの記録（mail_deliveries）には入れない

export const COPY_PREFIX = '【控え】';
export const TEST_PREFIX = '【テスト】';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

// 日本の時刻で「11月16日 21:40」
const jst = (d: Date) => new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);

// メールのいちばん上（<body> のすぐあと）に、ひとことの枠を足す
export function withNote(html: string, lines: string[]): string {
  const box = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:12px 0;">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#fffbeb;border:1px solid #f59e0b;border-radius:4px;">`
    + `<tr><td style="padding:12px 16px;font-family:'Helvetica Neue',Arial,sans-serif;font-size:13px;line-height:1.8;color:#78350f;">${lines.map(esc).join('<br>')}</td></tr>`
    + `</table></td></tr></table>`;
  return /<body[^>]*>/i.test(html) ? html.replace(/<body[^>]*>/i, (m) => m + box) : box + html;
}

// 控えの上に出すひとこと（何人に送ったか・だれに送った文面か）。スマホで途中で折れないよう、1行を短くする
export function copyNote(o: { sent: number; failed: number; sampleName: string; at: Date }): string[] {
  return [
    'これは控えです。',
    `${jst(o.at)} に、${o.sent}名へ送りました。`,
    ...(o.failed ? [`${o.failed}名には送れませんでした（配信履歴で見られます）。`] : []),
    `下は、${o.sampleName || 'お名前のない方'} 様に送った文面です。`,
    'お名前などは、1人ずつ違います。',
  ];
}

// テスト送信の上に出すひとこと（参加者にはまだ送っていない）
export function testNote(sampleName: string): string[] {
  return [
    'これはテスト送信です。',
    '参加者には、まだ送っていません。',
    sampleName ? `宛名は、1人目の${sampleName} 様で入れています。` : '宛名は「〇〇」で入れています。',
  ];
}
