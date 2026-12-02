// 📂 components/admin/Reception.tsx
// 📝 役割：QR受付（app/admin/scan）で、その場の変更に対応する画面（2026-12-02 塙さん）
//   ・当日キャンセル（status: cancelled・cancelKind: sameday）。返金はここではしない（管理者が参加者リストから）
//   ・飛び込み参加（名前とチケットだけで追加して、そのまま受付）
//   ・当日に足せるもの（懇親会など）を足す。お金は「現金でもらった」「あとで払う」
//   ・「あとで払う」にしたものを、あとで「もらった」にする
"use client";

import React, { useState } from "react";
import { addDoc, collection, doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { X } from "lucide-react";
import { db } from "@/lib/firebase";
import { eventAddOns, rsvAddOns, addOnLabel, type RsvAddOn } from "@/lib/addons";

const box = "fixed inset-0 z-[200] bg-black/60 flex items-end sm:items-center justify-center";
const panel = "bg-[#151926] border border-slate-700 w-full sm:max-w-md max-h-[90vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-5 space-y-4 text-white";
const inp = "w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-white text-[15px] outline-none focus:border-indigo-500";
const yen = (n: number) => (n > 0 ? `${n.toLocaleString()}円` : "無料");

function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="grid grid-flow-col auto-cols-fr border border-slate-700 rounded-lg overflow-hidden" role="group">
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)} className={`py-2 text-sm ${value === v ? "bg-indigo-600 text-white" : "bg-slate-900 text-slate-300"}`}>{l}</button>
      ))}
    </div>
  );
}

function Head({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <h2 className="text-lg font-bold">{title}</h2>
      <button type="button" onClick={onClose} aria-label="閉じる" className="text-slate-400 hover:text-white p-1"><X size={20} /></button>
    </div>
  );
}

