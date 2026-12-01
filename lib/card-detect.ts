// 📂 lib/card-detect.ts
// 📝 役割：カメラの1コマから名刺の四つ角を見つける・名刺をまっすぐに切り出す（2026-12-01 塙さん「4つ角のフレームが名刺に合わせて自動でスキャン」）
//   重い画像の部品（OpenCV など 10MB 近い）は使わず、ここで計算する（小さく縮めた絵で 1回 数ミリ秒）
//   手順：白黒にする → ぼかす → 明るさの変わり目（輪郭）を拾う → つながった輪郭ごとに外側を包む形を作る → 4つ角に近いものを選ぶ
//   見つけにくいのは「白い机に白い名刺」のように背景と名刺の色が近いとき（画面に「暗い色の机の上で」と出す）
//   画面のない計算だけなので、node の試験（scripts/test-card-detect.mjs）でも動かせる

export type Pt = { x: number; y: number };
export type Quad = [Pt, Pt, Pt, Pt]; // 左上・右上・右下・左下
export type Gray = { data: Uint8ClampedArray | Uint8Array; width: number; height: number; channels: 1 | 4 };

// RGBA（または白黒）→ 白黒（0〜255）
function toGray(img: Gray): Float32Array {
  const { data, width, height, channels } = img;
  const g = new Float32Array(width * height);
  if (channels === 1) { for (let i = 0; i < g.length; i++) g[i] = data[i]; return g; }
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2];
  return g;
}

// 3×3 のならし（2回でガウスに近い）
function blur(src: Float32Array, w: number, h: number): Float32Array {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, l = x > 0 ? i - 1 : i, r = x < w - 1 ? i + 1 : i;
    tmp[i] = (src[l] + 2 * src[i] + src[r]) / 4;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, u = y > 0 ? i - w : i, d = y < h - 1 ? i + w : i;
    out[i] = (tmp[u] + 2 * tmp[i] + tmp[d]) / 4;
  }
  return out;
}

// 明るさの変わり目の強さ（ソーベル）
function sobel(g: Float32Array, w: number, h: number): Float32Array {
  const m = new Float32Array(g.length);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = -g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1] + g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1];
    const gy = -g[i - w - 1] - 2 * g[i - w] - g[i - w + 1] + g[i + w - 1] + 2 * g[i + w] + g[i + w + 1];
    m[i] = Math.sqrt(gx * gx + gy * gy);
  }
  return m;
}

const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

// 外側を包む形（凸包・単調連鎖）
function hull(pts: Pt[]): Pt[] {
  if (pts.length < 3) return pts.slice();
  const p = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const lo: Pt[] = [], up: Pt[] = [];
  for (const q of p) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  lo.pop(); up.pop();
  return lo.concat(up);
}

const area = (poly: Pt[]) => { let s = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; };
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

// 凸包の点から、面積がいちばん大きくなる4点を選ぶ（点は多くても数十個なので、総当たりを少し賢く）
function bestQuad(hp: Pt[]): Pt[] | null {
  const n = hp.length;
  if (n < 4) return null;
  // 点が多いときは間引く（角は残る）
  let pts = hp;
  if (n > 60) { const step = n / 60; pts = Array.from({ length: 60 }, (_, i) => hp[Math.floor(i * step)]); }
  const m = pts.length;
  let best = -1, bi = [0, 1, 2, 3];
  for (let a = 0; a < m; a++) for (let c = a + 2; c < m; c++) {
    // a と c を対角に決めると、b は a〜c の間、d は c〜a の間で、それぞれ対角線から一番遠い点
    let bb = -1, bv = -1, dd = -1, dv = -1;
    for (let b = a + 1; b < c; b++) { const v = Math.abs(cross(pts[a], pts[c], pts[b])); if (v > bv) { bv = v; bb = b; } }
    for (let d = c + 1; d < m + a; d++) { const k = d % m; const v = Math.abs(cross(pts[a], pts[c], pts[k])); if (v > dv) { dv = v; dd = k; } }
    if (bb < 0 || dd < 0) continue;
    const s = (bv + dv) / 2;
    if (s > best) { best = s; bi = [a, bb, c, dd]; }
  }
  return best > 0 ? bi.map((i) => pts[i]) : null;
}

