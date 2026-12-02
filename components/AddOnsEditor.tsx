// 📂 components/AddOnsEditor.tsx
// 📝 役割：イベントの編集の「追加で選べるもの」（懇親会・お弁当など／lib/addons.ts・2026-12-02 塙さん）
//   申込のときに選べる（参加費と一緒に払う）か、当日に受付で足せるかを、それぞれ決める
"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";
import type { AddOn } from "@/lib/addons";

const inp = "bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm min-w-0";

export default function AddOnsEditor({ value, onChange }: { value: AddOn[]; onChange: (v: AddOn[]) => void }) {
  const list = value || [];
  const set = (i: number, patch: Partial<AddOn>) => onChange(list.map((a, k) => (k === i ? { ...a, ...patch } : a)));
  return (
    <div className="mt-6 md:col-span-2 space-y-3">
      <label className="text-sm font-bold text-slate-300 block">追加で選べるもの（懇親会・お弁当など）</label>
      <p className="text-xs text-slate-500">申込のときに選んでもらうと、参加費と一緒に払ってもらえます（カード・コンビニのときは先に）。当日に受付で足すこともできます。</p>
      {list.map((a, i) => (
        <div key={a.id} className="grid grid-cols-[1fr_7rem_auto] md:grid-cols-[1fr_8rem_auto_auto_auto] gap-2 items-center p-3 rounded-lg border border-slate-800 bg-slate-950/40">
          <input className={inp} value={a.name} onChange={(e) => set(i, { name: e.target.value })} placeholder="懇親会" aria-label="名前" maxLength={40} />
          <input className={inp} type="number" min={0} step={100} value={a.price} onChange={(e) => set(i, { price: Math.max(0, Math.round(Number(e.target.value) || 0)) })} aria-label="金額（円）" />
          <button type="button" onClick={() => onChange(list.filter((_, k) => k !== i))} className="p-1.5 text-slate-400 hover:text-red-400 justify-self-end md:order-last" title="消す"><Trash2 size={14} /></button>
          <label className="col-span-3 md:col-span-1 flex items-center gap-1.5 text-xs text-slate-300 whitespace-nowrap"><input type="checkbox" checked={a.preorder !== false} onChange={(e) => set(i, { preorder: e.target.checked })} />申込のときに選べる</label>
          <label className="col-span-3 md:col-span-1 flex items-center gap-1.5 text-xs text-slate-300 whitespace-nowrap"><input type="checkbox" checked={a.onsite !== false} onChange={(e) => set(i, { onsite: e.target.checked })} />当日に受付で足せる</label>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...list, { id: `a${Math.random().toString(36).slice(2, 8)}`, name: "", price: 0, preorder: true, onsite: true }])} className="w-full py-2.5 border-2 border-dashed border-slate-800 hover:border-indigo-500/50 rounded-xl text-slate-500 hover:text-indigo-400 text-sm font-bold flex items-center justify-center gap-2"><Plus size={16} />追加で選べるものを足す</button>
    </div>
  );
}
