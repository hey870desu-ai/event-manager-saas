// 📂 scripts/check-guide-kb.mjs
// 📝 役割：next build の前に、lib/guide-kb.json が今の使い方のページ（app/guide/page.tsx）から作られたものかを確かめる
//   違えば止める（使い方を直したのに「使い方を聞く」が古い文で答えるのを防ぐ）。作り直し方は scripts/build-guide-kb.mjs
import fs from 'fs';
import crypto from 'crypto';

const src = fs.readFileSync(new URL('../app/guide/page.tsx', import.meta.url));
const now = crypto.createHash('sha256').update(src).digest('hex').slice(0, 16);
let kb = null;
try { kb = JSON.parse(fs.readFileSync(new URL('../lib/guide-kb.json', import.meta.url), 'utf8')); } catch {}
if (!kb || kb.builtFrom !== now) {
  console.error(`lib/guide-kb.json が古い（使い方のページ ${now}・kb ${kb?.builtFrom || 'なし'}）。next start してから node scripts/build-guide-kb.mjs で作り直してください`);
  process.exit(1);
}
console.log(`guide-kb ok（${kb.pages.length} か所）`);