// 左上から時計回りに並べる
export function orderQuad(p: Pt[]): Quad {
  const cx = p.reduce((s, q) => s + q.x, 0) / 4, cy = p.reduce((s, q) => s + q.y, 0) / 4;
  const s = p.slice().sort((a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx));
  // 角度順（右回り：画面は y が下向き）。左上＝x+y が一番小さい点から始める
  let k = 0; for (let i = 1; i < 4; i++) if (s[i].x + s[i].y < s[k].x + s[k].y) k = i;
  return [s[k], s[(k + 1) % 4], s[(k + 2) % 4], s[(k + 3) % 4]] as Quad;
}

const angleAt = (a: Pt, b: Pt, c: Pt) => {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  return (Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / (Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y) || 1)))) * 180) / Math.PI;
};

export type Detection = { quad: Quad; score: number; fit: number; coverage: number };

// 1コマから名刺を探す。見つからなければ null。座標は渡した絵の大きさのまま
export function detectCard(img: Gray): Detection | null {
  const { width: w, height: h } = img;
  const g = blur(blur(toGray(img), w, h), w, h);
  const mag = sobel(g, w, h);
  // しきい値：強さの上位 12% あたり（暗い部屋でも明るい部屋でも同じように）
  const hist = new Uint32Array(256);
  for (let i = 0; i < mag.length; i++) hist[Math.min(255, mag[i] >> 1)]++;
  let acc = 0, t = 255; const target = mag.length * 0.12;
  for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc >= target) { t = v; break; } }
  const thr = Math.max(24, Math.min(140, t * 2));
  // 輪郭の点（1マス太らせて、切れ目をつなぐ）
  const edge = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (mag[i] >= thr) { edge[i] = 1; edge[i - 1] = 1; edge[i + 1] = 1; edge[i - w] = 1; edge[i + w] = 1; }
  }
  // つながった輪郭ごとに分ける
  const label = new Uint8Array(w * h);
  const stack = new Int32Array(w * h);
  const comp = new Int32Array(w * h);
  const rowMin = new Int32Array(h), rowMax = new Int32Array(h);
  let best: Detection | null = null;
  const frameArea = w * h;
  const nb = [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1];
  for (let s = 0; s < w * h; s++) {
    if (!edge[s] || label[s]) continue;
    let sp = 0, cn = 0; stack[sp++] = s; label[s] = 1;
    let minX = w, maxX = 0, minY = h, maxY = 0;
    while (sp) {
      const i = stack[--sp]; comp[cn++] = i;
      const x = i % w, y = (i / w) | 0;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      for (const d of nb) { const j = i + d; if (j >= 0 && j < w * h && edge[j] && !label[j]) { label[j] = 1; stack[sp++] = j; } }
    }
    const bw = maxX - minX, bh = maxY - minY;
    if (bw * bh < frameArea * 0.05) continue; // 小さすぎる（文字や模様）
    for (let y = minY; y <= maxY; y++) { rowMin[y] = w; rowMax[y] = -1; }
    for (let k = 0; k < cn; k++) { const i = comp[k], x = i % w, y = (i / w) | 0; if (x < rowMin[y]) rowMin[y] = x; if (x > rowMax[y]) rowMax[y] = x; }
    const pts: Pt[] = [];
    for (let y = minY; y <= maxY; y++) if (rowMax[y] >= 0) { pts.push({ x: rowMin[y], y }); pts.push({ x: rowMax[y], y }); }
    const hp = hull(pts);
    const q = bestQuad(hp);
    if (!q) continue;
    // 太らせた分とぼかした分だけ外にずれるので、中心へ 1.5 マス寄せる
    const ccx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4, ccy = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
    const quad = orderQuad(q.map((p) => { const dx = ccx - p.x, dy = ccy - p.y, l = Math.hypot(dx, dy) || 1; return { x: p.x + (dx / l) * 1.5, y: p.y + (dy / l) * 1.5 }; }));
    const qa = area(q), ha = area(hp);
    const fit = qa / (ha || 1);               // 包む形がどれだけ四角に近いか
    const coverage = qa / frameArea;          // 画面に占める広さ
    if (fit < 0.88 || coverage < 0.05 || coverage > 0.97) continue;
    // 角がつぶれていないか（遠近でゆがんでも 45〜135 度に収まる）
    const angs = quad.map((p, i) => angleAt(quad[(i + 3) % 4], p, quad[(i + 1) % 4]));
    if (angs.some((a) => a < 45 || a > 135)) continue;
    // 名刺の形（91×55＝1.65・縦でも横でも）。遠近の分だけ広めにとる
    const top = dist(quad[0], quad[1]), bottom = dist(quad[3], quad[2]), left = dist(quad[0], quad[3]), right = dist(quad[1], quad[2]);
    const long = Math.max(top + bottom, left + right), short = Math.min(top + bottom, left + right);
    const ratio = long / (short || 1);
    if (ratio < 1.15 || ratio > 2.4) continue;
    // 画面の端にくっついている形は、机やノートの縁のことが多い
    const touches = quad.filter((p) => p.x <= 1 || p.y <= 1 || p.x >= w - 2 || p.y >= h - 2).length;
    if (touches >= 2) continue;
    const score = coverage * fit * fit;
    if (!best || score > best.score) best = { quad, score, fit, coverage };
  }
  return best;
}

