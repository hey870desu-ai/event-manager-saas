"use client";
// 📝 役割：画面の上に重ねる「次はここ」のガイド（2026-12-04 塙さん「イベント作成画面に行くと、次はこことかみたいに誘導してくれるの。
//   無くしたい場合はどこかでチェックでその機能を外すの」）
//   ・data-guide="名前" の付いた欄を順に光らせ、吹き出しで説明する。欄が画面に無いとき（有料でない・オンラインでない など）は飛ばす。
//   ・光らせている間も、欄はそのまま入力できる（重ねた層はクリックを通す）。
//   ・吹き出しの「次から出さない」か、設定の「入力画面のガイドを出す」で外せる（この端末に覚える）。
//   見本：https://claude.ai/artifact/PiGF1DA8WGsFe7p1jEJeNw
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";

const OFF_KEY = "kz_form_guide_off";
export function guideEnabled() { try { return localStorage.getItem(OFF_KEY) !== "1"; } catch { return true; } }
export function setGuideEnabled(on: boolean) { try { on ? localStorage.removeItem(OFF_KEY) : localStorage.setItem(OFF_KEY, "1"); } catch {} }

export type CoachStep = { target: string; title: string; text: string };

export default function CoachMarks({ steps, onClose, doneLabel = "わかった" }: { steps: CoachStep[]; onClose: () => void; doneLabel?: string }) {
  const [list, setList] = useState<CoachStep[]>([]);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [never, setNever] = useState(false);
  const tipRef = useRef<HTMLDivElement>(null);
  const [tipPos, setTipPos] = useState<{ top: number; left: number }>({ top: -9999, left: 0 });

  const find = (s: CoachStep) => document.querySelector<HTMLElement>(`[data-guide="${s.target}"]`);

  // 画面にある欄だけで並べ直す（開いたときと、進めるたびに）
  const visible = useCallback(() => steps.filter((s) => !!find(s)), [steps]);
  useEffect(() => { const t = setTimeout(() => setList(visible()), 120); return () => clearTimeout(t); }, [visible]);

  const cur = list[i];

  const measure = useCallback(() => {
    if (!cur) return;
    const el = find(cur);
    if (!el) return;
    setRect(el.getBoundingClientRect());
  }, [cur]);

  useEffect(() => {
    if (!cur) return;
    const el = find(cur);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    measure();
    const iv = setInterval(measure, 250); // スクロールや欄の開け閉めで位置が動くので、こまめに測り直す
    const on = () => measure();
    // 画面の向きや幅が変わったら、欄をもう一度まん中へ（スマホを横にしたとき など）
    const onResize = () => { find(cur)?.scrollIntoView({ block: "center" }); measure(); };
    window.addEventListener("scroll", on, true);
    window.addEventListener("resize", onResize);
    return () => { clearInterval(iv); window.removeEventListener("scroll", on, true); window.removeEventListener("resize", onResize); };
  }, [cur, measure]);

  useLayoutEffect(() => {
    if (!rect || !tipRef.current) return;
    const tw = tipRef.current.offsetWidth, th = tipRef.current.offsetHeight;
    const vw = window.innerWidth, vh = window.innerHeight;
    let top = rect.bottom + 14;
    if (top + th > vh - 8) top = rect.top - th - 14;
    if (top < 8) top = Math.min(vh - th - 8, Math.max(8, rect.top + 8));
    top = Math.max(8, Math.min(top, vh - th - 8)); // 吹き出しは必ず画面の中に
    const left = Math.min(Math.max(8, rect.left), vw - tw - 8);
    setTipPos({ top, left });
  }, [rect, i]);

  const finish = () => { if (never) setGuideEnabled(false); onClose(); };

  // 進めるたびに、画面にある欄を数え直す（金額を入れると「参加費の払い方」が出る など）
  const next = () => {
    const v = visible();
    const at = v.findIndex((s) => s.target === cur?.target);
    const k = (at < 0 ? i : at) + 1;
    if (k >= v.length) { finish(); return; }
    setList(v); setI(k);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") finish(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!cur || !rect) return null;
  const pad = 6;
  const lastStep = i === list.length - 1;

  return (
    <div className="fixed inset-0 z-[70] pointer-events-none" aria-live="polite">
      <div
        className="absolute rounded-md transition-all duration-300 ease-[cubic-bezier(.2,.7,.2,1)]"
        style={{ left: rect.left - pad, top: rect.top - pad, width: rect.width + pad * 2, height: rect.height + pad * 2, boxShadow: "0 0 0 3px #a5b4fc, 0 0 0 9999px rgba(2,6,23,.55)" }}
      />
      <div
        ref={tipRef}
        role="dialog"
        aria-label={cur.title}
        className="pointer-events-auto absolute w-[300px] max-w-[calc(100vw-16px)] rounded-[4px] bg-white px-4 pb-3 pt-3.5 text-sm leading-relaxed text-slate-900 shadow-[0_20px_40px_-12px_rgba(0,0,0,.5)] transition-[top,left] duration-300"
        style={{ top: tipPos.top, left: tipPos.left }}
      >
        <button type="button" onClick={finish} aria-label="ガイドを閉じる" className="absolute right-2 top-2 p-1 text-slate-400 hover:text-slate-600"><X size={16} /></button>
        {list.length > 1 && <div className="text-xs font-bold text-indigo-600">{i + 1} / {list.length}</div>}
        <b className="mt-0.5 block text-base">{cur.title}</b>
        <p className="mt-1 text-slate-700 [line-break:strict]">{cur.text}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <label className="flex cursor-pointer items-center gap-1.5 text-xs text-slate-500"><input type="checkbox" checked={never} onChange={(e) => setNever(e.target.checked)} />次から出さない</label>
          <div className="flex gap-1.5">
            {i > 0 && <button type="button" onClick={() => { setList(visible()); setI(i - 1); }} className="rounded-[4px] border border-slate-300 bg-white px-3 py-1.5 text-[13px] font-bold text-slate-700">戻る</button>}
            <button type="button" onClick={next} className="rounded-[4px] bg-indigo-600 px-3 py-1.5 text-[13px] font-bold text-white">{lastStep ? doneLabel : "次へ"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

// イベントを作る画面の手順（上から順。公開ステータスは画面の一番上にあるが、最後に案内する）
export const EVENT_FORM_STEPS: CoachStep[] = [
  { target: "name", title: "イベント名", text: "告知ページの一番上に大きく出ます。" },
  { target: "date", title: "開催日と時間", text: "開催日は必ず入れます。開始と終了の時刻もここで。" },
  { target: "fee", title: "参加費（チケット）", text: "チケットの名前と金額を入れます。無料なら0円のままで大丈夫です。金額を入れると、下に「参加費の払い方」が出ます。" },
  { target: "paymode", title: "参加費の払い方", text: "カードで受け取るときは、先に設定（歯車）の「参加費の受け取り口座」を登録します。手数料は参加費の5%で、参加者の負担はありません。" },
  { target: "theme", title: "デザインテーマ", text: "告知ページの見た目を15種類から選べます。あとから変えられます。" },
  { target: "presurvey", title: "事前アンケート", text: "申込のあと、メールから答えてもらう質問を足せます。使わないときは空のままで。" },
  { target: "postsurvey", title: "終了後アンケート", text: "終わったあとに答えてもらう質問です。お礼のメールと一緒に送れて、集計は自動です。" },
  { target: "zoom", title: "参加形式・Zoom", text: "オンラインで開くときは「オンライン参加あり」に印を付けて、Zoom の URL・ID・パスコードを入れます。申込の人への返信メールにだけ載り、ページには出ません。" },
  { target: "status", title: "公開ステータス", text: "「公開する」にすると、告知ページが見られるようになります。準備中は下書きのままで。" },
  { target: "save", title: "保存する", text: "押すとイベントができあがります。保存したら右上の × で閉じてください。一覧で URL のコピーの仕方をご案内します。" },
];

export const AFTER_CREATE_STEPS: CoachStep[] = [
  { target: "copy-url", title: "URL をコピー", text: "押すと告知ページの URL がコピーされます。LINE やメールに貼って知らせましょう。下書きのままだと、参加者はページを見られません。" },
];
