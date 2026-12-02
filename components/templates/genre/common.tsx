// 📂 components/templates/genre/common.tsx
// 📝 役割：ジャンル別のテンプレート4つ（音楽ライブ・発表会・マルシェ・スポーツ／2026-12-02 塙さん「音楽イベントとか幅広く」）で共通の部品
//   日付の形・出演者・チケット・申込のあとの画面・地図・お問い合わせ・フッター。見た目は各テンプレートが色を渡して決める
"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Copy, Check, Facebook, Twitter } from "lucide-react";
import PayLinkBox from "@/components/PayLinkBox";
import RichText from "@/components/RichText";
import { eventDate } from "@/lib/event-date";
import { isScheduleLater, SCHEDULE_LATER_TEXT } from "@/lib/event-schedule";

export type GenreProps = { event: any; tenant: any; eventId: string; tenantId: string };

const WEEK_JA = ["日", "月", "火", "水", "木", "金", "土"];
const WEEK_EN = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

export type ProgramItem = { kind?: "piece" | "break"; title: string; composer?: string; performer?: string };
export type StallItem = { no?: string; name: string; item?: string; category?: string };

export function useGenre(event: any) {
  const later = isScheduleLater(event);
  const d = event.date && !later ? eventDate(event.date) : null;
  const lecturers: any[] = Array.isArray(event.lecturers) && event.lecturers.length > 0
    ? event.lecturers.filter((l: any) => l && (l.name || l.image))
    : event.lecturer ? [{ name: event.lecturer, title: event.lecturerTitle, image: event.lecturerImage, profile: event.lecturerProfile }] : [];
  const tickets: { id?: string; name: string; price: number }[] = Array.isArray(event.tickets) && event.tickets.length > 0
    ? event.tickets
    : [{ name: "参加費", price: event.price === "無料" ? 0 : Number(event.price) || 0 }];
  const timeSlots = String(event.timeTable || "").split("\n").map((l) => {
    const m = l.match(/^(\d{1,2}:\d{2})\s*[-〜]\s*(\d{1,2}:\d{2})\s*[:：]\s*(.+)$/);
    return m ? { start: m[1], end: m[2], label: m[3] } : null;
  }).filter(Boolean) as { start: string; end: string; label: string }[];
  const program: ProgramItem[] = Array.isArray(event.program) ? event.program.filter((p: any) => p && p.title) : [];
  const stalls: StallItem[] = Array.isArray(event.stalls) ? event.stalls.filter((s: any) => s && s.name) : [];
  const bring: string[] = String(event.bringItems || "").split("\n").map((s) => s.trim()).filter(Boolean);
  return {
    later,
    laterText: SCHEDULE_LATER_TEXT,
    year: d ? d.getFullYear() : "",
    md: d ? `${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}` : "",
    mdJa: d ? `${d.getMonth() + 1}月${d.getDate()}日` : "",
    mdSlash: d ? `${d.getMonth() + 1}/${d.getDate()}` : "",
    full: d ? `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日` : "",
    week: d ? WEEK_JA[d.getDay()] : "",
    weekEn: d ? WEEK_EN[d.getDay()] : "",
    open: event.openTime || "",
    start: event.startTime || "",
    end: event.endTime || "",
    lecturers, tickets, timeSlots, program, stalls, bring,
    priceNote: String(event.priceNote || "").trim(),
  };
}

export const yen = (n: number) => (Number(n) === 0 ? "無料" : `¥${Number(n).toLocaleString()}`);
// 「来場（無料） 無料」のように重ならない、チケットの一行
export const ticketLine = (t: { name: string; price: number }) => (Number(t.price) === 0 && /無料/.test(t.name) ? t.name : `${t.name} ${yen(t.price)}`);

export function useSubmit() {
  const [reservationId, setReservationId] = useState("");
  const onSuccess = (id: string) => { setReservationId(id); window.scrollTo({ top: 0, behavior: "smooth" }); };
  return { reservationId, submitted: !!reservationId, onSuccess };
}

