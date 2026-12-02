// 📂 components/templates/LiveLayout.tsx
// 📝 役割：テンプレート「音楽ライブ」（theme: "live"・2026-12-02 塙さん）。黒い背景にピンクと水色、英字の大きな題名
//   出演者＝講師・登壇者の欄（写真・名前・ひとこと）、料金＝チケット、料金のひとこと（priceNote：ドリンク代など）
"use client";

import React from "react";
import { Anton, Dela_Gothic_One, Noto_Sans_JP } from "next/font/google";
import ReservationForm from "@/components/ReservationForm";
import { type GenreProps, useGenre, useSubmit, Submitted, MapEmbed, ShareRow, ContactAndFooter, Body, yen } from "@/components/templates/genre/common";

const anton = Anton({ subsets: ["latin"], weight: "400", display: "swap" });
const dela = Dela_Gothic_One({ subsets: ["latin"], weight: "400", display: "swap", preload: false });
const noto = Noto_Sans_JP({ subsets: ["latin"], weight: ["400", "700"], display: "swap", preload: false });

const PINK = "#ff2e88", CYAN = "#00e5ff";
const swatch = [`linear-gradient(135deg, ${PINK}, #6c2bd9)`, `linear-gradient(135deg, ${CYAN}, #1c4fd8)`, "linear-gradient(135deg, #ffd23f, #ff6a00)"];

