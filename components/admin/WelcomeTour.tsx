"use client";
// 📝 役割：イベントが0件のときの管理画面の「おもてなし」（2026-12-04 塙さん）
//   すりガラスのカードの中で、できること（告知ページ・申込・カード払い・当日の受付・お礼）と作り方を、何枚かで紹介する。
//   右上の「スキップ」で最後の1枚（最初のイベントを作る）へ。スキップか最後まで見たら、この端末では次から最後の1枚だけを出す。
//   見本：https://claude.ai/artifact/PiGF1DA8WGsFe7p1jEJeNw
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Plus, LayoutTemplate, CreditCard, Wallet, ScanLine, MessageSquareText, CirclePlus, Check } from "lucide-react";

const DONE_KEY = "kz_intro_done";

function readDone() { try { return localStorage.getItem(DONE_KEY) === "1"; } catch { return false; } }
function writeDone(v: boolean) { try { v ? localStorage.setItem(DONE_KEY, "1") : localStorage.removeItem(DONE_KEY); } catch {} }

function Points({ items }: { items: string[] }) {
  return (
    <ul className="mt-4 space-y-1.5 text-sm text-slate-700">
      {items.map((t) => (
        <li key={t} className="flex gap-2 items-start"><Check size={16} strokeWidth={2.6} className="mt-0.5 shrink-0 text-indigo-600" /><span className="[word-break:auto-phrase]">{t}</span></li>
      ))}
    </ul>
  );
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="mt-4 space-y-2.5">
      {items.map((t, i) => (
        <li key={i} className="grid grid-cols-[28px_minmax(0,1fr)] gap-2.5 items-start text-[15px] leading-relaxed text-slate-800">
          <span className="grid h-7 w-7 place-items-center rounded-[4px] bg-indigo-600 text-sm font-bold text-white">{i + 1}</span>
          <span className="[word-break:auto-phrase]">{t}</span>
        </li>
      ))}
    </ol>
  );
}

function K({ children }: { children: ReactNode }) {
  return <span className="inline-block whitespace-nowrap rounded-[4px] border border-slate-300 bg-white px-1.5 text-[13px] font-bold text-slate-800">{children}</span>;
}

function Pc({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="w-full overflow-hidden rounded-md bg-white shadow-[0_24px_48px_-20px_rgba(30,30,80,0.45)]">
      <div className="flex h-4 items-center gap-1 bg-slate-100 px-2"><i className="h-1.5 w-1.5 rounded-full bg-slate-300" /><i className="h-1.5 w-1.5 rounded-full bg-slate-300" /><i className="h-1.5 w-1.5 rounded-full bg-slate-300" /></div>
      <img src={src} alt={alt} className="block h-auto w-full" />
    </div>
  );
}

function Phone({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="w-[150px] md:w-[200px] rounded-[26px] bg-slate-900 p-[7px] shadow-[0_24px_48px_-18px_rgba(30,30,80,0.55)]">
      <img src={src} alt={alt} className="block w-full rounded-[20px] aspect-[420/520] md:aspect-[420/700] object-cover object-top" />
    </div>
  );
}

function Feature({ no, title, text, children, visual }: { no: string; title: ReactNode; text: ReactNode; children?: ReactNode; visual: ReactNode }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] gap-4 md:gap-7 items-center text-left">
      <div className="order-2 md:order-1">
        <div className="mb-1.5 text-[13px] font-bold text-indigo-600">{no}</div>
        <h3 className="text-[21px] md:text-[26px] font-bold leading-snug tracking-tight text-slate-900 text-balance [word-break:auto-phrase]">{title}</h3>
        <p className="mt-2.5 text-[15px] leading-relaxed text-slate-700 [word-break:auto-phrase]">{text}</p>
        {children}
      </div>
      <div className="order-1 md:order-2 flex justify-center">{visual}</div>
    </div>
  );
}

