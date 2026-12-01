// 📂 lib/info-seen.ts
// 📝 役割：インフォメーション（運営からのお知らせ announcements）を、その人がいつ見たかを端末に覚える（2026-12-01 塙さん「見てない人にはわかるようにバッジ」）
//   見た時刻は localStorage（人ごと）。まだ一度も開いていない人は、30日より新しいお知らせがあればバッジを出す
//   localStorage が使えない端末（プライベートの窓など）では、バッジを出さない（毎回出つづけるのを避ける）

const key = (email: string) => `bantaro_info_seen_${email.toLowerCase()}`;
const FIRST_WINDOW = 30 * 24 * 3600e3;

export function getInfoSeen(email: string): number | null {
  try { const v = localStorage.getItem(key(email)); return v ? Number(v) || 0 : null; } catch { return -1; }
}

export function markInfoSeen(email: string) {
  try { localStorage.setItem(key(email), String(Date.now())); } catch {}
  try { window.dispatchEvent(new Event("bantaro-info-seen")); } catch {}
}

// いちばん新しいお知らせの時刻（ミリ秒）から、まだ見ていないかを決める
export function isInfoUnseen(email: string, latestMs: number | null): boolean {
  if (!latestMs) return false;
  const seen = getInfoSeen(email);
  if (seen === -1) return false;
  if (seen === null) return Date.now() - latestMs < FIRST_WINDOW;
  return latestMs > seen;
}

export const toMs = (t: any): number | null => {
  if (!t) return null;
  if (typeof t.toMillis === "function") return t.toMillis();
  if (t.seconds) return t.seconds * 1000;
  const d = new Date(t); return isNaN(d.getTime()) ? null : d.getTime();
};
