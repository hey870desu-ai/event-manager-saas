// 📂 components/admin/GuideBot.tsx
// 📝 役割：管理画面の右下の「使い方を聞く」。質問を /api/admin/ask-guide に送り、使い方のページの中からの答えと、そのページへのリンクを出す
//   ログインしているときだけ出す（ログインの画面には出さない）。会話は開いているあいだだけ（保存しない）
"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { HelpCircle, Send, X } from "lucide-react";

const ORANGE = "#D97757";
type Ref = { id: string; title: string; href: string };
type Msg =
  | { who: "me"; text: string }
  | { who: "bot"; id?: string; answered: boolean; lead: string; steps: string[]; note: string; refs: Ref[]; helpful?: boolean | null }
  | { who: "err"; text: string };

const EXAMPLES = ["参加費はいつ口座に入る？", "参加者がキャンセルしたいと言ってきた", "申込を締め切るには？"];

export default function GuideBot() {
  const pathname = usePathname() || "";
  const [user, setUser] = useState<User | null>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => { logRef.current?.scrollTo({ top: logRef.current.scrollHeight }); }, [msgs, busy]);

  // 名刺スキャンはカメラの画面いっぱいに操作ボタンがあるので出さない（2026-12-01）
  if (!user || pathname.startsWith("/admin/login") || pathname.startsWith("/admin/marketing/scan")) return null;

  const ask = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    setQ("");
    setMsgs((m) => [...m, { who: "me", text: question }]);
    setBusy(true);
    try {
      const res = await fetch("/api/admin/ask-guide", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await auth.currentUser?.getIdToken()}` },
        body: JSON.stringify({ question, page: pathname }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setMsgs((m) => [...m, { who: "err", text: j.error || "いまは答えられませんでした。少したってから、もう一度聞いてください。" }]);
      else setMsgs((m) => [...m, { who: "bot", id: j.id, answered: !!j.answered, lead: j.lead || "", steps: j.steps || [], note: j.note || "", refs: j.refs || [], helpful: null }]);
    } catch {
      setMsgs((m) => [...m, { who: "err", text: "つながりませんでした。電波のよいところで、もう一度聞いてください。" }]);
    } finally {
      setBusy(false);
    }
  };

  const rate = async (i: number, helpful: boolean) => {
    const m = msgs[i];
    if (m.who !== "bot" || !m.id || m.helpful != null) return;
    setMsgs((all) => all.map((x, k) => (k === i && x.who === "bot" ? { ...x, helpful } : x)));
    fetch("/api/admin/ask-guide", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${await auth.currentUser?.getIdToken()}` },
      body: JSON.stringify({ id: m.id, helpful }),
    }).catch(() => {});
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="fixed z-40 right-4 bottom-4 flex items-center gap-2 rounded-full px-4 py-3 text-sm font-bold text-white shadow-lg print:hidden"
          style={{ background: ORANGE, marginBottom: "env(safe-area-inset-bottom, 0px)" }}
        >
          <HelpCircle size={18} aria-hidden /> 使い方を聞く
        </button>
      )}
      {open && (
        <div
          role="dialog"
          aria-label="使い方を聞く"
          className="fixed z-40 inset-x-2 bottom-2 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[380px] h-[min(600px,calc(100dvh-1rem))] flex flex-col rounded bg-white text-slate-800 border border-slate-300 shadow-2xl print:hidden"
          style={{ fontFamily: '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", sans-serif' }}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
            <p className="font-bold text-[15px]">使い方を聞く</p>
            <button type="button" onClick={() => setOpen(false)} className="p-1 text-slate-500 hover:text-slate-800" aria-label="閉じる"><X size={18} /></button>
          </div>

          <div ref={logRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3 text-sm leading-relaxed">
            <div className="rounded bg-orange-50 px-3 py-2">
              使い方について聞いてください。<a href="/guide" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2" style={{ color: ORANGE }}>使い方のページ</a>の中から答えます。
            </div>
            {msgs.length === 0 && (
              <div className="flex flex-wrap gap-2">
                {EXAMPLES.map((e) => (
                  <button key={e} type="button" onClick={() => ask(e)} className="rounded border px-2 py-1 text-xs" style={{ borderColor: ORANGE, color: ORANGE }}>{e}</button>
                ))}
              </div>
            )}
            {msgs.map((m, i) =>
              m.who === "me" ? (
                <div key={i} className="ml-auto max-w-[85%] w-fit rounded bg-slate-100 px-3 py-2 whitespace-pre-wrap">{m.text}</div>
              ) : m.who === "err" ? (
                <div key={i} className="max-w-[92%] rounded bg-red-50 px-3 py-2 text-red-800">{m.text}</div>
              ) : (
                <div key={i} className="max-w-[92%] rounded bg-orange-50 px-3 py-2">
                  <p>{m.lead}</p>
                  {m.steps.length > 0 && (
                    <ol className="mt-2 list-decimal pl-5 space-y-1">{m.steps.map((s, k) => <li key={k}>{s}</li>)}</ol>
                  )}
                  {m.note && <p className="mt-2 text-slate-600">{m.note}</p>}
                  {m.refs.length > 0 && (
                    <div className="mt-2 space-y-1">
                      {m.refs.map((r) => (
                        <a key={r.id} href={r.href} target="_blank" rel="noopener noreferrer" className="block underline underline-offset-2" style={{ color: ORANGE }}>使い方で見る：{r.title}</a>
                      ))}
                    </div>
                  )}
                  {m.answered && m.id && (
                    <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                      {m.helpful == null ? (
                        <>
                          <button type="button" onClick={() => rate(i, true)} className="rounded border border-slate-300 bg-white px-2 py-0.5">役に立った</button>
                          <button type="button" onClick={() => rate(i, false)} className="rounded border border-slate-300 bg-white px-2 py-0.5">違った</button>
                        </>
                      ) : <span>{m.helpful ? "ありがとうございます。" : "ありがとうございます。使い方を見直します。"}</span>}
                    </div>
                  )}
                </div>
              )
            )}
            {busy && <div className="max-w-[92%] w-fit rounded bg-orange-50 px-3 py-2 text-slate-500">使い方のページを見ています…</div>}
          </div>

          <form
            className="flex gap-2 border-t border-slate-200 p-3"
            onSubmit={(e) => { e.preventDefault(); ask(q); }}
            style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom, 0px))" }}
          >
            <input
              id="guide-bot-q"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              maxLength={400}
              placeholder="例：入金はいつ？"
              className="flex-1 min-w-0 rounded border border-slate-300 px-3 py-2 text-[16px] sm:text-sm text-slate-800 bg-white outline-none focus:border-orange-400"
            />
            <button type="submit" disabled={busy || !q.trim()} className="rounded px-3 text-white disabled:opacity-50" style={{ background: ORANGE }} aria-label="聞く">
              <Send size={16} />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
