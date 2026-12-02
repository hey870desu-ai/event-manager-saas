// 📂 components/admin/SourceLinksModal.tsx
// 📝 役割：イベントの「入口ごとのURL」（LINE・Instagram などに貼るURL。?from=… で入口が分かる・2026-12-02 塙さん）
//   自分で入口を足せる（例：商工会の会報）。足した入口は events.sourceLinks に残す。チラシのQRは自動で「チラシのQR」
"use client";

import { useState } from "react";
import { doc, updateDoc } from "firebase/firestore";
import { Check, Copy, Plus, Trash2, X } from "lucide-react";
import { db } from "@/lib/firebase";
import { LINK_SOURCES, withSource, type SourceLink } from "@/lib/traffic-source";

export default function SourceLinksModal({ ev, onClose, onSaved }: { ev: any; onClose: () => void; onSaved?: (links: SourceLink[]) => void }) {
  const base = `${window.location.origin}/t/${ev.tenantId}/e/${ev.id}`;
  const [custom, setCustom] = useState<SourceLink[]>(Array.isArray(ev.sourceLinks) ? ev.sourceLinks : []);
  const [copied, setCopied] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const copy = async (key: string) => {
    try { await navigator.clipboard.writeText(withSource(base, key)); setCopied(key); setTimeout(() => setCopied(""), 1600); } catch { setErr("コピーできませんでした。URLを長押しして選んでください。"); }
  };
  const save = async (next: SourceLink[]) => {
    setBusy(true); setErr("");
    try { await updateDoc(doc(db, "events", ev.id), { sourceLinks: next }); setCustom(next); onSaved?.(next); }
    catch { setErr("保存できませんでした。もう一度お試しください。"); }
    finally { setBusy(false); }
  };
  const add = () => {
    const l = label.trim().slice(0, 30);
    if (!l) return;
    if (custom.length >= 20) { setErr("入口は20個まで足せます。"); return; }
    if ([...LINK_SOURCES, ...custom].some((c) => c.label === l)) { setErr("同じ名前の入口があります。"); return; }
    const key = `c${Math.random().toString(36).slice(2, 7)}`;
    save([...custom, { key, label: l }]).then(() => setLabel(""));
  };

  const Row = ({ s, removable }: { s: SourceLink; removable?: boolean }) => (
    <div className="grid grid-cols-[1fr_auto] sm:grid-cols-[8.5rem_1fr_auto] gap-2 items-center">
      <span className="text-sm text-slate-800 col-span-2 sm:col-span-1 flex items-center gap-1">
        {s.label}
        {removable && <button type="button" onClick={() => save(custom.filter((c) => c.key !== s.key))} disabled={busy} className="text-slate-400 hover:text-red-600 p-1" title="この入口を消す"><Trash2 size={14} /></button>}
      </span>
      <code className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded px-2 py-1.5 overflow-x-auto whitespace-nowrap min-w-0">{withSource(base, s.key)}</code>
      <button type="button" onClick={() => copy(s.key)} className={`text-xs border rounded px-3 py-1.5 flex items-center gap-1 ${copied === s.key ? "text-emerald-700 border-emerald-300 bg-emerald-50" : "text-indigo-700 border-slate-300 bg-white hover:bg-indigo-50"}`}>
        {copied === s.key ? <Check size={14} /> : <Copy size={14} />}{copied === s.key ? "コピーしました" : "コピー"}
      </button>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[100] bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-xl sm:rounded p-5 space-y-4" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="入口ごとのURL">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg text-slate-900">入口ごとのURL</h2>
            <p className="text-xs text-slate-500 mt-1">貼る場所に合ったURLを使うと、分析の「集客の入口」で、どこから来て申し込んだかが分かります。</p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 p-1" aria-label="閉じる"><X size={20} /></button>
        </div>
        <p className="text-sm text-slate-700 truncate">{ev.title}</p>
        <div className="space-y-2">
          {LINK_SOURCES.map((s) => <Row key={s.key} s={s} />)}
          {custom.map((s) => <Row key={s.key} s={s} removable />)}
        </div>
        <div className="flex gap-2">
          <input id="source-label" value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") add(); }} placeholder="入口の名前（例：商工会の会報）" maxLength={30} className="flex-1 min-w-0 border border-slate-300 rounded px-3 py-2 text-sm" />
          <button type="button" onClick={add} disabled={busy || !label.trim()} className="text-sm border border-dashed border-indigo-400 text-indigo-700 rounded px-3 py-2 flex items-center gap-1 disabled:opacity-50"><Plus size={14} />入口を足す</button>
        </div>
        {err && <p className="text-sm text-red-700" role="alert">{err}</p>}
        <p className="text-xs text-slate-500">チラシのQRは、はじめから「チラシのQR」で数えます。ふつうのURLでも、LINE・Instagram・Facebook のアプリで開いた人や、検索から来た人は分かります。</p>
      </div>
    </div>
  );
}