// ───── 1人の画面（当日キャンセル・懇親会を足す） ─────
export function PersonModal({ event, eventId, person, me, onClose, onToast }: { event: any; eventId: string; person: any; me: string; onClose: () => void; onToast: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [pay, setPay] = useState<"cash" | "later">("cash");
  const ref = doc(db, "events", eventId, "reservations", person.id);
  const mine = rsvAddOns(person);
  const canAdd = eventAddOns(event).filter((a) => a.onsite && !mine.some((m) => m.id === a.id));
  const cancelled = person.status === "cancelled";
  const paidByCard = !!person.stripeSessionId && person.paymentStatus === "paid";
  const run = async (fn: () => Promise<void>, msg: string) => {
    setBusy(true);
    try { await fn(); onToast(msg); onClose(); } catch (e) { console.error(e); onToast("保存できませんでした。もう一度お試しください"); } finally { setBusy(false); }
  };
  const addOn = (a: { id: string; name: string; price: number }) => run(async () => {
    const item: RsvAddOn = { id: a.id, name: a.name, price: a.price, when: "onsite", pay: a.price > 0 ? pay : "free", at: new Date().toISOString() };
    await updateDoc(ref, { addOns: [...mine, item] });
  }, `${a.name}を足しました${a.price > 0 ? `（${pay === "cash" ? "現金でもらった" : "あとで払う"}）` : ""}`);
  const markPaid = (id: string) => run(async () => {
    await updateDoc(ref, { addOns: mine.map((m) => (m.id === id ? { ...m, pay: "cash", at: new Date().toISOString() } : m)) });
  }, "もらったにしました");

  return (
    <div className={box} onClick={onClose}>
      <div className={panel} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`${person.name} さん`}>
        <Head title={`${person.name} さん`} onClose={onClose} />
        <dl className="grid grid-cols-[6em_1fr] gap-x-3 gap-y-1.5 text-sm m-0">
          <dt className="text-slate-400">チケット</dt><dd className="m-0">{person.selectedTicket || "—"}{person.walkIn ? "（飛び込み）" : ""}</dd>
          <dt className="text-slate-400">状態</dt><dd className="m-0">{cancelled ? "キャンセル" : person.checkedIn || person.status === "attended" ? "来た" : "まだ"}</dd>
          {person.stripeSessionId && (<><dt className="text-slate-400">参加費</dt><dd className="m-0">{person.paymentStatus === "paid" ? `カードで払い済み（${yen(Number(person.paidAmount) || 0)}）` : person.paymentStatus === "refunded" ? "返金済み" : "支払いを待っている"}</dd></>)}
          {person.payLater && (<><dt className="text-slate-400">参加費</dt><dd className="m-0 flex items-center gap-2">あとで払う{!cancelled && <button type="button" disabled={busy} onClick={() => run(async () => { await updateDoc(ref, { payLater: false, paidLaterAt: new Date().toISOString() }); }, "参加費をもらったにしました")} className="text-xs border border-slate-600 rounded px-2 py-0.5 hover:bg-slate-800">もらった</button>}</dd></>)}
          <dt className="text-slate-400">追加</dt>
          <dd className="m-0 space-y-1">
            {mine.length === 0 ? "なし" : mine.map((m) => (
              <div key={m.id} className="flex items-center gap-2 flex-wrap">
                <span>{addOnLabel(m)}</span>
                <span className="text-xs text-slate-400">{m.when === "apply" ? (m.pay === "free" ? "（申込のとき）" : "（申込のとき・参加費と一緒）") : m.pay === "cash" ? "（現金でもらった）" : m.pay === "later" ? "（あとで払う）" : ""}</span>
                {m.pay === "later" && !cancelled && <button type="button" disabled={busy} onClick={() => markPaid(m.id)} className="text-xs border border-slate-600 rounded px-2 py-0.5 hover:bg-slate-800">もらった</button>}
              </div>
            ))}
          </dd>
        </dl>

        {!cancelled && canAdd.length > 0 && (
          <div className="space-y-2 border-t border-slate-800 pt-4">
            <p className="text-sm text-slate-300">当日に足す</p>
            {canAdd.some((a) => a.price > 0) && <Seg value={pay} options={[["cash", "現金でもらった"], ["later", "あとで払う"]]} onChange={setPay} />}
            <div className="grid gap-2">
              {canAdd.map((a) => <button key={a.id} type="button" disabled={busy} onClick={() => addOn(a)} className="w-full py-2.5 rounded-lg border border-indigo-500/60 text-indigo-200 hover:bg-indigo-500/10 text-sm">{addOnLabel(a)} を足す</button>)}
            </div>
          </div>
        )}

        <div className="border-t border-slate-800 pt-4 space-y-2">
          {cancelled ? (
            <button type="button" disabled={busy} onClick={() => run(async () => { await updateDoc(ref, { status: person.price > 0 && !person.stripeSessionId ? "on_site" : "confirmed", cancelKind: null, cancelledAt: null, cancelledBy: null }); }, "キャンセルを取り消しました")} className="w-full py-2.5 rounded-lg border border-slate-600 text-sm hover:bg-slate-800">キャンセルを取り消す</button>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={() => run(async () => { await updateDoc(ref, { status: "cancelled", checkedIn: false, cancelKind: "sameday", cancelledAt: new Date().toISOString(), cancelledBy: me }); }, `${person.name} さんを当日キャンセルにしました`)} className="w-full py-2.5 rounded-lg border border-red-500/60 text-red-300 text-sm hover:bg-red-500/10">当日キャンセルにする</button>
              {paidByCard && <p className="text-xs text-slate-400">カードでもらった参加費の返金は、管理者が参加者リストの「キャンセル者」から行います。</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ───── 飛び込み参加 ─────
export function WalkInModal({ event, eventId, me, onClose, onToast }: { event: any; eventId: string; me: string; onClose: () => void; onToast: (m: string) => void }) {
  const tickets: { id?: string; name: string; price: number }[] = Array.isArray(event?.tickets) && event.tickets.length > 0 ? event.tickets : [{ name: "通常参加", price: event?.price === "無料" ? 0 : Number(event?.price) || 0 }];
  const onsiteAddOns = eventAddOns(event).filter((a) => a.onsite);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [ti, setTi] = useState(0);
  const [pay, setPay] = useState<"cash" | "later">("cash");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const t = tickets[ti] || tickets[0];
  const price = Math.max(0, Math.round(Number(t?.price) || 0));
  const extra = onsiteAddOns.filter((a) => picked.includes(a.id));
  const total = price + extra.reduce((s, a) => s + a.price, 0);

  const save = async () => {
    const n = name.trim();
    if (!n) { setErr("お名前を入れてください"); return; }
    const mail = email.trim();
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { setErr("メールの形を確かめてください"); return; }
    setBusy(true); setErr("");
    try {
      // 申込を作るルール（firestore.rules）に合わせて作り、受付と飛び込みの印はそのあとで付ける
      const created = await addDoc(collection(db, "events", eventId, "reservations"), {
        tenantId: String(event.tenantId || ""), eventId, eventTitle: String(event.title || ""),
        contactName: String(event.contactName || "運営事務局"), contactEmail: String(event.contactEmail || ""), contactPhone: String(event.contactPhone || ""),
        name: n.slice(0, 100), email: mail.slice(0, 300), phone: "", type: "offline", customAnswers: {}, notes: "",
        selectedTicket: String(t?.name || ""), status: price > 0 ? "on_site" : "confirmed",
        createdAt: serverTimestamp(), emailed: false, checkedIn: false, price,
      });
      const now = new Date().toISOString();
      const addOns: RsvAddOn[] = extra.map((a) => ({ id: a.id, name: a.name, price: a.price, when: "onsite", pay: a.price > 0 ? pay : "free", at: now }));
      await updateDoc(created, {
        checkedIn: true, status: "attended", attendedAt: now, walkIn: true, walkInBy: me,
        ...(addOns.length ? { addOns } : {}),
        ...(price > 0 && pay === "later" ? { payLater: true } : {}),
      });
      onToast(`${n} さんを追加して受付しました`);
      onClose();
    } catch (e) {
      console.error(e); setErr("保存できませんでした。もう一度お試しください");
    } finally { setBusy(false); }
  };

  const cap = Number(event?.capacity) || 0;
  return (
    <div className={box} onClick={onClose}>
      <div className={panel} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="飛び込み参加を追加">
        <Head title="飛び込み参加を追加" onClose={onClose} />
        <div>
          <label className="text-xs text-slate-400 block mb-1" htmlFor="walk-name">お名前（いるのはこれだけ）</label>
          <input id="walk-name" className={inp} value={name} onChange={(e) => setName(e.target.value)} placeholder="例：中村 優" autoFocus />
        </div>
        <div>
          <label className="text-xs text-slate-400 block mb-1" htmlFor="walk-ticket">チケット</label>
          <select id="walk-ticket" className={inp} value={ti} onChange={(e) => setTi(Number(e.target.value))}>
            {tickets.map((x, i) => <option key={i} value={i}>{x.name} {yen(Number(x.price) || 0)}</option>)}
          </select>
        </div>
        <div>
          <label className="text-xs text-slate-400 block mb-1" htmlFor="walk-mail">メール（あとでもよい・入れるとお礼のメールが届きます）</label>
          <input id="walk-mail" type="email" className={inp} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="例：name@example.com" />
        </div>
        {onsiteAddOns.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs text-slate-400">追加</p>
            {onsiteAddOns.map((a) => (
              <label key={a.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={picked.includes(a.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id)))} />
                {addOnLabel(a)}
              </label>
            ))}
          </div>
        )}
        {total > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs text-slate-400">お金（合計 {yen(total)}）</p>
            <Seg value={pay} options={[["cash", "現金でもらった"], ["later", "あとで払う"]]} onChange={setPay} />
          </div>
        )}
        {cap > 0 && <p className="text-xs text-slate-500">定員 {cap}名。超えていても追加できます。</p>}
        {err && <p className="text-sm text-red-300" role="alert">{err}</p>}
        <button type="button" disabled={busy} onClick={save} className="w-full py-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 font-bold disabled:opacity-60">追加して受付する</button>
      </div>
    </div>
  );
}
