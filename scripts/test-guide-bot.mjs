// 📂 scripts/test-guide-bot.mjs
// 📝 役割：「使い方を聞く」の答えを、本物の Claude で確かめる（手元だけ・Firestore には書かない）
//   ANTHROPIC_API_KEY=... node scripts/test-guide-bot.mjs
//   決まった質問に答えさせ、答えたか・元にした場所が見込みどおりかを並べる
import fs from 'fs';
import Anthropic from '@anthropic-ai/sdk';
import { MODEL_ID, SCHEMA, shape, systemText } from '../lib/guide-bot.ts';

const kb = JSON.parse(fs.readFileSync(new URL('../lib/guide-kb.json', import.meta.url), 'utf8'));
const SYSTEM_TEXT = systemText(kb);
const CASES = [
  // [質問, 答えるはず, 元にする場所のどれか]
  ['コンビニで払ってもらったら、いつ入金されるの？', true, ['faq-payout', 'cardpay', 'konbini']],
  ['参加者からキャンセルしたいと電話がありました', true, ['faq-cancel']],
  ['申込を途中で締め切りたい', true, ['faq-close']],
  ['定員を超えて申し込まれることはある？', true, ['faq-full']],
  ['メールが届いてないと言われた', true, ['faq-not-received', 'delivery']],
  ['一緒に使っている2人に、カウンセリングの予約を見せたくない', true, ['faq-members']],
  ['管理者を4人にしたらいくら？', true, ['admins']],
  ['当日の受付はどうやる？', true, ['checkin']],
  ['Zoom のURLを自動で送れますか？', false, []],
  ['領収書を発行したい', false, []],
];

const ai = new Anthropic();
let ok = 0;
for (const [q, want, refsWant] of CASES) {
  const t0 = Date.now();
  const res = await ai.messages.create({
    model: MODEL_ID, max_tokens: 2000,
    system: [{ type: 'text', text: SYSTEM_TEXT, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: `いま開いている画面：/admin\n質問：${q}` }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
  });
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  let raw = null; try { raw = JSON.parse(text); } catch {}
  const out = shape(raw, kb);
  const refsOk = !want || out.refs.some((r) => refsWant.includes(r.id));
  const pass = out.answered === want && refsOk;
  if (pass) ok++;
  const u = res.usage;
  console.log(`${pass ? 'OK ' : 'NG '} ${q}\n    答えた:${out.answered} 場所:${out.refs.map((r) => r.id).join(',') || '-'} ${((Date.now() - t0) / 1000).toFixed(1)}秒 入:${u.input_tokens} 読:${u.cache_read_input_tokens || 0} 書:${u.cache_creation_input_tokens || 0} 出:${u.output_tokens}\n    ${out.lead}${out.steps.length ? '\n    ・' + out.steps.join('\n    ・') : ''}${out.note ? '\n    ※' + out.note : ''}`);
}
console.log(`\n${ok}/${CASES.length}`);
