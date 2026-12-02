// 📂 app/guide/page.tsx
// 📝 役割：絆太郎でできること・使い方（画面の写真つき）。準備 → 申込 → 当日 → 終わったあと → 次のご案内 の順に並べる
//   写真は手元で、架空の主催者「ひだまりケア勉強会（見本）」と架空の参加者のデータで撮った（public/guide/*.webp）
//   カード払いの参加者の画面（#cardpay）だけは、本番の「申込ページの見本」のイベントに見本の参加者を入れて撮った（2026-11-03）
//   参加費の受け取り方は「自分の決済（Square・PayPay・振込）＝#ownpay」と「絆太郎のカード決済（Stripe）＝#cardpay」に分けて書く
//   （2026-11-06 塙さん：自分の PayPay や Square と、絆太郎の Stripe を使うところを分けた方が分かりやすい）
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, CalendarPlus, ClipboardList, HelpCircle, Mail, MousePointerClick, QrCode, Send, UserPlus } from "lucide-react";
import { Part, Phone, Phones, Screen, Steps } from "@/components/guide/GuideShots";

export const metadata: Metadata = {
  title: "できること・使い方",
  description: "絆太郎でできることを、画面の写真でご案内します。告知ページと申込フォームの作成、受付のメール、事前・事後アンケート、当日のQR受付、イベントのまとめ、参加者の名簿まで。",
  alternates: { canonical: "https://www.event-manager.app/guide" },
};

const ORANGE = "#D97757";

// 1つの機能：見出し・説明・開き方・写真
function Feature({ id, title, path, children, media, side = false }: { id?: string; title: string; path?: string; children: ReactNode; media?: ReactNode; side?: boolean }) {
  return (
    <div id={id} className={`scroll-mt-24 py-10 md:py-14 border-t border-slate-200 first:border-t-0 ${side ? "md:grid md:grid-cols-[minmax(0,1fr)_auto] md:gap-12 md:items-start" : ""}`}>
      <div className={side ? "" : "max-w-3xl"}>
        <h3 className="text-xl md:text-2xl font-bold text-slate-900 leading-snug mb-4 text-balance [word-break:auto-phrase]">{title}</h3>
        <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-3">{children}</div>
        {path && (
          <p className="mt-4 flex items-start gap-2 text-sm text-slate-500">
            <MousePointerClick size={16} className="mt-[3px] shrink-0" style={{ color: ORANGE }} aria-hidden />
            <span>開き方：{path}</span>
          </p>
        )}
      </div>
      {media && <div className={side ? "mt-8 md:mt-0" : "mt-8"}>{media}</div>}
    </div>
  );
}

// 参加費の受け取り方の箱（自分の決済／絆太郎のカード決済）。項目ごとに「名前」と「中身」
function PayWay({ title, note, rows, href, more }: { title: string; note: string; rows: [string, ReactNode][]; href: string; more: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 text-sm leading-relaxed">
      <p className="text-base font-bold text-slate-900">{title}</p>
      <p className="mt-1 text-slate-500">{note}</p>
      <dl className="mt-4 space-y-3">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-slate-500">{k}</dt>
            <dd className="mt-0.5 text-slate-700">{v}</dd>
          </div>
        ))}
      </dl>
      <a href={href} className="mt-4 inline-flex items-center gap-1 underline underline-offset-4" style={{ color: ORANGE }}>{more}<ArrowRight size={14} aria-hidden /></a>
    </div>
  );
}

function Section({ id, step, title, lead, children }: { id: string; step: string; title: string; lead: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 py-12 md:py-16">
      <div className="mb-2 flex items-center gap-3">
        <span className="inline-flex items-center justify-center w-9 h-9 rounded-full text-white text-sm font-bold" style={{ background: ORANGE }}>{step}</span>
        <h2 className="text-2xl md:text-3xl font-bold text-slate-900">{title}</h2>
      </div>
      <p className="text-slate-600 leading-relaxed md:pl-12">{lead}</p>
      <div className="mt-4">{children}</div>
    </section>
  );
}

const FLOW = [
  { id: "prepare", step: "1", title: "準備", text: "告知のページと申込フォームを作る", icon: <CalendarPlus size={20} /> },
  { id: "apply", step: "2", title: "申込", text: "受付のメールと参加者リスト、事前アンケート", icon: <Mail size={20} /> },
  { id: "checkin", step: "3", title: "当日", text: "QRコードで受付する", icon: <QrCode size={20} /> },
  { id: "after", step: "4", title: "終わったあと", text: "事後アンケートと、イベントのまとめ", icon: <ClipboardList size={20} /> },
  { id: "next", step: "5", title: "次のご案内", text: "参加者の名簿から、お知らせを送る", icon: <Send size={20} /> },
  { id: "admins", step: "6", title: "管理者と料金", text: "管理画面に入る人を増やす・入れ替える", icon: <UserPlus size={20} /> },
  { id: "faq", step: "Q", title: "よくある質問", text: "入金の時期、メールが届かない、キャンセル、定員など", icon: <HelpCircle size={20} /> },
];