// 2つの四つ角がどれだけずれているか（画面の対角線に対する割合）
export function quadDrift(a: Quad, b: Quad, w: number, h: number) {
  const diag = Math.hypot(w, h);
  return Math.max(...a.map((p, i) => dist(p, b[i]))) / diag;
}

// 表示用になめらかにする（前の位置へ少し寄せる）
export function smoothQuad(prev: Quad | null, cur: Quad, k = 0.45): Quad {
  if (!prev) return cur;
  return cur.map((p, i) => ({ x: prev[i].x + (p.x - prev[i].x) * k, y: prev[i].y + (p.y - prev[i].y) * k })) as Quad;
}

// 四つ角 → 長方形の大きさ（名刺の縦横を保つ・長い辺を outLong に）
export function outputSize(q: Quad, outLong = 1200) {
  const wTop = dist(q[0], q[1]), wBot = dist(q[3], q[2]), hL = dist(q[0], q[3]), hR = dist(q[1], q[2]);
  const ww = (wTop + wBot) / 2, hh = (hL + hR) / 2;
  let ratio = Math.max(ww, hh) / Math.min(ww, hh);
  ratio = Math.max(1.4, Math.min(1.9, ratio)); // 遠近のゆがみを名刺らしい比に寄せる
  return ww >= hh ? { w: outLong, h: Math.round(outLong / ratio) } : { w: Math.round(outLong / ratio), h: outLong };
}

// 長方形 → 四つ角 の写し（ホモグラフィー）。出力の (u,v) から元の絵の (x,y) を求める
function homography(q: Quad, W: number, H: number) {
  const src = [[0, 0], [W, 0], [W, H], [0, H]], dst = q.map((p) => [p.x, p.y]);
  const A: number[][] = [], b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const [u, v] = src[i], [x, y] = dst[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y);
  }
  // ガウスの消去法（8×8）
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const hv = b.map((v, i) => v / A[i][i]);
  return (u: number, v: number) => {
    const d = hv[6] * u + hv[7] * v + 1;
    return [(hv[0] * u + hv[1] * v + hv[2]) / d, (hv[3] * u + hv[4] * v + hv[5]) / d];
  };
}

// 名刺の部分を、まっすぐな長方形に切り出す（RGBA）。src は元の大きさの絵、q はその座標
export function warpCard(src: { data: Uint8ClampedArray; width: number; height: number }, q: Quad, W: number, H: number): Uint8ClampedArray {
  const map = homography(q, W, H);
  const out = new Uint8ClampedArray(W * H * 4);
  const { data, width: sw, height: sh } = src;
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
    const [x, y] = map(u + 0.5, v + 0.5);
    const x0 = Math.floor(x - 0.5), y0 = Math.floor(y - 0.5), fx = x - 0.5 - x0, fy = y - 0.5 - y0;
    const o = (v * W + u) * 4;
    for (let c = 0; c < 3; c++) {
      const px = (xx: number, yy: number) => data[(Math.min(sh - 1, Math.max(0, yy)) * sw + Math.min(sw - 1, Math.max(0, xx))) * 4 + c];
      out[o + c] = (px(x0, y0) * (1 - fx) + px(x0 + 1, y0) * fx) * (1 - fy) + (px(x0, y0 + 1) * (1 - fx) + px(x0 + 1, y0 + 1) * fx) * fy;
    }
    out[o + 3] = 255;
  }
  return out;
}
