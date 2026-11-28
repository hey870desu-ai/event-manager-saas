// 📂 scripts/build-guide-kb.mjs
// 📝 役割：使い方のページ（/guide）の文を、管理画面の「使い方を聞く」（app/api/admin/ask-guide）が読む lib/guide-kb.json にする
//   使い方：手元で next build → next start（ポート 3123 など）してから
//     node scripts/build-guide-kb.mjs http://localhost:3123
//   ページの id（節・機能・よくある質問）ごとに、見出し・本文・写真の説明を切り出す
//   builtFrom に app/guide/page.tsx の指紋を入れる。page.tsx を直して作り直さないと、next build の前の確かめ（scripts/check-guide-kb.mjs）で止まる
import fs from 'fs';
import crypto from 'crypto';

const base = (process.argv[2] || 'http://localhost:3123').replace(/\/$/, '');
const html = await (await fetch(`${base}/guide`)).text();

const decode = (s) => s
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#x27;|&#39;/g, "'").replace(/&amp;/g, '&');
const textOf = (h) => decode(h
  .replace(/<img[^>]*alt="([^"]+)"[^>]*>/g, '（写真：$1）')
  .replace(/<(br|\/p|\/h[1-6]|\/li|\/dd|\/dt|\/div)[^>]*>/g, '\n')
  .replace(/<[^>]+>/g, ''))
  .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');

// 本文（main）だけ。もくじ・スクリプト・図は外す
let main = (html.match(/<main[\s\S]*?<\/main>/) || [''])[0];
main = main.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '')
  .replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<nav aria-label="もくじ"[\s\S]*?<\/nav>/, '');

// id の付いた節（section）と機能・質問（div）の始まりで切る
const marks = [...main.matchAll(/<(section|div) id="([a-z0-9-]+)"/g)].map((m) => ({ id: m[2], at: m.index }));
if (marks.length < 20) { console.error(`id の数が少ない（${marks.length}）。/guide が読めていない`); process.exit(1); }
const intro = textOf(main.slice(0, marks[0].at));
const pages = [{ id: '', title: 'はじめに', text: intro }];
for (const [i, m] of marks.entries()) {
  const chunk = main.slice(m.at, i + 1 < marks.length ? marks[i + 1].at : main.length);
  const title = textOf((chunk.match(/<h[23][^>]*>([\s\S]*?)<\/h[23]>/) || ['', ''])[1]);
  const text = textOf(chunk);
  if (text) pages.push({ id: m.id, title, text });
}

const src = fs.readFileSync(new URL('../app/guide/page.tsx', import.meta.url));
const builtFrom = crypto.createHash('sha256').update(src).digest('hex').slice(0, 16);
const out = { builtFrom, builtAt: new Date().toISOString(), pages };
fs.writeFileSync(new URL('../lib/guide-kb.json', import.meta.url), JSON.stringify(out, null, 1) + '\n');
const chars = pages.reduce((n, p) => n + p.text.length, 0);
console.log(`lib/guide-kb.json：${pages.length} か所・${chars} 字・builtFrom ${builtFrom}`);