export default function GuidePage() {
  return (
    <div className="min-h-screen bg-[#FAF8F5] text-slate-800" style={{ fontFamily: '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", sans-serif' }}>
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
            <img src="/icon.webp" alt="" className="h-7 w-7 object-contain" />
            <span>絆太郎</span>
          </Link>
          <nav className="flex items-center gap-1 sm:gap-3 text-sm">
            <Link href="/blog" className="hidden sm:inline px-2 text-slate-600 hover:text-slate-900">ブログ</Link>
            <Link href="/#pricing" className="hidden sm:inline px-2 text-slate-600 hover:text-slate-900">料金</Link>
            <Link href="/login" className="px-2 text-slate-600 hover:text-slate-900">ログイン</Link>
            <Link href="/register" className="px-3 py-2 rounded-lg text-white font-bold" style={{ background: ORANGE }}>無料で始める</Link>
          </nav>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4">
        {/* はじめに */}
        <div className="pt-12 md:pt-16 pb-6">
          <p className="text-sm font-bold mb-3" style={{ color: ORANGE }}>使い方のご案内</p>
          <h1 className="text-3xl md:text-[2.6rem] font-bold text-slate-900 leading-tight">絆太郎でできること</h1>
          <p className="mt-5 text-base md:text-lg text-slate-700 leading-[1.9] max-w-3xl">
            申込の受付から、当日の受付、アンケート、次のご案内まで。イベントの前から後までを、実際の画面の写真でご案内します。
          </p>
          <p className="mt-3 text-sm text-slate-500">写真の主催者・講師・参加者は、すべて架空の見本です。カード払いの参加者の画面は、トップページの「申込ページの見本」（運営会社の見本のイベント）に見本の参加者を入れて撮りました。</p>

          <nav aria-label="もくじ" className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {FLOW.map(f => (
              <a key={f.id} href={`#${f.id}`} className="group flex items-start gap-3 rounded-xl bg-white border border-slate-200 p-4 hover:border-orange-300 hover:shadow-md transition-all">
                <span className="mt-0.5 inline-flex items-center justify-center w-9 h-9 rounded-lg bg-orange-50 shrink-0" style={{ color: ORANGE }}>{f.icon}</span>
                <span>
                  <span className="block font-bold text-slate-900">{f.step}. {f.title}</span>
                  <span className="block text-sm text-slate-600 leading-relaxed mt-0.5">{f.text}</span>
                </span>
              </a>
            ))}
          </nav>
        </div>

        <div className="py-6">
          <Screen name="admin-top" alt="管理画面のトップ。イベントごとのカードに、参加者リスト・QR表示・結果・まとめ・CSV・チラシなどのボタンが並ぶ" />
          <p className="mt-3 text-sm text-slate-500">管理画面のトップ。イベントごとのカードから、ほとんどの操作ができます。</p>
        </div>

        <Section id="prepare" step="1" title="準備" lead="イベント名・日時・会場・内容を入れると、告知のページと申込フォームができます。">
          <Feature id="theme" title="デザインを選ぶだけで、告知のページができます" path="管理画面の「＋新規イベント」（作ったイベントは、カードを押すと直せます）"
            media={<div className="space-y-8"><div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-6"><Phone fluid name="theme-medical" alt="Medical のデザインの告知ページ" /><Phone fluid name="theme-pop" alt="Pop のデザインの告知ページ" /><Phone fluid name="theme-editorial" alt="Editorial のデザインの告知ページ" /><Phone fluid name="theme-nature" alt="Nature のデザインの告知ページ" /></div><Part name="editor-theme" alt="イベントの編集のデザインテーマ。15種類から選ぶ" /></div>}>
            <p>15種類のデザインから選べます。医療・福祉向け、やわらかいポップ、雑誌風のほか、音楽ライブ、発表会・演奏会、マルシェ・お祭り、スポーツ向けもあります。イベントの雰囲気に合わせて切り替えられます。</p><p>音楽ライブなどのジャンル向けのデザインを選ぶと、編集の画面に、そのジャンルに合わせた欄が出ます。発表会は曲目、マルシェは出店の一覧、スポーツは持ち物を入れられます。出演者は「講師・登壇者」、種目や前売・当日の料金は「チケット」で作ります。</p>
            <p>スマホでもパソコンでも読みやすい形で表示されます。講師の紹介やタイムスケジュール、会場の地図も入ります。</p>
            <p>公開したイベントのページは、Google などの検索にも出ます。会員だけの研修などで出したくないときは、イベントの編集の「公開ステータス」の下にある「検索に出さない」に印を付けます。</p>
          </Feature>

          <Feature id="form" title="申込フォームの質問を、自由に足せます" path="イベントの編集の「申し込みフォームの質問設定」" side
            media={<Phones><Phone name="apply-form" alt="申込フォーム。職種・懇親会の出欠の質問と、お支払い・キャンセルの案内" /></Phones>}>
            <p>お名前・メールアドレス・電話番号のほかに、職種や所属、懇親会の出欠など、聞きたいことを足せます。答え方は、1行・複数行・プルダウン・チェックボックスから選べます。</p>
            <p>申込フォームには、金額とお支払いの方法、キャンセルの決まりも表示されます。</p>
            <Part name="editor-questions" alt="申し込みフォームの質問設定。質問ごとに答え方と選択肢を決める" />
          </Feature>

          <Feature id="payment" title="参加費と、お支払いの方法" path="イベントの編集の「チケット・参加費設定」「参加費の払い方」「キャンセル・返金ポリシー」"
            media={<div className="space-y-6"><Part name="editor-tickets" alt="チケットを一般・学生に分け、参加費の払い方の3つから事前のお支払いを選び、お支払いのリンクと振込先の案内を入れた画面" /><div className="max-w-xl"><Part name="editor-cancel" alt="キャンセル・返金ポリシー。開催日の7日前まで100%、2日前まで50%を返金" /></div></div>}>
            <p>「一般」「学生」のように、金額の違うチケットを作れます。</p>
            <p>参加費の受け取り方は、大きく2通りです。お金が絆太郎を通るかどうかで分かれます。</p>
            <div className="grid gap-4 sm:grid-cols-2 items-start">
              <PayWay title="自分の決済で受け取る" note="お金は絆太郎を通りません" href="#ownpay" more="くわしく" rows={[
                ["使うもの", "当日の現金、お持ちの Square・PayPay・STORES などの支払いのリンク、振込"],
                ["準備", "Square・PayPay などは、主催者が各社で登録します。絆太郎での登録はいりません。"],
                ["「参加費の払い方」で選ぶもの", "「当日、会場で払っていただく」か「申込のあと、事前に払っていただく」"],
                ["入金", "主催者の決済サービスや口座に、直接入ります。"],
                ["払われたかの確かめ", "主催者が確かめます。事前のときは、参加者リストで「支払い済み」に印を付けます。"],
                ["絆太郎の手数料", "かかりません（決済サービスの手数料は、各社の決まりのとおりです）。"],
                ["キャンセルの返金", "主催者が、決済サービスの返金の機能や振込で返します。"],
              ]} />
              <PayWay title="絆太郎のカード決済で受け取る" note="お金は絆太郎を通ります" href="#cardpay" more="写真つきの流れ" rows={[
                ["使うもの", "絆太郎のカード決済（Stripe）。参加者は申込のときにカードで払います。"],
                ["準備", "右上の歯車（設定）の「参加費の受け取り口座」で、Stripe の口座と本人確認を登録します。"],
                ["「参加費の払い方」で選ぶもの", "「申込のときに、カードで払っていただく」"],
                ["入金", "絆太郎が受け取り、払われてから4営業日たったあとの金曜日に、受け取り口座へ振り込みます。"],
                ["払われたかの確かめ", "自動で「決済済み」になります。"],
                ["絆太郎の手数料", "参加費の5%（決済の手数料を含む）。参加者からはいただきません。"],
                ["キャンセルの返金", "受付のメールからキャンセルすると、カードへ自動で返金します。"],
              ]} />
            </div>
            <p className="rounded-lg border border-slate-200 bg-white p-4 text-sm leading-relaxed">Square や PayPay を登録しても、絆太郎のカード決済にはなりません。絆太郎のカード決済は、設定の「参加費の受け取り口座」から登録します。</p>
            <p>キャンセル・返金の決まり（例：7日前まで全額）を決めると、申込フォームに表示されます。</p>
          </Feature>

          <Feature id="ownpay" title="自分の Square・PayPay・振込で受け取る" path="イベントの編集の「参加費の払い方」（「申込のあと、事前に払っていただく」）" side
            media={<Phones><Phone name="apply-complete" alt="申込の完了画面。参加証のQRコード、参加費のお支払いのお願い、事前アンケートのボタン" /></Phones>}>
            <p>お金は絆太郎を通らず、お使いの決済サービスや口座に直接入ります。絆太郎の手数料はかかりません。</p>
            <Steps items={[
              [1, <>Square・PayPay・STORES などに登録して、支払いのリンクを作っておきます（振込だけなら、いりません）。</>],
              [2, <>イベントの編集の「参加費の払い方」で「申込のあと、事前に払っていただく」を選び、チケットごとに支払いのリンクを入れます。「お支払いの案内」には、期限や振込先を書きます。</>],
              [3, <>申込の完了画面と受付のメールに、お支払いのお願いとリンクが出ます。</>],
              [4, <>入金を確かめたら、参加者リストで「未確認」を押して「支払い済み」にします。</>],
            ]} />
            <p>当日に会場で受け取るときは、「当日、会場で払っていただく」を選びます。現金や、お持ちの Square などで受け取っても、お金は絆太郎を通りません。</p>
            <p>キャンセルのときは、主催者から、決済サービスの返金の機能や振込で返してください。</p>
          </Feature>

          <Feature id="cardpay" title="絆太郎のカード決済（Stripe）で受け取る" path="右上の歯車（設定）の「参加費の受け取り口座」と、イベントの編集の「参加費の払い方」"
            media={<div className="space-y-14">
              <div className="space-y-6">
                <p className="text-sm font-bold text-slate-500">主催者の準備</p>
                <div className="grid gap-6 sm:grid-cols-2 items-start max-w-3xl">
                  <Part name="card-setup" alt="設定の有料イベントの決済設定。参加費の受け取り口座（カード払い）が「まだ」で、受け取りの口座を登録するのボタン" marks={[[1, 88, 594, 392, 80]]} />
                  <Part name="card-ready" alt="登録が済んだあとの参加費の受け取り口座。「使えます」と、入金の記録を見る（Stripe）のボタン" />
                </div>
                <div className="max-w-2xl"><Part name="editor-paycard" alt="イベントの編集の参加費の払い方。申込のときに、カードで払っていただくを選んだところ" marks={[[2, 12, 138, 1132, 116]]} /></div>
                <div className="max-w-3xl text-[15px] md:text-base text-slate-700 leading-[1.9]">
                  <Steps items={[
                    [1, <>設定の「参加費の受け取り口座」で「受け取りの口座を登録する」を押し、Stripe（決済の会社）の画面で、口座と代表者の本人確認などを入れます。登録が済むと「使えます」になります。</>],
                    [2, <>イベントの編集の「参加費の払い方」で「申込のときに、カードで払っていただく」を選びます。</>],
                  ]} />
                </div>
              </div>

              <div className="space-y-10">
                <div>
                  <p className="text-sm font-bold text-slate-500">参加者の流れ</p>
                  <p className="mt-2 text-sm text-slate-500 leading-relaxed">トップページのいちばん下の「<Link href="/sample-event" className="underline underline-offset-4" style={{ color: ORANGE }}>申込ページの見本</Link>」で、実際に申し込んで試せます（100円。受付のメールからキャンセルすると返金されます）。</p>
                </div>
                <div className="md:grid md:grid-cols-[auto_minmax(0,1fr)] md:gap-10 md:items-start space-y-6 md:space-y-0">
                  <div className="flex flex-wrap justify-center gap-5"><Phone name="card-form-top" alt="スマホの申込フォーム（上）。チケットと、お名前・メールアドレス・電話番号・会社名" marks={[[1, 35, 226, 530, 117], [2, 35, 446, 530, 701]]} /><Phone name="card-form-bottom" alt="スマホの申込フォーム（下）。お支払いとキャンセルの案内、同意のチェック、申し込むボタン" marks={[[3, 35, 27, 530, 585], [4, 35, 652, 530, 184], [5, 35, 934, 530, 107]]} /></div>
                  <div className="text-[15px] md:text-base text-slate-700 leading-[1.9]">
                    <p className="font-bold text-slate-900 mb-3">申込フォーム</p>
                    <Steps items={[
                      [1, <>チケットを選びます。金額が出ます。</>],
                      [2, <>お名前・メールアドレス・電話番号などを入れます。</>],
                      [3, <>お支払いの方法と時期、キャンセル・返金の決まりが出ます。</>],
                      [4, <>プライバシーポリシーへの同意にチェックを入れます。</>],
                      [5, <>「100円で申し込む」（参加費の金額が出ます）を押すと、Stripe の決済の画面に移ります。</>],
                    ]} />
                  </div>
                </div>
                <div className="md:grid md:grid-cols-[auto_minmax(0,1fr)] md:gap-10 md:items-start space-y-6 md:space-y-0">
                  <div className="w-full md:w-[520px]"><Part name="card-checkout" alt="Stripe の決済の画面。イベント名と金額、決済手段のカードとカード番号などの欄、支払うボタン" marks={[[1, 34, 72, 388, 88], [2, 575, 252, 396, 418], [3, 575, 677, 396, 72]]} /></div>
                  <div className="text-[15px] md:text-base text-slate-700 leading-[1.9]">
                    <p className="font-bold text-slate-900 mb-3">Stripe の決済の画面</p>
                    <Steps items={[
                      [1, <>申し込んだイベント・チケットと金額が出ます。</>],
                      [2, <>カード番号・有効期限・セキュリティコード・カード名義を入れます。Apple Pay・Google Pay なども使えます（お使いの端末によって出ます）。</>],
                      [3, <>「支払う」を押すと決済されます。</>],
                    ]} />
                    <p className="mt-3 text-sm text-slate-500">メールアドレスは、申込フォームで入れたものが入ります（写真では隠しています）。</p>
                  </div>
                </div>
                <div className="md:grid md:grid-cols-[auto_minmax(0,1fr)] md:gap-10 md:items-start space-y-6 md:space-y-0">
                  <div className="flex justify-center"><Phone name="card-thanks" alt="スマホの申込完了のページ。お申し込み完了と、受講票のQRコード（写真は見本）" marks={[[1, 44, 254, 511, 413]]} /></div>
                  <div className="text-[15px] md:text-base text-slate-700 leading-[1.9]">
                    <p className="font-bold text-slate-900 mb-3">申込完了</p>
                    <Steps items={[
                      [1, <>当日の受付で使う受講票のQRコードが出ます（写真のQRは見本です）。同時に受付のメールが届き、お支払いは「クレジットカード決済済」と出ます。</>],
                    ]} />
                    <p className="mt-3">キャンセルは、受付のメールのリンクから参加者がします。キャンセル・返金の決まりに沿って、カードへ自動で返金します。</p>
                  </div>
                </div>
              </div>
            </div>}>
            <p>Square・PayPay などとは別の、絆太郎のカード決済です。設定の「参加費の受け取り口座」で、Stripe（決済の会社）の口座を登録して使います。</p>
            <p>参加者は、申込のときに Stripe の画面で、カードで払います。払い終わると申込が確定し、受付のメールが届きます。</p>
            <p>受け取った参加費から5%（決済の手数料を含む）を引いて、主催者の受け取り口座へ振り込みます。例えば参加費 5,000円なら、4,750円が入ります。参加者からは手数料をいただきません。</p>
            <p>振り込むのは毎週金曜日です。払われてから4営業日（土日祝を除く）たつと振り込める状態になり、その次の金曜日に振り込みます。口座に入るまで、だいたい1〜2週間です。初めて受け取るときだけ、1回目は7日〜2週間ほどかかります。<a href="#faq" className="underline underline-offset-4" style={{ color: ORANGE }}>よくある質問</a>もご覧ください。</p>
            <p>返金したときも、5%の手数料は戻りません。</p>
            <p>参加者は、Stripe の画面で、カードのほかにコンビニでも払えます（参加費が120円〜30万円のとき）。くわしくは<a href="#konbini" className="underline underline-offset-4" style={{ color: ORANGE }}>コンビニ払い</a>をご覧ください。</p>
          </Feature>

          <Feature id="konbini" title="参加者は、コンビニでも払えます" path="イベントの編集の「参加費の払い方」で「申込のときに、カードで払っていただく」を選んだイベント"
            media={<div className="md:grid md:grid-cols-2 md:gap-8 md:items-start space-y-6 md:space-y-0">
              <Part name="konbini-checkout" alt="Stripe の決済の画面で、決済手段のコンビニ決済を選んだところ。氏名と電話番号の欄、使えるコンビニ（メールアドレスは隠しています）" marks={[[1, 594, 328, 332, 215]]} />
              <Part name="konbini-voucher" alt="コンビニのお支払いの案内のページ。金額とお支払いの期限、コンビニごとの番号と払い方（番号は隠しています）" marks={[[2, 52, 362, 696, 66]]} />
            </div>}>
            <p>絆太郎のカード決済で受け取るイベントでは、参加者は Stripe の決済の画面で、カードのほかに「コンビニ決済」も選べます。主催者の準備はいりません。</p>
            <Steps items={[
              [1, <>決済の画面で「コンビニ決済」を選び、お名前などを入れて進みます。</>],
              [2, <>支払番号と期限が出ます。同じ内容が「お支払いのご案内」のメールでも届きます。</>],
            ]} />
            <p>使えるのは、ファミリーマート・ローソン・ミニストップ・セイコーマートです。期限は申込から3日です。</p>
            <p>払われるまでは、参加者リストに「コンビニ払い待ち」と出ます。払われると自動で「決済済み」になり、参加者に受付のメールが届きます。期限までに払われないと、申込は自動で取り消され、参加者に取り消しのメールが届きます。</p>
            <p>参加費が120円より安いか、30万円より高いチケットでは、コンビニは出ません（Stripe の決まり）。手数料はカードと同じ5%です。</p>
          </Feature>

          <Feature id="flyer" title="チラシを作る" path="イベントのカードの「チラシ」" side
            media={<div className="w-full md:w-[380px]"><Part name="flyer" alt="イベントの内容から作ったA4のチラシ。下に申込ページのQRコード" /></div>}>
            <p>イベントの内容から、A4のチラシを作ります。申込ページのQRコードも入ります。</p>
            <p>そのまま印刷するか、PDFで保存してメールやSNSで配れます。</p>
          </Feature>

          <Feature id="copy" title="次回の準備は「コピー」で" path="イベントのカードの右上（申込フォーム・コピー）と、下の「URL」"
            media={<Part name="event-card" alt="イベントのカード。右上に申込フォームとコピーのボタン、下にURLや公開ページのボタン" />}>
            <p>定例会や連続講座は、イベントのカードのコピーのボタンで、同じ内容の次回分を作れます。日付と会場だけ直せば準備ができます。</p>
            <p>「URL」は告知のページのアドレスを、「申込フォーム」は申込フォームだけのページのアドレスをコピーします。申込フォームだけのページは、LINE（Lステップなど）のボタンにも貼れます。</p>
          </Feature>
        </Section>

        <Section id="apply" step="2" title="申込" lead="申込があると、参加者には受付のメールが自動で届き、主催者の参加者リストにすぐ入ります。">
          <Feature id="mail" title="受付のメールが、自動で届きます" path="イベントの編集の「自動返信メール設定」"
            media={<div className="md:grid md:grid-cols-[auto_minmax(0,1fr)] md:gap-8 md:items-start space-y-8 md:space-y-0"><Phones><Phone name="apply-complete" alt="申込の完了画面。参加証のQRコード、参加費のお支払いのお願い、事前アンケートのボタン" /></Phones><Part name="editor-mail" alt="自動返信メールの見え方。主催者からのお知らせ、事前アンケートのボタン、QRコードとカレンダーとキャンセルのリンク" /></div>}>
            <p>申込の完了画面と受付のメールに、当日の受付で使うQRコード（参加証）が出ます。持ち物や駐車場など、主催者からのお知らせを書き添えられます。</p>
            <p>メールには、カレンダーへの追加とキャンセルのリンクも入ります。事前に払っていただくイベントでは、お支払いのリンクと案内も出ます。</p>
          </Feature>

          <Feature id="list" title="参加者リスト" path="イベントのカードの「参加者リスト」"
            media={<Screen name="participants" alt="参加者リスト。受付・お名前・お支払い（支払い済み）・チケットの一覧と、売上予定・支払い済み・支払い未確認の合計" />}>
            <p>申込はすぐに一覧に入ります。チケット、お支払い、受付の状況が分かります。CSVでExcelに出すこともできます。</p>
            <p>事前に払っていただくイベントでは、「未確認」を押すと「支払い済み」になり、下に支払い済みと未確認の金額が出ます。</p>
          </Feature>

          <Feature id="presurvey" title="事前アンケート" path="イベントの編集の「事前アンケート」"
            media={<div className="md:grid md:grid-cols-[minmax(0,1fr)_auto] md:gap-8 md:items-start space-y-8 md:space-y-0"><Part name="editor-presurvey" alt="事前アンケートの設定。困っている場面（チェックボックス）と講師への質問（自由入力）" /><Phones><Phone name="presurvey" alt="参加者が答える事前アンケートの画面" /></Phones></div>}>
            <p>申込のあとに、聞いておきたいこと（困っていること、講師への質問など）を集められます。申込の完了画面と受付のメールに、回答のボタンが出ます。</p>
            <p>集まった答えは、当日の進め方や資料づくりの参考になります。</p>
          </Feature>

          <Feature id="remind" title="リマインドやお礼のメールを送る・予約する" path="参加者リストの「メール送信」"
            media={<Screen name="mail-send" alt="メール送信。お礼・リマインド・チケット（QR）・事後アンケートのひな形と、全員か受付済みのみか、今すぐ送信か予約配信かを選ぶ。いちばん下に「控えを自分にも送る」と「自分にテスト送信」" />}>
            <p>参加者に一斉にメールを送れます。「お礼」「リマインド」「チケット（QR）」「事後アンケート」のひな形があります。</p>
            <p>日時を決めて予約もできます。1週間前と前日のご案内を、先に予約しておくと安心です。送ったメールと予約したメールは、配信履歴に残ります。</p>
            <p>送る前に「自分にテスト送信」を押すと、届く形を自分のメールで見られます。「控えを自分にも送る」に印があると、参加者に送るとき、同じメールが自分にも1通届きます。予約したときは、予約の時刻に届きます。申込をしなくても受け取れます。</p>
          </Feature>

          <Feature id="delivery" title="送ったメールが届いたか・返信がどこに届くか" path="参加者リストの「配信履歴」の「詳細」"
            media={<Part name="mail-delivery" alt="送信済みメールの詳細。返信先と、1人ずつ「届いた」「届かなかった」「確かめ中」が並ぶ" />}>
            <p>送ったメールごとに「届いた 16・届かなかった 1」のように出ます。「詳細」を押すと、1人ずつ分かります。絆リストとお知らせメールの配信履歴でも見られます。</p>
            <p>「届いた」は、相手のメールサーバーが受け取ったことです。迷惑メールのフォルダに入ることはあるので、「届いていない」と言われたら、迷惑メールのフォルダも見ていただくようご案内ください。</p>
            <p>打ち間違いのアドレスでも、その先が実際にあるアドレスだと「届いた」になります。たとえば gmail.com を gmil.com と打つと、gmil.com という別のところが受け取ります。「届いていない」と言われたら、アドレスの綴りも見てください。</p>
            <p>「届かなかった」は、アドレスの打ち間違いや、携帯電話のメールがパソコンからのメールを受け取らない設定になっているときなどです。正しいアドレスを伺うか、受け取りの設定をお願いしてください。</p>
            <p>参加者がメールに返信すると、イベントの「問い合わせメール」に届きます。空のときは、送った方のメールアドレスに届きます。返信先は、メールを送る画面のいちばん下に出ます。</p>
          </Feature>
        </Section>

        <Section id="checkin" step="3" title="当日" lead="受付は、参加者のQRコードを読み取るだけです。">
          <Feature title="QRコードで受付する" path="管理画面の「当日受付」で、イベントを選ぶ" side
            media={<Phones><Phone name="checkin" alt="当日受付の画面。カメラで読むボタン、QRコードの入力、名前で探して受付するボタン" /><Phone name="checkin-camera" alt="カメラでQRコードを読んだあとの画面。緑の画面に名前とチケット、払い方が出る" /></Phones>}>
            <p>参加者がスマホで受付のメールのQRコード（参加証）を見せ、「カメラで読む」を押したスマホやタブレットに映すと受付済みになります。読めたら緑の画面で名前とチケット、払い方が出て、音とバイブで知らせます。バーコードリーダーも使えます。</p>
            <p>受付の係のスマホでも使えます。「係のスマホで開く」のQRを係のスマホで読むと、そのイベントの受付の画面が開きます（管理者として登録してある方だけ）。</p>
            <p>名前で探して受付することもできます。受付の進み具合は、その場で分かります。</p>
          </Feature>
        </Section>

        <Section id="after" step="4" title="終わったあと" lead="アンケートの結果と、イベント全体のまとめが残ります。">
          <Feature id="survey" title="事後アンケートを、その場で答えてもらう" path="イベントのカードの「QR表示」（質問はイベントの編集の「イベント終了後アンケート」）"
            media={<div className="flex flex-wrap justify-center items-start gap-6 md:gap-10"><div className="w-[260px] md:w-[300px]"><Part name="survey-qr" alt="アンケートのお願いのQRコード（写真は見本）" /></div><Phone name="survey" alt="参加者が答える事後アンケートの画面。満足度の星と質問" /></div>}>
            <p>終わりに会場のスクリーンへQRコードを映すと、参加者がスマホでその場で答えられます。満足度（星5つ）と、自由に作った質問で聞けます。</p>
            <p>QRコードは画像で保存できます。QRだけの画像と、案内の文を添えたスライドの形の画像があり、スライドの最後や配布資料に入れておけます。</p>
            <p>お礼のメールに、アンケートのボタンを入れて送ることもできます。</p>
          </Feature>

          <Feature id="results" title="アンケートの結果" path="イベントのカードの「結果」"
            media={<Screen name="survey-results" alt="アンケート集計。回答数と回答率、平均満足度、満足度の内訳、質問ごとの答え" />}>
            <p>回答の数と割合、満足度の平均と内訳、質問ごとの答えが一覧になります。事前アンケートの答えも、同じ画面で見られます。CSVにも出せます。</p>
          </Feature>

          <Feature id="report" title="イベントのまとめ（報告書）" path="イベントのカードの「まとめ」"
            media={<div className="grid gap-6 md:grid-cols-2 items-start"><Part name="report-top" alt="イベントのまとめ。申込・出席・アンケートの数、チケットごとの内訳、職種の内訳" /><Part name="report-survey" alt="イベントのまとめの事後アンケート。満足度の内訳と、質問ごとの答え" /></div>}>
            <p>1回のイベントの申込・出席・お支払い・送ったメール・事前と事後のアンケートを、1枚にまとめます。</p>
            <p>印刷やPDFでの保存ができるので、振り返りや報告書にそのまま使えます。参加者と事前アンケートの答え、事後アンケートの答えは、CSVでも出せます。</p>
          </Feature>

          <Feature id="finance" title="収支（売上・経費・差し引き）" path="管理画面のメニューの「収支（売上・経費）」、または参加者リストの「このイベントの収支」"
            >
            <p>イベントごと・月ごとに、参加費の売上と、まだ受け取っていない分が分かります。</p>
            <p>会場費や講師への謝礼などの経費と、参加費のほかの収入を手で入れると、差し引きが出ます。イベントに結びつかない経費や収入も入れられます。</p>
          </Feature>
        </Section>

        <Section id="next" step="5" title="次のご案内" lead="参加してくださった方の名簿が、イベントのたびに育っていきます。">
          <Feature id="kizuna" title="絆リスト（参加者の名簿）" path="管理画面の「絆リスト」"
            media={<Screen name="kizuna-list" alt="絆リスト。これまでの参加者の名簿と、メールを作って送る画面" />}>
            <p>これまでのイベントの参加者が、1つの名簿にまとまります。同じ方は1人にまとめます。イベントを選んで、次のご案内のメールを一斉に送れます。</p>
          </Feature>

          <Feature id="newsletter" title="写真入りのお知らせメール" path="管理画面の「営業ツール」"
            media={<Screen name="newsletter" alt="お知らせメールを作る画面。写真と見出しと本文を入れ、右に届く見え方が出る" />}>
            <p>写真と見出しを入れたお知らせのメール（ニュースレター）を作って送れます。届く見え方を確かめながら作れます。</p>
          </Feature>

          <Feature id="cardscan" title="名刺スキャン" path="管理画面の「名刺スキャン」" side
            media={<Phones><Phone name="card-scan" alt="名刺スキャンの画面。名刺を撮影する" /></Phones>}>
            <p>交流会でいただいた名刺を撮ると、文字を読み取って絆リストに入ります。</p>
            <p>カメラに名刺を映すと、四つ角の枠が名刺に合わせて動き、止まったところで自動で撮ります。斜めから撮っても、名刺をまっすぐに直してから読み取ります。暗い色の机の上に置くと、角を見つけやすくなります。</p>
            <p>自動で撮りたくないときは、右下のボタンを「手動」に切り替えて、真ん中のボタンで撮ります。カメラが使えないときは「写真」から、撮ってある写真を選べます。</p>
          </Feature>

          <Feature id="analytics" title="分析" path="管理画面の「分析」"
            media={<Screen name="analytics" alt="分析の画面。ページを見た数、参加者数、申込率、売上、出席率、リピーター率と、イベント別・月別のグラフ" />}>
            <p>告知のページを見た数、申込の割合、出席率、リピーターの割合などを、イベントごと・月ごとに見られます。</p>
          </Feature>
        </Section>

        <Section id="admins" step="6" title="管理者と料金" lead="管理画面に入れる方を、あとから増やしたり入れ替えたりできます。">
          <Feature title="管理者を増やす・入れ替える" path="管理画面の右上の歯車（設定）の「スタッフ・管理者招待」" side
            media={<div className="w-full max-w-[340px] mx-auto"><Part name="staff" alt="設定のスタッフ・管理者招待と、登録済みスタッフ一覧、現在のプラン" /></div>}>
            <p>お名前とメールアドレスを入れて招待すると、その方も管理画面に入れます。外すときは、登録済みスタッフ一覧のごみ箱を押します。</p>
            <p>スタンダードプランは、月額3,300円（税込）で管理者3人まで、4人目から1人につき月額550円（税込）です。金額は毎月1日の人数で決まり、月の途中で人数が変わったときは、次の1日から金額が変わります。月末に外して月初に加える入れ替えもできます。</p>
            <p>年払いもできます。10か月分の金額で1年使えます（スタンダードは年33,000円、4人目から1人につき年5,500円・税込）。年の途中で管理者を増やしたときは、次の更新日までの残りの期間の分を、その時にいただきます。年の途中で減らしたり、やめたりしても、返金はありません。</p>
            <p>フリープランでは、イベントは1件まで、CSVの出力やアンケートの集計の内訳などは使えません。くわしくは<Link href="/#pricing" className="underline underline-offset-4" style={{ color: ORANGE }}>料金</Link>をご覧ください。</p>
          </Feature>

          <Feature id="info" title="絆太郎からのお知らせ（インフォメーション広場）" path="管理画面の上の「Information」（スマホではメガホンの形のボタン）"
            >
            <p>新しくできるようになったことや、直したことのお知らせが載ります。大事なお知らせは、管理者の方へメールでもお送りします。</p>
            <p>まだ読んでいないお知らせがあると、「Information」のボタンに赤い「NEW」の印が出ます。開くと印は消え、新しいお知らせに「NEW」が付きます。</p>
          </Feature>
        </Section>

        <Section id="faq" step="Q" title="よくある質問" lead="主催者の方から、よくいただくご質問です。管理画面の右下の「使い方を聞く」でも、このページの中から答えます。">
          <div className="max-w-3xl">
            <div id="faq-payout" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">参加費は、いつ口座に入りますか</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>絆太郎のカード決済（コンビニ払いも同じ）では、払われてから4営業日（土日祝を除く）たつと振り込める状態になり、その次の金曜日に振り込みます。口座に入るまで、だいたい1〜2週間です。</p><p>初めて受け取るときだけ、1回目は7日〜2週間ほどかかります。自分の Square・PayPay・振込で受け取るときは、各社の決まりのとおりです。</p></div>
            </div>
            <div id="faq-konbini-unpaid" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">コンビニで払われないままだと、どうなりますか</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>申込から3日たっても払われないと、申込は自動で取り消され、参加者に取り消しのメールが届きます。それまでは、参加者リストに「コンビニ払い待ち」と出ます。</p></div>
            </div>
            <div id="faq-cancel" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">参加者から「キャンセルしたい」と言われました</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>参加者リストで、その方の行の右にある人の形のボタン（申し込みをキャンセル）を押します。本人にキャンセルのメールが届きます。参加者が、受付のメールのキャンセルのリンクから、ご自身ですることもできます。</p><p>絆太郎のカード決済で払われていたときは、キャンセル・返金の決まりに沿って、カードへ自動で返金します。自分の Square・PayPay・振込で受け取った参加費は、主催者から返してください。</p></div>
            </div>
            <div id="faq-refund-fee" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">返金すると、手数料は戻りますか</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>戻りません。返金しても、絆太郎の手数料（参加費の5%）はかかったままです。</p></div>
            </div>
            <div id="faq-full" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">定員になったら、どうなりますか</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>イベントの編集で「定員」を入れておくと、申込が定員に達したところで、申込のボタンが押せなくなり「満員」と出ます。キャンセルが出ると、その分また申し込めます。キャンセル待ちの受付はありません。</p></div>
            </div>
            <div id="faq-close" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">申込を締め切りたいときは</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>イベントの編集の「公開ステータス」を「受付終了（申込だけ止める）」にします。イベントのページはそのまま見られ、申込のボタンだけ「受付は終了しました」になります。</p></div>
            </div>
            <div id="faq-not-received" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">参加者から「メールが届かない」と言われました</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>まず、迷惑メールのフォルダと、アドレスの綴り（gmail.com が gmil.com になっていないかなど）を見ていただいてください。</p><p>配信履歴で「届いた」と出ていても、相手の会社や学校のメールの設定で、受け取ったあとに振り分けられることがあります。そのときは、ふだんお使いのメールから一度送ってみてください。携帯電話のメールは、パソコンからのメールを受け取らない設定のこともあります。</p></div>
            </div>
            <div id="faq-schedule-later" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">日程が決まっていない相談会や面談でも使えますか</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>使えます。イベントの編集の「基本情報」で「日程は申込のあとに決める」に印を付けてください。告知のページと受付のメールには、日付の代わりに「お申し込みのあと、ご都合をうかがって決めます」と出ます。申込フォームに「ご希望の日時」の質問を足しておくと、日程を決めやすくなります。日程は、申込の方とメールで決めてください。</p></div>
            </div>
            <div id="faq-dayof" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">当日のキャンセルや飛び込み参加、懇親会への急な参加はどうしますか</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>QR受付の画面で行います。名前を押すと「当日キャンセルにする」と、懇親会などを足すボタンが出ます。お金は「現金でもらった」か「あとで払う」を選びます。飛び込みの方は、上の「飛び込み参加」から、名前とチケットだけで追加できます。追加した方は、そのまま受付済みになります。</p><p>懇親会は、イベントの編集の「追加で選べるもの」で作ります。「申込のときに選べる」に印を付けると、申込のときに選んでもらえて、カードやコンビニで払うときは参加費と一緒に先に払ってもらえます。「当日に受付で足せる」に印を付けると、受付で足せます。</p><p>カードで払い済みの方の返金は、受付ではしません。管理者が参加者リストの「キャンセル者」で、「規定どおり返金」「全額返金」「返金しない」から選びます。</p></div>
            </div>
            <div id="faq-camera" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">スマホやタブレットのカメラで受付できますか</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>できます。当日受付の画面で「カメラで読む」を押し、参加者のQRコードを枠に映してください。緑は受付できた、黄色はすでに受付済み、赤はキャンセル済みや別のイベントのQRです。当日払いの方には、いただく金額も出ます。</p><p>受付の係のスマホで使うときは、「係のスマホで開く」のQRを係のスマホで読んでください。係の方は、先に設定の「スタッフ・管理者招待」で登録しておいてください。カメラが使えないときは、ブラウザの設定でこのページのカメラを「許可」にしてください。</p></div>
            </div>
            <div id="faq-font" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">字を変えたり、説明文を太字や蛍光ペンで目立たせたりできますか</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>できます。イベントの編集の「字（フォント）」で、見出しと本文の字を別々に選べます。メイリオは Windows のパソコンだけで出て、スマホと Mac では似たゴシックになります。どの端末でも同じ字にしたいときは「BIZ UDPゴシック」を選んでください。</p><p>説明文は「イベント概要」で、文字を選んでからボタンを押すと、太字・斜め・蛍光ペン（黄・ピンク・水色）・文字の色（赤・青・緑）・大きい字になります。「外す」で元に戻ります。受付のメールとチラシでは、飾りを外して文字だけで出します。</p></div>
            </div>
            <div id="faq-source" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">どこから来た人が申し込んだかを知りたい</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>分析の画面の「集客の入口」に、LINE・Instagram・チラシのQR・検索などの入口ごとに、見た数・申込数・申込率が出ます。イベントのまとめにも、そのイベントの分が出ます。</p><p>イベントの一覧の「入口」を押すと、LINE や Instagram に貼る入口ごとのURLをコピーできます。「商工会の会報」のように、自分で入口を足すこともできます。チラシのQRは、はじめから「チラシのQR」で数えます。ふつうのURLでも、LINE・Instagram・Facebook のアプリで開いた人や、検索から来た人は分かります。</p></div>
            </div>
            <div id="faq-copy" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">自分に送った控えが届きません</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>メールを送るとき、いちばん下の「控えを自分にも送る」に印が付いているかを見てください。印を外して送ると、控えは届きません。控えは、件名の頭に【控え】と付いて届きます。</p></div>
            </div>
            <div id="faq-reply" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">参加者からの返信は、どこに届きますか</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>イベントの「問い合わせメール」のアドレスに届きます。空のときは、送った方のメールアドレスに届きます。返信先は、メールを送る画面のいちばん下に出ます。</p></div>
            </div>
            <div id="faq-members" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">一緒に管理している人は、すべてのイベントを見られますか</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>見られます。同じ組織の管理者は、すべてのイベントと参加者、絆リスト、配信履歴を見られます。</p><p>ほかの管理者に見せたくないイベント（個別の相談の予約など）は、別のメールアドレスで、別の組織として登録して作ってください。1つのメールアドレスは、1つの組織にしか入れません。</p></div>
            </div>
            <div id="faq-search" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">イベントのページは、検索に出ますか</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>公開中のイベントのページは、Google などの検索に出ます。出したくないときは、イベントの編集で「検索に出さない」に印を付けてください。URL を知っている人は、そのまま見られます。</p></div>
            </div>
            <div id="faq-csv" className="scroll-mt-24 py-5 border-t border-slate-200">
              <h3 className="text-lg font-bold text-slate-900 leading-snug mb-2 text-balance [word-break:auto-phrase]">参加者の一覧を、表計算のファイルで出したい</h3>
              <div className="text-[15px] md:text-base text-slate-700 leading-[1.9] space-y-2"><p>管理画面のトップの、イベントのカードの「CSV」を押すと、参加者の一覧のファイルを出せます。アンケートの答えは、「結果」の画面の「CSV出力」から出せます。フリープランでは使えません。</p></div>
            </div>
          </div>
        </Section>

        {/* おわりに */}
        <div className="my-12 md:my-16 rounded-2xl bg-white border border-slate-200 p-6 md:p-10 text-center">
          <p className="text-xl md:text-2xl font-bold text-slate-900">まずは1件のイベントから試せます</p>
          <p className="mt-3 text-slate-600 leading-relaxed">使い方で分からないことは、お気軽にお問い合わせください。</p>
          <div className="mt-6 flex flex-col sm:flex-row justify-center gap-3">
            <Link href="/register" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-white font-bold" style={{ background: ORANGE }}>無料で始める <ArrowRight size={18} /></Link>
            <Link href="/admin" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold bg-white">管理画面を開く</Link>
            <Link href="/contact" className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold bg-white">お問い合わせ</Link>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-5xl mx-auto px-4 py-8 flex flex-col sm:flex-row gap-4 justify-between text-sm text-slate-500">
          <p>イベントシステム絆太郎（ばんたろう）</p>
          <nav className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/" className="hover:text-slate-800">トップ</Link>
            <Link href="/blog" className="hover:text-slate-800">ブログ</Link>
            <Link href="/terms" className="hover:text-slate-800">利用規約</Link>
            <Link href="/privacy" className="hover:text-slate-800">プライバシーポリシー</Link>
            <Link href="/legal" className="hover:text-slate-800">特定商取引法</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
