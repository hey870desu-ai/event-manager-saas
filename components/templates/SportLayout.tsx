// 📂 components/templates/SportLayout.tsx
// 📝 役割：テンプレート「スポーツ・体を動かす」（theme: "sport"・2026-12-02 塙さん）。紺とオレンジ、斜めの線、太い斜めの字
//   種目＝チケット（名前・参加費）、持ち物（bringItems：1行に1つ）、当日の流れ＝タイムテーブル
"use client";

import React from "react";
import { Anton, Noto_Sans_JP } from "next/font/google";
import ReservationForm from "@/components/ReservationForm";
import { type GenreProps, useGenre, useSubmit, Submitted, MapEmbed, ShareRow, ContactAndFooter, Body, yen } from "@/components/templates/genre/common";

const anton = Anton({ subsets: ["latin"], weight: "400", display: "swap" });
const noto = Noto_Sans_JP({ subsets: ["latin"], weight: ["400", "700", "900"], display: "swap", preload: false });

const NAVY = "#10151f", ORANGE = "#ff6a00";

export default function SportLayout({ event, tenant, eventId, tenantId }: GenreProps) {
  const g = useGenre(event);
  const s = useSubmit();
  if (s.submitted) return <Submitted event={event} reservationId={s.reservationId} tenantId={tenantId} eventId={eventId} bg={NAVY} accent={ORANGE} font={noto.style.fontFamily} />;

  const Label = ({ children }: { children: React.ReactNode }) => (
    <h2 className="flex items-center gap-2 text-xl font-black italic mb-4"><span aria-hidden className="w-5 h-[7px] -skew-x-[30deg]" style={{ background: ORANGE }} />{children}</h2>
  );

  return (
    <div className="min-h-screen bg-white" style={{ color: NAVY, fontFamily: noto.style.fontFamily }}>
      <header className="relative overflow-hidden text-white" style={{ background: NAVY, clipPath: "polygon(0 0, 100% 0, 100% 90%, 0 100%)" }}>
        <div aria-hidden className="absolute inset-0 opacity-90" style={{ background: `repeating-linear-gradient(-62deg, transparent 0 22px, ${ORANGE} 22px 30px, transparent 30px 70px)`, WebkitMaskImage: "linear-gradient(90deg, transparent 52%, #000 78%)", maskImage: "linear-gradient(90deg, transparent 52%, #000 78%)" }} />
        <div className="relative max-w-5xl mx-auto px-5 pt-10 pb-20 md:pt-16 md:pb-28">
          <p className={`${anton.className} tracking-[0.25em] text-sm`} style={{ color: ORANGE }}>{g.year ? `${g.year} ` : ""}{tenant?.name}</p>
          <h1 className="mt-3 text-[clamp(30px,8vw,64px)] font-black italic leading-[1.15] -skew-x-6 max-w-[16em]" style={{ wordBreak: "keep-all", overflowWrap: "anywhere" }}>{event.title}</h1>
          {event.subtitle && <p className="mt-3 text-base md:text-lg opacity-90">{event.subtitle}</p>}
          <div className="mt-6 flex gap-6 flex-wrap text-sm">
            {g.later ? <p>日程：{g.laterText}</p> : (
              <div><span className={`${anton.className} block text-4xl leading-none`}>{g.md}</span>{g.week}曜日 {g.start}{g.end && `〜${g.end}`}</div>
            )}
            {event.venueName && <div className="self-end">{event.venueName}</div>}
          </div>
          <a href="#apply" className="mt-7 inline-block px-7 py-3.5 rounded font-black italic text-white" style={{ background: ORANGE }}>申し込む</a>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5">
        {event.ogpImage && <img src={event.ogpImage} alt="" className="w-full h-auto rounded mt-6" />}

        {(event.content || event.contentRich) && (
          <section className="py-9 border-b border-slate-200">
            <Label>大会について</Label>
            <Body event={event} className="text-[15px]" />
          </section>
        )}

        <section className="py-9 border-b border-slate-200">
          <Label>種目と参加費</Label>
          <div className="overflow-x-auto">
            <table className="w-full text-[15px] tabular-nums border-collapse">
              <thead><tr className="text-xs text-slate-500"><th className="text-left font-normal py-2 border-b border-slate-200">種目</th><th className="text-right font-normal py-2 border-b border-slate-200">参加費</th></tr></thead>
              <tbody>{g.tickets.map((t, i) => <tr key={i}><td className="py-2.5 border-b border-slate-200 font-bold">{t.name}</td><td className="py-2.5 border-b border-slate-200 text-right">{yen(t.price)}</td></tr>)}</tbody>
            </table>
          </div>
          {g.priceNote && <p className="text-sm text-slate-600 mt-3 whitespace-pre-line">{g.priceNote}</p>}
          {event.capacity && <p className="text-sm text-slate-600 mt-1">定員 {event.capacity}名</p>}
        </section>

        {g.bring.length > 0 && (
          <section className="py-9 border-b border-slate-200">
            <Label>持ち物</Label>
            <ul className="grid grid-cols-2 gap-2 m-0 p-0 list-none text-[15px]">
              {g.bring.map((b, i) => <li key={i}><span className="font-black mr-1" style={{ color: ORANGE }}>✓</span>{b}</li>)}
            </ul>
          </section>
        )}

        {g.timeSlots.length > 0 && (
          <section className="py-9 border-b border-slate-200">
            <Label>当日の流れ</Label>
            <div className="grid">
              {g.timeSlots.map((t, i) => <div key={i} className="grid grid-cols-[4.2em_1fr] gap-3 py-2 pl-3 border-l-[3px] text-[15px]" style={{ borderColor: ORANGE }}><b className={anton.className + " font-normal tracking-wide"}>{t.start}</b><span>{t.label}</span></div>)}
            </div>
          </section>
        )}

        {event.venueName && (
          <section className="py-9 border-b border-slate-200">
            <Label>会場</Label>
            <p className="font-bold">{event.venueName}</p>
            {event.venueAddress && <p className="text-sm text-slate-600 mt-1">{event.venueAddress}</p>}
            {event.venueAccess && <p className="text-sm text-slate-600 mt-2 whitespace-pre-line">{event.venueAccess}</p>}
            <MapEmbed address={event.venueAddress} className="mt-4 rounded border border-slate-200" />
          </section>
        )}

        <section id="apply" className="py-10 scroll-mt-4">
          <Label>申し込む</Label>
          <ReservationForm tenantId={tenantId} eventId={eventId} event={event} tenantData={tenant || undefined} onSuccess={s.onSuccess} ctaColor={ORANGE} />
          <div className="mt-8"><ShareRow title={event.title} /></div>
        </section>
      </main>
      <ContactAndFooter event={event} tenant={tenant} tenantId={tenantId} />
    </div>
  );
}
