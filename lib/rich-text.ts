// 📂 lib/rich-text.ts
// 📝 役割：説明文の飾り（太字・斜め・蛍光ペン・文字の色・大きい字／2026-12-02 塙さん）と、字（フォント）の決まり
//   飾りは events.contentRich に「決めた飾りだけ」の形で保存する。告知ページで出すときも、もう一度ここで掃除してから出す
//   events.content には飾りを外した文字を入れておく（受付のメール・チラシ・検索の説明はこちらを使う）
//   許すもの：<b> <i> <br> <div>（改行）と、<span class="k-…">（下の RICH_CLASSES だけ）。それ以外のタグと属性は捨てる

export const RICH_CLASSES = ["k-hl-y", "k-hl-p", "k-hl-b", "k-red", "k-blue", "k-green", "k-big"] as const;

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]);
const unescapeHtml = (s: string) =>
  s.replace(/&(amp|lt|gt|quot|#39|#x27|nbsp);/g, (_, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", "#x27": "'", nbsp: " " } as Record<string, string>)[e]);

const TAG_MAP: Record<string, string> = { b: "b", strong: "b", i: "i", em: "i", span: "span", div: "div", p: "div", br: "br" };

export function sanitizeRich(html: unknown): string {
  const src = String(html ?? "").slice(0, 60000);
  const out: string[] = [];
  const stack: string[] = [];
  const re = /<\/?([a-zA-Z0-9]+)([^>]*)>|<!--[\s\S]*?-->/g;
  let last = 0; let m: RegExpExecArray | null;
  // 文字の中の改行は <br> にする（文字だけの説明文から来たとき）
  const text = (t: string) => { if (t) out.push(escapeHtml(unescapeHtml(t.replace(/[<>]/g, ""))).replace(/\r?\n/g, "<br>")); };
  while ((m = re.exec(src))) {
    text(src.slice(last, m.index)); last = re.lastIndex;
    if (!m[1]) continue; // コメント
    const raw = m[0]; const name = TAG_MAP[m[1].toLowerCase()];
    if (!name) continue; // 許さないタグは捨てる（中の文字は残る）
    if (name === "br") { out.push("<br>"); continue; }
    if (raw.startsWith("</")) {
      const i = stack.lastIndexOf(name);
      if (i < 0) continue;
      while (stack.length > i) out.push(`</${stack.pop()}>`);
      continue;
    }
    if (/\/\s*$/.test(m[2])) continue;
    if (name === "span") {
      const cls = (m[2].match(/class\s*=\s*["']([^"']*)["']/i)?.[1] || "").split(/\s+/).filter((c) => (RICH_CLASSES as readonly string[]).includes(c));
      if (cls.length === 0) { stack.push("span"); out.push("<span>"); continue; }
      stack.push("span"); out.push(`<span class="${cls.join(" ")}">`); continue;
    }
    stack.push(name); out.push(`<${name}>`);
  }
  text(src.slice(last));
  while (stack.length) out.push(`</${stack.pop()}>`);
  return out.join("").replace(/<span><\/span>|<b><\/b>|<i><\/i>/g, "");
}

// 飾りを外した文字（改行は残す）
export function richToPlain(html: unknown): string {
  return unescapeHtml(
    sanitizeRich(html)
      .replace(/<br>/g, "\n")
      .replace(/<div>/g, "\n")
      .replace(/<[^>]+>/g, "")
  ).replace(/^\n/, "").replace(/\n{3,}/g, "\n\n");
}

// 文字だけの説明文を、飾りの欄の形に
export const plainToRich = (s: unknown) => escapeHtml(String(s ?? "")).replace(/\r?\n/g, "<br>");

// ───── 字（フォント） ─────
export type FontKey = "" | "meiryo" | "bizud" | "noto" | "maru" | "mincho" | "klee" | "yusei" | "dela";
export const FONT_OPTIONS: { key: FontKey; name: string; css: string; google?: string; note?: string; headOnly?: boolean }[] = [
  { key: "", name: "テンプレートのまま", css: "" },
  { key: "meiryo", name: "メイリオ", css: "Meiryo, 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', sans-serif", note: "Windows のパソコンだけメイリオ。スマホと Mac では似たゴシックになります" },
  { key: "bizud", name: "BIZ UDPゴシック", css: "'BIZ UDPGothic', sans-serif", google: "BIZ+UDPGothic:wght@400;700", note: "どの端末でも同じ字。年配の方にも読みやすい字です" },
  { key: "noto", name: "ゴシック（標準）", css: "'Noto Sans JP', sans-serif", google: "Noto+Sans+JP:wght@400;700" },
  { key: "maru", name: "丸ゴシック", css: "'Zen Maru Gothic', sans-serif", google: "Zen+Maru+Gothic:wght@500;700", note: "やわらかい印象" },
  { key: "mincho", name: "明朝", css: "'Shippori Mincho', serif", google: "Shippori+Mincho:wght@400;700", note: "上品・落ち着いた印象" },
  { key: "klee", name: "えんぴつ風", css: "'Klee One', cursive", google: "Klee+One:wght@400;600", note: "手で書いたような、やさしい印象" },
  { key: "yusei", name: "マジック風", css: "'Yusei Magic', sans-serif", google: "Yusei+Magic", note: "手書きの元気な印象（見出し向け）" },
  { key: "dela", name: "極太", css: "'Dela Gothic One', sans-serif", google: "Dela+Gothic+One", note: "見出しだけで使えます", headOnly: true },
];
export const fontOf = (k: unknown) => FONT_OPTIONS.find((f) => f.key === k && k !== "");
