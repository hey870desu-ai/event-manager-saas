// 名刺の四つ角の見つけ方の試験（node 24 が .ts をそのまま読む）
//   使い方：node scripts/test-card-detect.mjs <絵のフォルダ>（tools/make-cards.py で作った .rgba と meta.json）
import fs from 'fs';
import { detectCard, outputSize, warpCard } from '../lib/card-detect.ts';

const dir = process.argv[2];
const meta = JSON.parse(fs.readFileSync(`${dir}/meta.json`, 'utf8'));
let ok = 0, ng = 0;
for (const [name, m] of Object.entries(meta)) {
  const data = new Uint8ClampedArray(fs.readFileSync(`${dir}/${name}.rgba`));
  // 画面では長い辺 320 に縮めて探す＝同じにする
  const s = 320 / Math.max(m.w, m.h);
  const sw = Math.round(m.w * s), sh = Math.round(m.h * s);
  const small = new Uint8ClampedArray(sw * sh * 4);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
    const sx = Math.min(m.w - 1, Math.floor(x / s)), sy = Math.min(m.h - 1, Math.floor(y / s));
    for (let c = 0; c < 4; c++) small[(y * sw + x) * 4 + c] = data[(sy * m.w + sx) * 4 + c];
  }
  const t0 = performance.now();
  const d = detectCard({ data: small, width: sw, height: sh, channels: 4 });
  const ms = (performance.now() - t0).toFixed(1);
  let verdict, detail = '';
  if (!m.corners) {
    verdict = d ? 'NG（無いのに見つけた）' : 'OK（無い）';
  } else if (!d) {
    verdict = 'NG（見つからない）';
  } else {
    const q = d.quad.map((p) => ({ x: p.x / s, y: p.y / s }));
    // 正解の角のうち一番近いものとの距離（並びの違いは気にしない）
    const err = Math.max(...m.corners.map(([cx, cy]) => Math.min(...q.map((p) => Math.hypot(p.x - cx, p.y - cy)))));
    const rel = err / Math.hypot(m.w, m.h);
    verdict = rel < 0.03 ? 'OK' : 'NG（角がずれる）';
    detail = `ずれ ${(rel * 100).toFixed(1)}%・fit ${d.fit.toFixed(2)}・広さ ${(d.coverage * 100).toFixed(0)}%`;
    if (rel < 0.03) {
      const { w, h } = outputSize(q, 600);
      const out = warpCard({ data, width: m.w, height: m.h }, q, w, h);
      fs.writeFileSync(`${dir}/${name}.warp.rgba`, out); fs.writeFileSync(`${dir}/${name}.warp.json`, JSON.stringify({ w, h }));
    }
  }
  const expectNg = name === 'white-on-white';
  if (verdict.startsWith('OK')) ok++; else if (!expectNg) ng++;
  console.log(`${verdict.startsWith('OK') ? '✓' : expectNg ? '△' : '✗'} ${name.padEnd(16)} ${verdict} ${detail} ${ms}ms`);
}
console.log(`OK ${ok}・NG ${ng}（白い机に白い名刺は △＝見つからなくてもよい）`);
process.exit(ng ? 1 : 0);