// 申込のあとの画面（QR）。色はテンプレートから
export function Submitted({ event, reservationId, tenantId, eventId, bg, accent, font }: { event: any; reservationId: string; tenantId: string; eventId: string; bg: string; accent: string; font?: string }) {
  const qr = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${reservationId}`;
  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: bg, fontFamily: font }}>
      <div className="bg-white max-w-lg w-full p-8 rounded shadow-xl text-center space-y-6 text-slate-800">
        <CheckCircle2 size={56} className="mx-auto" style={{ color: accent }} />
        <h2 className="text-2xl font-bold">お申し込みが完了しました</h2>
        <div className="p-5 bg-slate-50 rounded border border-slate-100">
          <img src={qr} alt="受付のQR" className="w-40 h-40 mx-auto mb-3" />
          <p className="text-xs text-slate-600 leading-relaxed">当日は、受付でこのQRを見せてください。<br />同じQRを受付のメールでもお送りしています。</p>
        </div>
        <PayLinkBox event={event} reservationId={reservationId} />
        {(event.preSurveyFields?.length > 0 || event.preSurveyUrl) && (
          <div className="bg-slate-50 border border-slate-200 rounded p-4">
            <p className="text-sm font-bold mb-2">事前アンケートのお願い</p>
            <a href={event.preSurveyFields?.length > 0 ? `/t/${tenantId}/e/${eventId}/pre-survey?rid=${reservationId}` : event.preSurveyUrl} target="_blank" rel="noopener noreferrer" className="inline-block px-6 py-2.5 text-white font-bold rounded text-sm" style={{ background: accent }}>アンケートに答える</a>
          </div>
        )}
        <button onClick={() => window.location.reload()} className="px-8 py-3 rounded text-white font-bold" style={{ background: accent }}>ページに戻る</button>
      </div>
    </div>
  );
}

export function MapEmbed({ address, className = "" }: { address?: string; className?: string }) {
  if (!address) return null;
  return (
    <div className={`overflow-hidden aspect-video ${className}`}>
      <iframe title="地図" width="100%" height="100%" style={{ border: 0 }} loading="lazy" src={`https://www.google.com/maps?q=${encodeURIComponent(address)}&z=15&output=embed`} />
    </div>
  );
}

export function ShareRow({ title, tone = "light" }: { title: string; tone?: "light" | "dark" }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window !== "undefined" ? window.location.href : "";
  const b = tone === "dark" ? "border-white/25 text-white/80 hover:bg-white/10" : "border-black/15 text-black/70 hover:bg-black/5";
  const open = (u: string) => window.open(u, "_blank");
  return (
    <div className="flex gap-2 flex-wrap">
      <button type="button" aria-label="X で共有" onClick={() => open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`)} className={`w-9 h-9 rounded border flex items-center justify-center ${b}`}><Twitter size={15} /></button>
      <button type="button" aria-label="LINE で送る" onClick={() => open(`https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}`)} className={`h-9 px-3 rounded border text-xs font-bold ${b}`}>LINE</button>
      <button type="button" aria-label="Facebook で共有" onClick={() => open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`)} className={`w-9 h-9 rounded border flex items-center justify-center ${b}`}><Facebook size={15} /></button>
      <button type="button" onClick={() => { navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }).catch(() => {}); }} className={`h-9 px-3 rounded border text-xs flex items-center gap-1 ${b}`}>{copied ? <Check size={13} /> : <Copy size={13} />}{copied ? "コピーしました" : "URLをコピー"}</button>
    </div>
  );
}

export function ContactAndFooter({ event, tenant, tenantId, tone = "light", font }: { event: any; tenant: any; tenantId: string; tone?: "light" | "dark"; font?: string }) {
  const sub = tone === "dark" ? "text-white/60" : "text-black/55";
  return (
    <footer className={`px-5 py-10 text-sm ${sub}`} style={{ fontFamily: font }}>
      <div className="max-w-3xl mx-auto space-y-1">
        <p className="font-bold">お問い合わせ：{event.contactName || tenant?.name}</p>
        {event.contactEmail && <p>メール：{event.contactEmail}</p>}
        {event.contactPhone && <p>電話：{event.contactPhone}</p>}
      </div>
      <div className="max-w-3xl mx-auto mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs">
        <Link href={`/${tenantId}/legal`} className="underline underline-offset-4">特定商取引法に基づく表記</Link>
        <span>© {new Date().getFullYear()} {tenant?.name || ""}</span>
        <span className="opacity-60">Powered by 絆太郎</span>
      </div>
    </footer>
  );
}

// 本文（説明文）。改行をそのまま・飾りがあれば飾りつき（components/RichText.tsx）
export function Body({ event, className = "" }: { event: any; className?: string }) {
  if (!event?.content && !event?.contentRich) return null;
  return <div className={`whitespace-pre-wrap leading-[1.95] ${className}`}><RichText event={event} /></div>;
}
