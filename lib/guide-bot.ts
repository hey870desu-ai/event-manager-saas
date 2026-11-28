// 📂 lib/guide-bot.ts
// 📝 役割：「使い方を聞く」の AI に渡す決まり（system）・答えの形（schema）・答えを画面の形にする shape。
//   app/api/admin/ask-guide が使う。ほかを読み込まない（手元の試験 scripts/test-guide-bot.mjs からも読めるように）

export const MODEL_ID = "claude-haiku-5-5";
export const UNANSWERED = "使い方のページには書いていませんでした。お手数ですが、絆太郎のお問い合わせ（https://www.event-manager.app/contact）から聞いてください。この質問は運営に届き、使い方に足すかを考えます。";

export type GuidePage = { id: string; title: string; text: string };
export type GuideKb = { builtFrom: string; pages: GuidePage[] };
export type GuideRef = { id: string; title: string; href: string };

const clip = (s: unknown, n: number) => { const t = String(s ?? "").trim(); return t.length > n ? t.slice(0, n) + "…" : t; };

// system は毎回同じ（キャッシュが効くように、日付や人ごとの値を入れない）
export function systemText(kb: GuideKb) {
  return [
    "あなたは、イベントの申込・受付のシステム「絆太郎（ばんたろう）」の使い方を、イベントの主催者（管理画面を使う方）に案内します。",
    "下の「使い方のページ」に書いてあることだけを使って答えます。",
    "",
    "# 答え方",
    "- 使い方のページに答えが書いてあるときだけ answered を true にする。書いていないこと、推測が要ることは answered を false にして、ほかの欄は空にする。手順や機能を作り話しない。",
    "- 料金・返金・入金の時期などは、ページに書いてある数字のとおりに答える。書いていない数字は出さない。",
    "- lead は1〜2文で、質問への答えを先に書く。steps は操作の手順があるときだけ2〜5つ（無ければ空）。ボタンや欄の名前は、ページの字のとおり「」で書く。note は気をつけることがあるときだけ1文（無ければ空の文字）。",
    "- やさしい言葉で、短い文で、です・ます で書く。絵文字や記号の飾りは使わない。",
    "- refs には、答えの元にしたページの場所の id（例 faq-payout、konbini）を1〜3つ入れる。answered が false のときは空。",
    "",
    "# 使い方のページ（[id] 見出し のあとに本文。写真の説明は（写真：…））",
    ...kb.pages.map((p) => `[${p.id || "top"}] ${p.title}\n${p.text}\n`),
  ].join("\n");
}

export const SCHEMA = {
  type: "object",
  properties: {
    answered: { type: "boolean" },
    lead: { type: "string" },
    steps: { type: "array", items: { type: "string" } },
    note: { type: "string" },
    refs: { type: "array", items: { type: "string" } },
  },
  required: ["answered", "lead", "steps", "note", "refs"],
  additionalProperties: false,
};

// AI の答えを、画面に出す形にする（ページに無い場所は捨てる）
export function shape(raw: any, kb: GuideKb) {
  const none = { answered: false, lead: UNANSWERED, steps: [] as string[], note: "", refs: [] as GuideRef[] };
  if (!raw || raw.answered !== true) return none;
  const lead = clip(raw.lead, 240);
  const steps = (Array.isArray(raw.steps) ? raw.steps : []).map((x: unknown) => clip(x, 160)).filter(Boolean).slice(0, 6);
  if (!lead && !steps.length) return none;
  const titles = new Map(kb.pages.filter((p) => p.id).map((p) => [p.id, p.title]));
  const refs: GuideRef[] = Array.from(new Set<string>((Array.isArray(raw.refs) ? raw.refs : []).map(String)))
    .filter((id) => titles.has(id)).slice(0, 3)
    .map((id) => ({ id, title: titles.get(id) as string, href: `/guide#${id}` }));
  return { answered: true, lead, steps, note: clip(raw.note, 200), refs };
}
