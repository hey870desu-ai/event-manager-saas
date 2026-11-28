// 📂 app/api/admin/ask-guide/route.ts
// 📝 役割：管理画面の「使い方を聞く」。使い方のページ（/guide）の文だけを Claude（Haiku 5.5）に渡して、主催者の質問に答える
//   （2026-11-28 塙さん「使い方のページを充実させたい。管理画面から BOT が答えられるようにしたい」）
//   使い方の文は lib/guide-kb.json（scripts/build-guide-kb.mjs が /guide から作る。古いと next build の前に止まる）
//   ログインした管理者だけ・1人1日40回・1つの組織で1日400回。質問と答えたかは guide_bot_logs に残す（答えられなかった質問を見て、使い方に足す）
//   POST { question, page } → { id, answered, lead, steps, note, refs: [{ id, title, href }] }
//   POST { id, helpful: true|false } → 「役に立った・違った」を記録（聞いた本人だけ）
import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { FieldValue } from "firebase-admin/firestore";
import { adminDb } from "@/lib/firebase-admin";
import { verifyCaller, authErrorResponse } from "@/lib/admin-auth";
import KB from "@/lib/guide-kb.json";
import { MODEL_ID, SCHEMA, shape, systemText, type GuideKb } from "@/lib/guide-bot";

export const maxDuration = 60;

const DAILY_LIMIT = 40;
const TENANT_DAILY_LIMIT = 400;
const MAX_QUESTION = 400;
const KB_DATA = KB as GuideKb;
const SYSTEM_TEXT = systemText(KB_DATA);

const jstDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, "");
const clip = (s: unknown, n: number) => { const t = String(s ?? "").trim(); return t.length > n ? t.slice(0, n) + "…" : t; };

// 1日の回数を数える（超えたら -1）
async function countUp(ref: any, limit: number, data: Record<string, unknown>) {
  return adminDb.runTransaction(async (tx: any) => {
    const d = await tx.get(ref);
    const c = (d.exists && d.data().count) || 0;
    if (c >= limit) return -1;
    tx.set(ref, { ...data, count: c + 1, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return c + 1;
  });
}

export async function POST(request: Request) {
  try {
    const caller = await verifyCaller(request);
    const body = await request.json().catch(() => ({}));

    // 「役に立った・違った」
    if (typeof body.helpful === "boolean") {
      const ref = adminDb.collection("guide_bot_logs").doc(clip(body.id, 64).replace(/\//g, "") || "-");
      const snap = await ref.get();
      if (!snap.exists || snap.data().email !== caller.email) return NextResponse.json({ error: "この質問には答えられません" }, { status: 403 });
      await ref.update({ helpful: body.helpful, helpfulAt: FieldValue.serverTimestamp() });
      return NextResponse.json({ ok: true });
    }

    const question = clip(body.question, MAX_QUESTION);
    const page = clip(body.page, 120);
    if (!question) return NextResponse.json({ error: "聞きたいことを書いてください" }, { status: 400 });
    if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: "いまは使えません（準備中です）" }, { status: 503 });

    const tenantId = caller.tenantId || "super";
    const day = jstDay();
    const mine = await countUp(adminDb.collection("guide_bot_daily").doc(`${caller.email}_${day}`), DAILY_LIMIT, { email: caller.email, tenantId, day });
    if (mine < 0) return NextResponse.json({ error: `今日は${DAILY_LIMIT}回聞かれました。明日またどうぞ。使い方のページ（/guide）もご覧ください。` }, { status: 429 });
    const ours = await countUp(adminDb.collection("guide_bot_daily").doc(`tenant_${tenantId}_${day}`), TENANT_DAILY_LIMIT, { tenantId, day });
    if (ours < 0) return NextResponse.json({ error: "今日はこの組織でたくさん聞かれたので、明日またどうぞ。使い方のページ（/guide）もご覧ください。" }, { status: 429 });

    const ai = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    let raw: any = null, usage: any = null, stop: string | null = null;
    try {
      const res = await ai.messages.create({
        model: MODEL_ID,
        max_tokens: 2000,
        system: [{ type: "text", text: SYSTEM_TEXT, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: `いま開いている画面：${page || "（不明）"}\n質問：${question}` }],
        output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      } as any);
      stop = res.stop_reason; usage = res.usage || null;
      if (stop !== "refusal") {
        const t = res.content.filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
        try { raw = JSON.parse(t); } catch { console.warn("ask-guide: JSON が読めない", { stop, len: t.length }); }
      }
    } catch (e: any) {
      console.error("ask-guide: AI", e?.status, e?.message);
      return NextResponse.json({ error: "いまは答えられませんでした。少したってから、もう一度聞いてください。" }, { status: 503 });
    }

    const out = shape(raw, KB_DATA);
    const ref = await adminDb.collection("guide_bot_logs").add({
      question, page, email: caller.email, tenantId, answered: out.answered, refs: out.refs.map((r) => r.id),
      stopReason: stop, model: MODEL_ID, kb: KB_DATA.builtFrom,
      usage: usage ? { input: usage.input_tokens || 0, output: usage.output_tokens || 0, cacheRead: usage.cache_read_input_tokens || 0, cacheWrite: usage.cache_creation_input_tokens || 0 } : null,
      helpful: null, createdAt: FieldValue.serverTimestamp(),
    });
    return NextResponse.json({ id: ref.id, ...out });
  } catch (e) {
    const r = authErrorResponse(e);
    if (r) return r;
    console.error("ask-guide", e);
    return NextResponse.json({ error: "いまは答えられませんでした。少したってから、もう一度聞いてください。" }, { status: 500 });
  }
}
