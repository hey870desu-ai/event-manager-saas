// 📂 components/admin/SourceTable.tsx
// 📝 役割：「集客の入口」の表（入口ごとの見た数・申込数・申込率）。分析の画面（暗い色）とイベントのまとめ（白い紙）で使う
//   見た数＝events.pageViewsBySource、申込＝キャンセル以外の申込の source（lib/traffic-source.ts）
//   入口を記録する前（SOURCE_START より前）の申込は数えない
import { SOURCE_START, sourceLabel, type SourceLink } from "@/lib/traffic-source";

type Row = { key: string; label: string; views: number; apps: number };

const toDay = (v: any): string => {
  const ms = v?.toMillis?.() ?? (v?.seconds ? v.seconds * 1000 : typeof v === "string" ? Date.parse(v) : 0);
  return ms ? new Date(ms + 9 * 3600e3).toISOString().slice(0, 10) : "";
};

export function sourceRows(events: any[], reservations: any[]): { rows: Row[]; views: number; apps: number; known: number } {
  const ids = new Set(events.map((e) => e.id));
  const custom: SourceLink[] = events.flatMap((e) => (Array.isArray(e.sourceLinks) ? e.sourceLinks : []));
  const m = new Map<string, Row>();
  const row = (k: string) => {
    if (!m.has(k)) m.set(k, { key: k, label: sourceLabel(k, custom), views: 0, apps: 0 });
    return m.get(k)!;
  };
  for (const e of events) {
    const by = e.pageViewsBySource;
    if (by && typeof by === "object") for (const [k, n] of Object.entries(by)) if (Number(n) > 0) row(k).views += Number(n);
  }
  for (const r of reservations) {
    if (!ids.has(r.eventId) || r.status === "cancelled") continue;
    if (r.source) row(String(r.source)).apps += 1;
    else if (toDay(r.createdAt) >= SOURCE_START) row("unknown").apps += 1;
  }
  const rows = Array.from(m.values()).sort((a, b) => (a.key === "unknown" ? 1 : b.key === "unknown" ? -1 : b.apps - a.apps || b.views - a.views));
  const views = rows.reduce((s, r) => s + r.views, 0);
  const apps = rows.reduce((s, r) => s + r.apps, 0);
  const known = rows.filter((r) => r.key !== "unknown").reduce((s, r) => s + r.views, 0);
  return { rows, views, apps, known };
}

const rate = (a: number, v: number) => (v > 0 ? `${((a / v) * 100).toFixed(1)}%` : "—");

export default function SourceTable({ events, reservations, tone = "dark" }: { events: any[]; reservations: any[]; tone?: "dark" | "light" }) {
  const { rows, views, apps, known } = sourceRows(events, reservations);
  const dark = tone === "dark";
  const maxApps = Math.max(1, ...rows.map((r) => r.apps));
  const c = dark
    ? { head: "text-slate-400", cell: "text-slate-200", line: "border-slate-800", bar: "bg-slate-800", fill: "bg-indigo-500", note: "text-slate-500", foot: "text-white" }
    : { head: "text-slate-500", cell: "text-slate-800", line: "border-slate-200", bar: "bg-slate-100", fill: "bg-indigo-500", note: "text-slate-500", foot: "text-slate-900" };
  if (rows.length === 0) {
    return <p className={`text-sm ${c.note}`}>入口ごとの数は、{SOURCE_START.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, "$1年$2月$3日")}から数えはじめました。ページが見られると、ここに出ます。</p>;
  }
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums min-w-[520px]">
          <thead>
            <tr className={`text-xs ${c.head}`}>
              <th className="text-left font-normal py-2 pr-3">入口</th>
              <th className="text-right font-normal py-2 px-3">見た数</th>
              <th className="text-left font-normal py-2 px-3 w-[32%]">申込</th>
              <th className="text-right font-normal py-2 px-3">申込数</th>
              <th className="text-right font-normal py-2 pl-3">申込率</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className={`border-t ${c.line} ${c.cell}`}>
                <td className="py-2 pr-3 whitespace-nowrap">{r.label}</td>
                <td className="py-2 px-3 text-right">{r.views.toLocaleString()}</td>
                <td className="py-2 px-3"><div className={`h-2 rounded ${c.bar} overflow-hidden`}><div className={`h-full ${c.fill}`} style={{ width: `${(r.apps / maxApps) * 100}%` }} /></div></td>
                <td className="py-2 px-3 text-right">{r.apps.toLocaleString()}</td>
                <td className="py-2 pl-3 text-right">{rate(r.apps, r.views)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className={`border-t ${c.line} ${c.foot}`}>
              <td className="py-2 pr-3">合計</td>
              <td className="py-2 px-3 text-right">{views.toLocaleString()}</td>
              <td />
              <td className="py-2 px-3 text-right">{apps.toLocaleString()}</td>
              <td className="py-2 pl-3 text-right">{rate(apps, views)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className={`text-xs mt-2 ${c.note}`}>
        入口が分かった割合 {views > 0 ? Math.round((known / views) * 100) : 0}%。見た数は1台の端末につき1日1回、申込は最初に来た入口で数えます。
      </p>
    </div>
  );
}
