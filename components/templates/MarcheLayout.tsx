// 📂 components/templates/MarcheLayout.tsx
// 📝 役割：テンプレート「マルシェ・お祭り」（theme: "marche"・2026-12-02 塙さん）。紅白の屋台の幕、手書き風の字、青と黄色
//   出店の一覧（stalls：番号・お店・売るもの・種類。種類で絞れる）。来場と出店はチケットを分けて申し込む
"use client";

import React, { useState } from "react";
import { Yusei_Magic, Zen_Maru_Gothic } from "next/font/google";
import ReservationForm from "@/components/ReservationForm";
import { type GenreProps, useGenre, useSubmit, Submitted, MapEmbed, ShareRow, ContactAndFooter, Body, yen, ticketLine } from "@/components/templates/genre/common";

const yusei = Yusei_Magic({ subsets: ["latin"], weight: "400", display: "swap", preload: false });
const maru = Zen_Maru_Gothic({ subsets: ["latin"], weight: ["500", "700", "900"], display: "swap", preload: false });

const RED = "#e63b2e", BLUE = "#1f5fbf", INK = "#2a2a2a", YELLOW = "#ffd23f";

export default function MarcheLayout({ event, tenant, eventId, tenantId }: GenreProps) {
  const g = useGenre(event);
  const s = useSubmit();
  const [cat, setCat] = useState("");
  if (s.submitted) return <Submitted event={event} reservationId={s.reservationId} tenantId={tenantId} eventId={eventId} bg="#fffdf6" accent={BLUE} font={maru.style.fontFamily} />;

  const cats = Array.from(new Set(g.stalls.map((x) => (x.category || "").trim()).filter(Boolean)));
  const shown = cat ? g.stalls.filter((x) => (x.category || "").trim() === cat) : g.stalls;
  const free = g.tickets.every((t) => Number(t.price) === 0);
  const Label = ({ children }: { children: React.ReactNode }) => <h2 className={`${yusei.className} text-2xl mb-4`} style={{ color: RED }}>{children}</h2>;

  return (
    <div className="min-h-screen" style={{ background: "#fffdf6", color: INK, fontFamily: maru.style.fontFamily }}>
      {/* 屋台の幕 */}
      <div aria-hidden className="relative h-7" style={{ background: `repeating-linear-gradient(90deg, ${RED} 0 28px, #fff 28px 56px)` }}>
        <div className="absolute left-0 right-0 -bottom-3 h-3" style={{ background: `radial-gradient(circle at 14px 0, ${RED} 13px, transparent 14px) 0 0 / 56px 12px repeat-x, radial-gradient(circle at 42px 0, #fff 13px, transparent 14px) 0 0 / 56px 12px repeat-x` }} />
      </div>

      <header className="px-5 pt-12 pb-8 text-center">
        <p className="text-sm font-bold opacity-70">{tenant?.name}</p>
        <h1 className={`${yusei.className} mt-3 text-[clamp(32px,8.6vw,60px)] leading-[1.2] max-w-3xl mx-auto`} style={{ color: BLUE, wordBreak: "keep-all", overflowWrap: "anywhere" }}>{event.title}</h1>
        {event.subtitle && <p className="mt-2 text-lg font-bold">{event.subtitle}</p>}
        <div className="mt-6 flex items-center justify-center gap-4 flex-wrap">
          <span className="inline-grid place-items-center w-28 h-28 rounded-full font-black leading-tight -rotate-6 text-sm" style={{ background: YELLOW }}>
            {g.later ? <span className="px-3">日程は<br />おってお知らせ</span> : <span><span className="block text-3xl">{g.mdSlash}</span>（{g.week}）<br />{g.start}{g.end && `〜${g.end}`}</span>}
          </span>
          {free && <span className="px-3 py-1 rounded font-bold text-white text-sm" style={{ background: "#1f9d55" }}>入場無料</span>}
        </div>
        {event.ogpImage && <img src={event.ogpImage} alt="" className="mx-auto mt-8 max-h-[50vh] w-auto max-w-full rounded border-2" style={{ borderColor: INK }} />}
      </header>

      <main className="max-w-3xl mx-auto px-5 pb-6">
        {(event.content || event.contentRich) && (
          <section className="py-8">
            <Label>どんな催し？</Label>
            <Body event={event} className="text-[15px] font-medium" />
          </section>
        )}

        {g.stalls.length > 0 && (
          <section className="py-8">
            <Label>でるお店（{g.stalls.length}店）</Label>
            {cats.length > 1 && (
              <div className="flex gap-2 flex-wrap mb-4" role="group" aria-label="種類でしぼる">
                {["", ...cats].map((c) => (
                  <button key={c || "all"} type="button" onClick={() => setCat(c)} className="text-sm px-3 py-1 rounded border-2 font-bold" style={cat === c ? { background: INK, color: "#fff", borderColor: INK } : { borderColor: INK }}>{c || "ぜんぶ"}</button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {shown.map((x, i) => (
                <div key={i} className="border-2 rounded p-3 bg-white min-w-0" style={{ borderColor: INK }}>
                  {x.no && <p className={`${yusei.className} text-sm`} style={{ color: BLUE }}>{x.no}</p>}
                  <p className="font-bold text-[15px] break-words">{x.name}</p>
                  {x.item && <p className="text-xs opacity-75 mt-0.5 break-words">{x.item}</p>}
                </div>
              ))}
            </div>
          </section>
        )}

        {g.timeSlots.length > 0 && (
          <section className="py-8">
            <Label>ステージ・時間割</Label>
            <div className="grid gap-2">
              {g.timeSlots.map((t, i) => <div key={i} className="grid grid-cols-[7em_1fr] gap-3 border-b-2 border-dashed pb-2 text-[15px]" style={{ borderColor: "#ddd" }}><b style={{ color: BLUE }}>{t.start}〜{t.end}</b><span>{t.label}</span></div>)}
            </div>
          </section>
        )}

        <section className="py-8">
          <Label>ばしょ・きまり</Label>
          <dl className="grid grid-cols-[5.5em_1fr] gap-x-3 gap-y-2 text-[15px] m-0">
            {event.venueName && (<><dt className="opacity-60">場所</dt><dd className="m-0">{event.venueName}{event.venueAddress && <span className="block text-sm opacity-70">{event.venueAddress}</span>}</dd></>)}
            {event.venueAccess && (<><dt className="opacity-60">行き方</dt><dd className="m-0 whitespace-pre-line">{event.venueAccess}</dd></>)}
            <dt className="opacity-60">料金</dt><dd className="m-0">{g.tickets.map(ticketLine).join("／")}</dd>
            {g.priceNote && (<><dt className="opacity-60">ひとこと</dt><dd className="m-0 whitespace-pre-line">{g.priceNote}</dd></>)}
          </dl>
          <MapEmbed address={event.venueAddress} className="mt-5 rounded border-2" />
        </section>

        <section id="apply" className="py-8 scroll-mt-4">
          <Label>もうしこみ</Label>
          {g.tickets.length > 1 && <p className="text-sm mb-3 opacity-80">来場と出店は、下のフォームでチケットを選んで申し込んでください。</p>}
          <ReservationForm tenantId={tenantId} eventId={eventId} event={event} tenantData={tenant || undefined} onSuccess={s.onSuccess} ctaColor={BLUE} />
          <div className="mt-8 flex justify-center"><ShareRow title={event.title} /></div>
        </section>
      </main>
      <ContactAndFooter event={event} tenant={tenant} tenantId={tenantId} font={maru.style.fontFamily} />
    </div>
  );
}
