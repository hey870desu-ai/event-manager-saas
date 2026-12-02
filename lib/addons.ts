// 📂 lib/addons.ts
// 📝 役割：「追加で選べるもの」（懇親会など／2026-12-02 塙さん「懇親会も事前にお金もらうパターンにも」）の決まり
//   イベント：events.addOns = [{ id, name, price, preorder（申込のときに選べる）, onsite（当日に受付で足せる） }]
//   申込　　：reservations.addOns = [{ id, name, price, when: 'apply'|'onsite', pay, at }]
//     pay = with_ticket（参加費と一緒に払う＝カードなら先に、会場払いなら当日）／cash（受付で現金でもらった）／later（あとで払う）／free
//   申込のときに選んだ分は /api/reservation-addons（サーバー）で申込に付ける（申込を作るルールは変えない）

export type AddOn = { id: string; name: string; price: number; preorder?: boolean; onsite?: boolean };
export type RsvAddOn = { id: string; name: string; price: number; when: "apply" | "onsite"; pay: "with_ticket" | "cash" | "later" | "free"; at?: string };

const yen = (v: unknown) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? n : 0; };

export function eventAddOns(ev: any): AddOn[] {
  return (Array.isArray(ev?.addOns) ? ev.addOns : [])
    .filter((a: any) => a && typeof a.id === "string" && String(a.name || "").trim())
    .map((a: any) => ({ id: a.id, name: String(a.name).trim().slice(0, 40), price: yen(a.price), preorder: a.preorder !== false, onsite: a.onsite !== false }));
}

export function rsvAddOns(r: any): RsvAddOn[] {
  return (Array.isArray(r?.addOns) ? r.addOns : []).filter((a: any) => a && a.id && a.name);
}

// 申込のときに選んで、参加費と一緒に払う分
export const applyAddOnTotal = (r: any) => rsvAddOns(r).filter((a) => a.when === "apply").reduce((s, a) => s + yen(a.price), 0);
// 当日に足した分（現金でもらった・あとで払う）
export const onsiteCash = (r: any) => rsvAddOns(r).filter((a) => a.when === "onsite" && a.pay === "cash").reduce((s, a) => s + yen(a.price), 0);
export const onsiteLater = (r: any) => rsvAddOns(r).filter((a) => a.when === "onsite" && a.pay === "later").reduce((s, a) => s + yen(a.price), 0);

// 「懇親会 3,000円」のような短い書き方（メール・名簿）
export const addOnLabel = (a: { name: string; price: number }) => `${a.name}${yen(a.price) > 0 ? ` ${yen(a.price).toLocaleString()}円` : ""}`;
export const addOnsText = (r: any) => rsvAddOns(r).map(addOnLabel).join("・");