export default function LiveLayout({ event, tenant, eventId, tenantId }: GenreProps) {
  const g = useGenre(event);
  const s = useSubmit();
  if (s.submitted) return <Submitted event={event} reservationId={s.reservationId} tenantId={tenantId} eventId={eventId} bg="#0b0b10" accent={PINK} font={noto.style.fontFamily} />;

  const Label = ({ children }: { children: React.ReactNode }) => <h2 className={`${anton.className} text-[15px] tracking-[0.25em] mb-4`} style={{ color: PINK }}>{children}</h2>;

  return (
    <div className="min-h-screen text-[#ecebf3]" style={{ background: "#0b0b10", fontFamily: noto.style.fontFamily }}>
      {/* ヒーロー */}
      <header className="relative overflow-hidden" style={{ background: `radial-gradient(120% 70% at 100% 0%, rgba(255,46,136,.55), transparent 60%), radial-gradient(90% 60% at 0% 100%, rgba(0,229,255,.35), transparent 60%), #0b0b10` }}>
        <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ background: "repeating-linear-gradient(0deg, rgba(255,255,255,.035) 0 1px, transparent 1px 3px)" }} />
        <div className="relative max-w-5xl mx-auto px-5 pt-8 pb-12 md:pt-14 md:pb-20 grid md:grid-cols-[1.2fr_1fr] gap-8 items-end">
          <div className="min-w-0">
            <p className="text-[11px] tracking-[0.25em] opacity-75 uppercase">{tenant?.name} presents</p>
            <h1 className={`${dela.className} mt-4 text-[clamp(34px,9vw,72px)] leading-[1.08]`} style={{ wordBreak: "keep-all", overflowWrap: "anywhere" }}>{event.title}</h1>
            {event.subtitle && <p className="mt-3 text-base md:text-lg opacity-85">{event.subtitle}</p>}
            {g.later ? (
              <p className="mt-6 text-sm">日程：{g.laterText}</p>
            ) : (
              <div className={`${anton.className} mt-6 flex items-baseline gap-3 flex-wrap`}>
                <span className="text-[clamp(44px,12vw,84px)] leading-none" style={{ color: CYAN }}>{g.md}</span>
                <span className="text-base md:text-lg tracking-[0.08em]">{g.weekEn}{g.open ? ` / OPEN ${g.open}` : ""}{g.start ? ` START ${g.start}` : ""}</span>
              </div>
            )}
            {event.venueName && <p className="mt-2 text-sm opacity-80">{event.venueName}</p>}
            <a href="#apply" className="mt-7 inline-block px-7 py-3.5 rounded text-white font-bold" style={{ background: PINK }}>チケットを申し込む</a>
          </div>
          {event.ogpImage && (
            <div className="min-w-0 rounded overflow-hidden border border-white/10">
              <img src={event.ogpImage} alt="" className="w-full h-auto object-cover" />
            </div>
          )}
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5">
        {/* 出演者 */}
        {g.lecturers.length > 0 && (
          <section className="py-10 border-b border-white/10">
            <Label>LINE UP</Label>
            <div className="grid gap-4">
              {g.lecturers.map((p: any, i: number) => (
                <div key={i} className="grid grid-cols-[72px_1fr] gap-4 items-center pb-4 border-b border-white/10 last:border-0">
                  {p.image ? <img src={p.image} alt={p.name || ""} className="w-[72px] h-[72px] rounded object-cover" /> : <div className="w-[72px] h-[72px] rounded" style={{ background: swatch[i % 3] }} />}
                  <div className="min-w-0">
                    <p className={`${dela.className} text-lg`}>{p.name}</p>
                    {(p.title || p.profile) && <p className="text-xs opacity-70 mt-1 whitespace-pre-line">{[p.title, p.profile].filter(Boolean).join("\n")}</p>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* 説明 */}
        {(event.content || event.contentRich) && (
          <section className="py-10 border-b border-white/10">
            <Label>ABOUT</Label>
            <Body event={event} className="text-[15px] opacity-90" />
          </section>
        )}

        {/* タイムテーブル */}
        {g.timeSlots.length > 0 && (
          <section className="py-10 border-b border-white/10">
            <Label>TIME TABLE</Label>
            <div className="grid gap-2">
              {g.timeSlots.map((t, i) => (
                <div key={i} className="grid grid-cols-[7.5em_1fr] gap-3 text-sm"><span className={`${anton.className} tracking-wider`} style={{ color: CYAN }}>{t.start}–{t.end}</span><span>{t.label}</span></div>
              ))}
            </div>
          </section>
        )}

        {/* チケット */}
        <section className="py-10 border-b border-white/10">
          <Label>TICKET</Label>
          <div className="grid grid-cols-2 gap-3">
            {g.tickets.map((t, i) => (
              <div key={i} className="border border-white/15 rounded p-4 min-w-0">
                <p className="text-xs opacity-75">{t.name}</p>
                <p className={`${anton.className} text-3xl mt-1 text-white`}>{yen(t.price)}</p>
              </div>
            ))}
          </div>
          {g.priceNote && <p className="text-xs opacity-75 mt-3 whitespace-pre-line">{g.priceNote}</p>}
          {event.capacity && <p className="text-xs opacity-75 mt-1">定員 {event.capacity}名</p>}
        </section>

        {/* 会場 */}
        {event.venueName && (
          <section className="py-10 border-b border-white/10">
            <Label>ACCESS</Label>
            <p className="font-bold">{event.venueName}</p>
            {event.venueAddress && <p className="text-sm opacity-75 mt-1">{event.venueAddress}</p>}
            {event.venueAccess && <p className="text-sm opacity-75 mt-2 whitespace-pre-line">{event.venueAccess}</p>}
            <MapEmbed address={event.venueAddress} className="mt-4 rounded border border-white/10" />
          </section>
        )}

        {/* 申込 */}
        <section id="apply" className="py-12 scroll-mt-4">
          <Label>ENTRY</Label>
          <ReservationForm tenantId={tenantId} eventId={eventId} event={event} tenantData={tenant || undefined} onSuccess={s.onSuccess} ctaColor={PINK} />
          <div className="mt-8"><ShareRow title={event.title} tone="dark" /></div>
        </section>
      </main>
      <ContactAndFooter event={event} tenant={tenant} tenantId={tenantId} tone="dark" />
    </div>
  );
}