export default function WelcomeTour({ orgName, onCreate }: { orgName?: string; onCreate: () => void }) {
  const [i, setI] = useState(0);
  const [ready, setReady] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const hello = orgName && orgName !== "絆太郎 Event Manager" ? `ようこそ、${orgName} さん` : "ようこそ";

  const tiles = [
    { icon: <LayoutTemplate size={24} />, t: "告知ページ" },
    { icon: <CreditCard size={24} />, t: "申込と参加費" },
    { icon: <Wallet size={24} />, t: "カード払い" },
    { icon: <ScanLine size={24} />, t: "当日の受付" },
    { icon: <MessageSquareText size={24} />, t: "お礼とまとめ" },
    { icon: <CirclePlus size={24} />, t: "作り方" },
  ];

  const slides: ReactNode[] = [
    <div key="hello" className="text-center">
      <img src="/icon.webp" alt="" className="mx-auto h-14 w-14 rounded-full bg-white shadow-sm" />
      <p className="mt-4 text-sm text-slate-600">{hello}</p>
      <h3 className="mt-1.5 text-[21px] md:text-[26px] font-bold tracking-tight text-slate-900 text-balance [word-break:auto-phrase]">できることとイベントの作り方を6枚でご紹介します</h3>
      <p className="mt-3 text-[15px] leading-relaxed text-slate-700 text-balance [word-break:auto-phrase]">1分ほどで見終わります。すぐに始めるときは右上の「スキップ」を押してください。</p>
      <div className="mx-auto mt-6 grid max-w-3xl grid-cols-3 md:grid-cols-6 gap-2.5">
        {tiles.map((x) => (
          <div key={x.t} className="grid justify-items-center gap-2 rounded-[4px] border border-white/90 bg-white/70 px-1 py-3.5 text-xs md:text-[13px] font-bold text-slate-800 [word-break:auto-phrase]">
            <span className="text-indigo-600">{x.icon}</span>{x.t}
          </div>
        ))}
      </div>
    </div>,

    <Feature key="lp" no="1　告知ページ" title="デザインを選ぶだけで告知ページができます" text="タイトル・日時・写真を入れると、申込フォームつきのページになります。" visual={<Pc src="/onboard/design.webp" alt="デザインを選ぶ画面" />}>
      <Points items={["デザインは15種類", "URL と QR は LINE やチラシに"]} />
    </Feature>,

    <Feature key="apply" no="2　申込と参加費" title="申込と参加費をまとめて受け付けます" text="申込が入ると、QRコードつきの確認メールが自動で届きます。" visual={<Phone src="/onboard/apply.webp" alt="申込フォーム" />}>
      <Points items={["カードもコンビニ払いも使える", "懇親会の申込も一緒に", "聞きたいことを足せる（事前アンケート）"]} />
    </Feature>,

    <Feature key="card" no="3　有料のときはカード払い" title="参加費はカードやコンビニで受け取れます" text="決済の会社と契約しなくても、受け取り口座を登録するだけで使えます。"
      visual={
        <div className="w-full max-w-[360px] rounded-md bg-white p-[18px] pb-3.5 text-sm text-slate-900 shadow-[0_24px_48px_-20px_rgba(30,30,80,0.45)]">
          <div className="mb-3 flex items-center gap-2 font-bold">参加費 3,000円のとき<span className="rounded-[4px] border border-indigo-200 px-1.5 text-[11px] text-indigo-600">例</span></div>
          <div className="flex justify-between border-t border-slate-100 py-2 tabular-nums"><span>参加者が払う</span><span>3,000円</span></div>
          <div className="flex justify-between border-t border-slate-100 py-2 tabular-nums"><span>手数料 5%<small className="text-slate-500">（決済の手数料を含む）</small></span><span>−150円</span></div>
          <div className="flex justify-between border-t border-slate-900 py-2 text-base font-bold tabular-nums"><span>口座に入る</span><span>2,850円</span></div>
          <div className="mt-2 text-xs leading-relaxed text-slate-500">毎週金曜日に入金・コンビニ払いは参加費が120円〜30万円のとき・期限は申込から3日</div>
        </div>
      }>
      <Steps items={[
        <>設定（歯車）の <K>参加費の受け取り口座</K> で、口座と本人確認を登録<small className="block text-[13px] text-slate-500">Stripe（決済の会社）の画面で入れます</small></>,
        <>イベントの「参加費の払い方」で <K>申込のときに、カードで</K> を選ぶ</>,
        <>払われた参加費は、毎週金曜日に口座へ入ります</>,
      ]} />
      <p className="mt-3.5 text-[13px] leading-relaxed text-slate-500 [word-break:auto-phrase]">手数料は参加費の5%だけ。参加者の負担はありません。カードの番号は主催者にも絆太郎にも残りません。</p>
    </Feature>,

    <Feature key="scan" no="4　当日の受付" title="当日はスマホのカメラでQRを読むだけ" text="名前と支払いの状態がすぐに出ます。アプリを入れる必要はありません。" visual={<Phone src="/onboard/scan.webp" alt="受付しました の画面" />}>
      <Points items={["受付の人数がその場でわかる", "当日の申込もその場で登録"]} />
    </Feature>,

    <Feature key="thanks" no="5　お礼とまとめ" title="終わったらお礼とまとめまで" text="お礼とアンケートは、ひな形からまとめて送れます。" visual={<Pc src="/onboard/report.webp" alt="イベントのまとめ" />}>
      <Points items={["申込の数や金額は「まとめ」の表に", "参加した人は「絆リスト」に残る"]} />
    </Feature>,

    <Feature key="howto" no="6　イベントの作り方" title="4つの手順でできあがります" text={<>作る画面では、入れる欄を順に案内します。</>} visual={<Pc src="/onboard/new.webp" alt="イベントを作る画面" />}>
      <Steps items={[
        <>右上の <K>＋ 新規イベント</K> を押す</>,
        <>イベント名と開催日を入れる<small className="block text-[13px] text-slate-500">会場・定員・参加費もここで</small></>,
        <>「デザインテーマ」で見た目を選ぶ</>,
        <>公開ステータスを <K>公開する</K> にして <K>保存する</K></>,
      ]} />
      <p className="mt-3.5 text-[13px] leading-relaxed text-slate-500 [word-break:auto-phrase]">下書きのまま保存して、あとから公開することもできます。</p>
    </Feature>,

    <div key="go" className="text-center">
      <img src="/icon.webp" alt="" className="mx-auto h-14 w-14 rounded-full bg-white shadow-sm" />
      <p className="mt-4 text-sm text-slate-600">{hello}</p>
      <h3 className="mt-2 text-2xl md:text-3xl font-bold text-slate-900 tracking-tight text-balance [word-break:auto-phrase]">最初のイベントを作りましょう</h3>
      <p className="mt-3 text-slate-600 leading-relaxed text-balance [word-break:auto-phrase]">タイトルと日時を入れるだけで、告知ページと申込フォームができあがります。</p>
      <button onClick={onCreate} className="mt-8 inline-flex items-center justify-center gap-2 rounded-[4px] bg-slate-900 px-8 py-4 text-base font-bold text-white shadow-lg hover:bg-indigo-600 transition-colors">
        <Plus size={18} strokeWidth={3} /> 最初のイベントを作る
      </button>
      <div className="mt-5 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
        <a href="/sample-event" target="_blank" rel="noopener noreferrer" className="text-indigo-700 underline underline-offset-4">申込ページの見本を見る</a>
        <a href="/guide" target="_blank" rel="noopener noreferrer" className="text-indigo-700 underline underline-offset-4">使い方を見る</a>
        <button type="button" onClick={() => { writeDone(false); setI(0); }} className="text-indigo-700 underline underline-offset-4">紹介をもう一度見る</button>
      </div>
    </div>,
  ];
  const n = slides.length;
  const last = n - 1;

  useEffect(() => { if (readDone()) setI(last); setReady(true); }, [last]);

  const go = (t: number) => {
    const k = Math.max(0, Math.min(last, t));
    if (k === last) writeDone(true);
    setI(k);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || document.querySelector(".fixed.inset-0")) return;
      if (e.key === "ArrowRight") go(i + 1);
      if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const nextLabel = i === 0 ? "見てみる" : i === last - 1 ? "はじめる" : "次へ";

  return (
    <div className="relative overflow-hidden rounded-[4px] px-0 sm:px-4 py-6 md:py-12">
      <div aria-hidden className="pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_55%,transparent_92%)]">
        <div className="absolute -left-16 top-0 h-72 w-72 rounded-full bg-cyan-300/80 blur-3xl" />
        <div className="absolute left-1/3 -top-10 h-80 w-80 rounded-full bg-indigo-400/65 blur-3xl" />
        <div className="absolute right-0 top-16 h-72 w-72 rounded-full bg-pink-400/60 blur-3xl" />
        <div className="absolute right-1/4 bottom-0 h-60 w-60 rounded-full bg-amber-300/70 blur-3xl" />
      </div>
      <div className={`relative mx-auto max-w-[940px] overflow-hidden rounded-[4px] border border-white/70 bg-white/50 backdrop-blur-2xl shadow-[0_30px_60px_-30px_rgba(50,50,93,0.35)] transition-opacity ${ready ? "opacity-100" : "opacity-0"}`}>
        <div className="flex items-center justify-between px-[18px] pt-3.5">
          <span className="text-[13px] text-slate-500 tabular-nums">{i > 0 && i < last ? `${i} / ${last - 1}` : ""}</span>
          <button type="button" onClick={() => go(last)} className={`px-1 py-1.5 text-sm text-slate-600 hover:text-slate-900 hover:underline ${i === last ? "invisible" : ""}`}>スキップ</button>
        </div>
        <div
          className="overflow-hidden"
          onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
          onTouchEnd={(e) => {
            const s = touch.current; touch.current = null; if (!s) return;
            const dx = e.changedTouches[0].clientX - s.x, dy = e.changedTouches[0].clientY - s.y;
            if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) go(i + (dx < 0 ? 1 : -1));
          }}
        >
          <div className="flex transition-transform duration-[450ms] ease-[cubic-bezier(.2,.7,.2,1)]" style={{ transform: `translateX(${-100 * i}%)` }}>
            {slides.map((s, k) => (
              <section key={k} aria-hidden={k !== i} className={`flex-[0_0_100%] min-w-0 px-[18px] md:px-7 pt-2 pb-2 md:min-h-[390px] flex flex-col justify-center ${k === last ? "py-8 md:py-10" : ""}`}>
                {s}
              </section>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 px-[18px] pb-[18px] pt-3">
          <div className={`flex gap-1.5 ${i === last ? "invisible" : ""}`}>
            {slides.map((_, k) => (
              <button key={k} type="button" aria-label={`${k + 1}枚目`} onClick={() => go(k)} className={`h-2 rounded-[4px] transition-all ${k === i ? "w-[22px] bg-indigo-600" : "w-2 bg-slate-900/20"}`} />
            ))}
          </div>
          {i !== last && (
            <div className="flex gap-2">
              {i > 0 && <button type="button" onClick={() => go(i - 1)} className="rounded-[4px] border border-slate-900/10 bg-white/75 px-4 md:px-[18px] py-2.5 text-[15px] font-bold text-slate-700">戻る</button>}
              <button type="button" onClick={() => go(i + 1)} className="rounded-[4px] bg-indigo-600 px-4 md:px-[18px] py-2.5 text-[15px] font-bold text-white hover:bg-indigo-700">{nextLabel}</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
