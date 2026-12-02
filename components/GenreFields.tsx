// 📂 components/GenreFields.tsx
// 📝 役割：イベントの編集で、ジャンル別のテンプレート（音楽ライブ・発表会・マルシェ・スポーツ／2026-12-02）に合わせた欄
//   曲目（program）・出店（stalls）・持ち物（bringItems）・料金のひとこと（priceNote）。選んだテンプレートの欄だけを出す
//   出演者は「講師・登壇者」の欄、種目は「チケット」、当日の流れは「タイムテーブル」をそのまま使う
"use client";

import React from "react";
import { Plus, Trash2, ArrowUp, ArrowDown, Music, Store, Footprints, Mic } from "lucide-react";
import type { ProgramItem, StallItem } from "@/components/templates/genre/common";

export const GENRE_THEMES = ["live", "recital", "marche", "sport"];

type Value = { theme: string; program: ProgramItem[]; stalls: StallItem[]; bringItems: string; priceNote: string };

const inp = "w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm min-w-0";

function move<T>(arr: T[], i: number, d: number) {
  const j = i + d; if (j < 0 || j >= arr.length) return arr;
  const next = [...arr]; [next[i], next[j]] = [next[j], next[i]]; return next;
}

export default function GenreFields({ value, onChange }: { value: Value; onChange: (patch: Partial<Value>) => void }) {
  const t = value.theme;
  if (!GENRE_THEMES.includes(t)) return null;
  const program = value.program || [];
  const stalls = value.stalls || [];
  const setP = (i: number, patch: Partial<ProgramItem>) => onChange({ program: program.map((p, k) => (k === i ? { ...p, ...patch } : p)) });
  const setS = (i: number, patch: Partial<StallItem>) => onChange({ stalls: stalls.map((p, k) => (k === i ? { ...p, ...patch } : p)) });
  const Icon = t === "live" ? Mic : t === "recital" ? Music : t === "marche" ? Store : Footprints;
  const title = { live: "音楽ライブの欄", recital: "発表会・演奏会の欄", marche: "マルシェ・お祭りの欄", sport: "スポーツの欄" }[t];
  const hint = {
    live: "出演者は「講師・登壇者設定」に入れると、告知ページでは LINE UP として並びます。前売・当日などの料金はチケットで分けてください。",
    recital: "出演・指導の先生は「講師・登壇者設定」に入れてください。曲目は下で順番に並べます。",
    marche: "来場と出店を分けたいときは、チケットを「来場（無料）」「出店（1区画 2,000円）」のように2つ作ってください。",
    sport: "種目はチケットで作ります（例：フル 15,000円・親子2km 2,000円）。当日の流れはタイムテーブルに入れてください。",
  }[t];

  return (
    <div className="bg-slate-900/30 p-6 rounded-xl border border-slate-800 space-y-5">
      <h3 className="text-white font-bold flex items-center gap-2 text-lg"><Icon size={20} className="text-pink-400" /> {title}</h3>
      <p className="text-xs text-slate-400 leading-relaxed">{hint}</p>

      {t === "recital" && (
        <div className="space-y-3">
          <label className="block text-xs text-slate-500">曲目（上から順に出ます）</label>
          {program.length === 0 && <p className="text-sm text-slate-500 border border-dashed border-slate-700 rounded-lg py-4 text-center">まだ曲目がありません</p>}
          {program.map((p, i) => (
            <div key={i} className={`grid gap-2 p-3 rounded-lg border ${p.kind === "break" ? "border-slate-700 border-dashed" : "border-slate-800 bg-slate-950/40"}`}>
              {p.kind === "break" ? (
                <input className={inp} value={p.title} onChange={(e) => setP(i, { title: e.target.value })} placeholder="休憩 15分" aria-label="休憩の書き方" />
              ) : (
                <div className="grid md:grid-cols-3 gap-2">
                  <input className={inp} value={p.title} onChange={(e) => setP(i, { title: e.target.value })} placeholder="曲名（例：エリーゼのために）" aria-label="曲名" />
                  <input className={inp} value={p.composer || ""} onChange={(e) => setP(i, { composer: e.target.value })} placeholder="作曲者（例：ベートーヴェン）" aria-label="作曲者" />
                  <input className={inp} value={p.performer || ""} onChange={(e) => setP(i, { performer: e.target.value })} placeholder="演奏者（例：小学5年）" aria-label="演奏者" />
                </div>
              )}
              <div className="flex gap-1 justify-end">
                <button type="button" onClick={() => onChange({ program: move(program, i, -1) })} className="p-1.5 text-slate-400 hover:text-white" title="上へ"><ArrowUp size={14} /></button>
                <button type="button" onClick={() => onChange({ program: move(program, i, 1) })} className="p-1.5 text-slate-400 hover:text-white" title="下へ"><ArrowDown size={14} /></button>
                <button type="button" onClick={() => onChange({ program: program.filter((_, k) => k !== i) })} className="p-1.5 text-slate-400 hover:text-red-400" title="消す"><Trash2 size={14} /></button>
              </div>
            </div>
          ))}
          <div className="flex gap-2 flex-wrap">
            <button type="button" onClick={() => onChange({ program: [...program, { kind: "piece", title: "" }] })} className="text-sm px-3 py-2 rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 flex items-center gap-1"><Plus size={14} />曲を足す</button>
            <button type="button" onClick={() => onChange({ program: [...program, { kind: "break", title: "休憩 15分" }] })} className="text-sm px-3 py-2 rounded-lg border border-dashed border-slate-700 text-slate-300 hover:bg-slate-800 flex items-center gap-1"><Plus size={14} />休憩を足す</button>
          </div>
        </div>
      )}

      {t === "marche" && (
        <div className="space-y-3">
          <label className="block text-xs text-slate-500">出店（種類を入れると、告知ページで種類ごとに絞れます）</label>
          {stalls.length === 0 && <p className="text-sm text-slate-500 border border-dashed border-slate-700 rounded-lg py-4 text-center">まだ出店がありません</p>}
          {stalls.map((x, i) => (
            <div key={i} className="grid grid-cols-[4.5rem_1fr] md:grid-cols-[4.5rem_1fr_1fr_8rem_auto] gap-2 items-center p-3 rounded-lg border border-slate-800 bg-slate-950/40">
              <input className={inp} value={x.no || ""} onChange={(e) => setS(i, { no: e.target.value })} placeholder="A-01" aria-label="番号" />
              <input className={inp} value={x.name} onChange={(e) => setS(i, { name: e.target.value })} placeholder="お店の名前" aria-label="お店の名前" />
              <input className={`${inp} col-span-2 md:col-span-1`} value={x.item || ""} onChange={(e) => setS(i, { item: e.target.value })} placeholder="売るもの（例：天然酵母のパン）" aria-label="売るもの" />
              <input className={inp} value={x.category || ""} onChange={(e) => setS(i, { category: e.target.value })} placeholder="種類（たべもの）" aria-label="種類" list="genre-stall-cats" />
              <button type="button" onClick={() => onChange({ stalls: stalls.filter((_, k) => k !== i) })} className="p-1.5 text-slate-400 hover:text-red-400 justify-self-end" title="消す"><Trash2 size={14} /></button>
            </div>
          ))}
          <datalist id="genre-stall-cats"><option value="たべもの" /><option value="のみもの" /><option value="雑貨" /><option value="体験" /><option value="ステージ" /></datalist>
          <button type="button" onClick={() => onChange({ stalls: [...stalls, { no: "", name: "", item: "", category: "" }] })} className="text-sm px-3 py-2 rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800 flex items-center gap-1"><Plus size={14} />出店を足す</button>
        </div>
      )}

      {t === "sport" && (
        <div>
          <label className="block text-xs text-slate-500 mb-2" htmlFor="genre-bring">持ち物（1行に1つ）</label>
          <textarea id="genre-bring" rows={4} className={`${inp} resize-none`} value={value.bringItems} onChange={(e) => onChange({ bringItems: e.target.value })} placeholder={"運動のできる服\n飲みもの\nタオル"} />
        </div>
      )}

      <div>
        <label className="block text-xs text-slate-500 mb-2" htmlFor="genre-price-note">料金のひとこと（料金の下に出ます）</label>
        <textarea id="genre-price-note" rows={2} className={`${inp} resize-none`} value={value.priceNote} onChange={(e) => onChange({ priceNote: e.target.value })}
          placeholder={t === "live" ? "別にドリンク代 600円がかかります" : t === "recital" ? "未就学のお子さまもご入場いただけます" : t === "marche" ? "小雨は決行。中止はこのページとメールでお知らせします" : "参加費には保険料が含まれます"} />
      </div>
    </div>
  );
}
