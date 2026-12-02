// 📂 components/templates/RecitalLayout.tsx
// 📝 役割：テンプレート「発表会・演奏会」（theme: "recital"・2026-12-02 塙さん）。生成り色の紙に明朝、えんじの差し色
//   曲目（program：曲名・作曲者・演奏者、休憩）を並べる。講師の欄は「出演・指導」として出す
"use client";

import React from "react";
import { Shippori_Mincho, Cormorant_Garamond } from "next/font/google";
import ReservationForm from "@/components/ReservationForm";
import { type GenreProps, useGenre, useSubmit, Submitted, MapEmbed, ShareRow, ContactAndFooter, Body, yen, ticketLine } from "@/components/templates/genre/common";

const mincho = Shippori_Mincho({ subsets: ["latin"], weight: ["400", "600", "800"], display: "swap", preload: false });
const garamond = Cormorant_Garamond({ subsets: ["latin"], weight: "500", style: ["normal", "italic"], display: "swap" });

const INK = "#2b2a26", WINE = "#7a1f2b", PAPER = "#f7f5f0", RULE = "#d9d2c3";

export default function RecitalLayout({ event, tenant, eventId, tenantId }: GenreProps) {
  const g = useGenre(event);
  const s = useSubmit();
  if (s.submitted) return <Submitted event={event} reservationId={s.reservationId} tenantId={tenantId} eventId={eventId} bg={PAPER} accent={WINE} font={mincho.style.fontFamily} />;

  const Label = ({ en, ja }: { en: string; ja: string }) => (
    <div className="text-center mb-6">
      <p className={`${garamond.className} text-[15px] tracking-[0.3em]`} style={{ color: WINE }}>{en}</p>
      <h2 className="text-sm tracking-[0.2em] mt-1 opacity-70">{ja}</h2>
    </div>
  );
  let no = 0;

  return (
    <div className="min-h-screen" style={{ background: PAPER, color: INK, fontFamily: mincho.style.fontFamily }}>
      <header className="px-5 pt-14 pb-12 text-center border-b" style={{ borderColor: RULE }}>
        <p className="text-xs tracking-[0.3em] opacity-60">{tenant?.name}</p>
        {event.ogpImage && <img src={event.ogpImage} alt="" className="mx-auto mt-8 max-h-[46vh] w-auto max-w-full rounded-sm shadow-sm" />}
        <h1 className="mt-8 text-[clamp(26px,6.4vw,44px)] font-extrabold leading-[1.45] tracking-[0.06em] max-w-3xl mx-auto" style={{ wordBreak: "keep-all", overflowWrap: "anywhere" }}>{event.title}</h1>
        {event.subtitle && <p className={`${garamond.className} mt-2 text-base tracking-[0.25em] opacity-70`}>{event.subtitle}</p>}
        <div className="w-12 h-px mx-auto my-7" style={{ background: WINE }} />
        {g.later ? (
          <p className="text-[15px]">日程：{g.laterText}</p>
        ) : (
          <p className="text-[15px] leading-[2]"><span className="text-2xl font-semibold">{g.full}</span>（{g.week}）<br />{g.open && `開場 ${g.open} ・ `}開演 {g.start}</p>
        )}
        {event.venueName && <p className="mt-2 text-sm opacity-75">{event.venueName}</p>}
      </header>

      <main className="max-w-2xl mx-auto px-5">
        {g.program.length > 0 && (
          <section className="py-12 border-b" style={{ borderColor: RULE }}>
            <Label en="PROGRAM" ja="曲目" />
            <ol className="list-none p-0 m-0">
              {g.program.map((p, i) => p.kind === "break" ? (
                <li key={i} className="text-center text-xs opacity-70 py-3 border-b border-dotted" style={{ borderColor: "#c9c0ad" }}>― {p.title} ―</li>
              ) : (
                <li key={i} className="grid grid-cols-[1.8em_1fr] gap-x-2 py-3 border-b border-dotted" style={{ borderColor: "#c9c0ad" }}>
                  <span className={`${garamond.className} text-lg leading-6`} style={{ color: WINE }}>{++no}</span>
                  <span className="min-w-0">
                    <span className="block font-semibold text-[15px]">{p.title}</span>
                    {p.composer && <span className="block text-xs opacity-70 mt-0.5">{p.composer}</span>}
                    {p.performer && <span className="block text-[13px] mt-0.5">{p.performer}</span>}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {(event.content || event.contentRich) && (
          <section className="py-12 border-b" style={{ borderColor: RULE }}>
            <Label en="GREETING" ja="ごあいさつ" />
            <Body event={event} className="text-[15px]" />
          </section>
        )}

        {g.lecturers.length > 0 && (
          <section className="py-12 border-b" style={{ borderColor: RULE }}>
            <Label en="PERFORMERS" ja="出演・指導" />
            <div className="grid gap-6">
              {g.lecturers.map((p: any, i: number) => (
                <div key={i} className="flex gap-4 items-start">
                  {p.image && <img src={p.image} alt={p.name || ""} className="w-20 h-24 object-cover rounded-sm shrink-0" />}
                  <div className="min-w-0">
                    {p.title && <p className="text-xs opacity-70 whitespace-pre-line">{p.title}</p>}
                    <p className="text-lg font-semibold">{p.name}</p>
                    {p.profile && <p className="text-sm opacity-80 mt-1 leading-relaxed">{p.profile}</p>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="py-12 border-b" style={{ borderColor: RULE }}>
          <Label en="INFORMATION" ja="ご案内" />
          <dl className="grid grid-cols-[5em_1fr] gap-x-4 gap-y-3 text-[15px] m-0">
            {event.venueName && (<><dt className="opacity-60">会場</dt><dd className="m-0">{event.venueName}{event.venueAddress && <span className="block text-sm opacity-70">{event.venueAddress}</span>}</dd></>)}
            <dt className="opacity-60">入場</dt>
            <dd className="m-0">{g.tickets.map(ticketLine).join("／")}{g.priceNote && <span className="block text-sm opacity-70 whitespace-pre-line">{g.priceNote}</span>}</dd>
            {event.capacity && (<><dt className="opacity-60">定員</dt><dd className="m-0">{event.capacity}名</dd></>)}
            {event.venueAccess && (<><dt className="opacity-60">交通</dt><dd className="m-0 text-sm whitespace-pre-line">{event.venueAccess}</dd></>)}
          </dl>
          <MapEmbed address={event.venueAddress} className="mt-6 rounded-sm border" />
        </section>

        <section id="apply" className="py-12 scroll-mt-4">
          <Label en="RESERVATION" ja="お申し込み" />
          <ReservationForm tenantId={tenantId} eventId={eventId} event={event} tenantData={tenant || undefined} onSuccess={s.onSuccess} ctaColor={INK} />
          <div className="mt-8 flex justify-center"><ShareRow title={event.title} /></div>
        </section>
      </main>
      <ContactAndFooter event={event} tenant={tenant} tenantId={tenantId} font={mincho.style.fontFamily} />
    </div>
  );
}
