// 📂 components/RichTextEditor.tsx
// 📝 役割：イベントの編集の「イベント概要」を飾れる入力欄（太字・斜め・蛍光ペン3色・文字の色3色・大きい字・外す／2026-12-02 塙さん）
//   文字を選んでボタンを押す。保存する形は lib/rich-text.ts の sanitizeRich で掃除した HTML（決めた飾りだけ）
//   貼り付けは文字だけにする（ほかのページの見た目を持ち込まない）
"use client";

import React, { useEffect, useRef } from "react";
import { sanitizeRich } from "@/lib/rich-text";

type Props = { value: string; onChange: (html: string) => void; placeholder?: string };

const BTN = "h-8 min-w-8 px-2 rounded border border-slate-700 bg-slate-900 text-slate-100 text-sm hover:border-indigo-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-400";

export default function RichTextEditor({ value, onChange, placeholder }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const lastSent = useRef<string>("");

  // 外から値が変わったとき（読み込み・複製など）だけ中身を入れかえる。打っている最中は触らない
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (value !== lastSent.current) { el.innerHTML = sanitizeRich(value); lastSent.current = value; }
  }, [value]);

  const emit = () => {
    const el = ref.current; if (!el) return;
    const html = sanitizeRich(el.innerHTML);
    lastSent.current = html;
    onChange(html);
  };

  const inside = (r: Range) => !!ref.current && ref.current.contains(r.commonAncestorContainer);
  const apply = (fn: (r: Range, sel: Selection) => void) => {
    const sel = window.getSelection(); if (!sel || !sel.rangeCount) return;
    const r = sel.getRangeAt(0); if (!inside(r) || r.collapsed) return;
    fn(r, sel); emit();
  };
  const cmd = (c: "bold" | "italic") => apply(() => { document.execCommand(c); });
  const wrap = (cls: string) => apply((r, sel) => {
    const sp = document.createElement("span"); sp.className = cls;
    sp.appendChild(r.extractContents()); r.insertNode(sp);
    sel.removeAllRanges(); const nr = document.createRange(); nr.selectNodeContents(sp); sel.addRange(nr);
  });
  const clear = () => apply((r) => { const t = document.createTextNode(r.toString()); r.deleteContents(); r.insertNode(t); });

  const keep = (e: React.MouseEvent) => e.preventDefault(); // ボタンを押しても選んだところが外れないように
  const Sw = ({ c }: { c: string }) => <span className="inline-block w-4 h-4 rounded-sm align-[-3px]" style={{ background: c }} />;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 border border-slate-700 border-b-0 rounded-t-xl bg-slate-900/60" role="toolbar" aria-label="説明文の飾り">
        <button type="button" className={BTN} onMouseDown={keep} onClick={() => cmd("bold")} title="太字"><b>B</b></button>
        <button type="button" className={BTN} onMouseDown={keep} onClick={() => cmd("italic")} title="斜め"><i className="font-serif">I</i></button>
        <span className="w-px h-5 bg-slate-700 mx-0.5" />
        <button type="button" className={BTN} onMouseDown={keep} onClick={() => wrap("k-hl-y")} title="蛍光ペン（黄）"><Sw c="#ffe14d" /></button>
        <button type="button" className={BTN} onMouseDown={keep} onClick={() => wrap("k-hl-p")} title="蛍光ペン（ピンク）"><Sw c="#ff8fc0" /></button>
        <button type="button" className={BTN} onMouseDown={keep} onClick={() => wrap("k-hl-b")} title="蛍光ペン（水色）"><Sw c="#66d6ff" /></button>
        <span className="w-px h-5 bg-slate-700 mx-0.5" />
        <button type="button" className={BTN} onMouseDown={keep} onClick={() => wrap("k-red")} title="文字の色（赤）"><b style={{ color: "#e5484d" }}>A</b></button>
        <button type="button" className={BTN} onMouseDown={keep} onClick={() => wrap("k-blue")} title="文字の色（青）"><b style={{ color: "#3b82f6" }}>A</b></button>
        <button type="button" className={BTN} onMouseDown={keep} onClick={() => wrap("k-green")} title="文字の色（緑）"><b style={{ color: "#22a35a" }}>A</b></button>
        <span className="w-px h-5 bg-slate-700 mx-0.5" />
        <button type="button" className={BTN} onMouseDown={keep} onClick={() => wrap("k-big")} title="大きい字">大</button>
        <button type="button" className={BTN} onMouseDown={keep} onClick={clear} title="選んだところの飾りを外す">外す</button>
      </div>
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="イベント概要"
        data-placeholder={placeholder}
        onInput={emit}
        onBlur={emit}
        onPaste={(e) => { e.preventDefault(); const t = e.clipboardData.getData("text/plain"); document.execCommand("insertText", false, t); }}
        className="kz-rich-ed min-h-[180px] w-full bg-slate-950 border border-slate-700 rounded-b-xl p-4 text-white font-sans text-base leading-relaxed focus:border-indigo-500 outline-none shadow-inner whitespace-pre-wrap"
      />
      <p className="text-[11px] text-slate-500 mt-1.5">文字を選んでから、ボタンを押します。受付のメールとチラシでは、飾りを外して文字だけで出します。</p>
    </div>
  );
}
