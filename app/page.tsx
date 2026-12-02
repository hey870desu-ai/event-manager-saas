// 📂 app/page.tsx
// 📝 役割：トップページ（LP）。2026-12-01 塙さん「LPをストライプ風のデザインに一新したい」で作り直し
//   見た目は app/home-lp.css（すべて .kzlp の中に閉じる）。画面の写真は public/lp2（手元の練習用データベースで、架空の主催者「みらい共創ラボ（見本）」のデータを撮った）
//   一番上の講師の写真と名前は塙さん本人（12/1 塙さん「僕の写真使っていいよ」「このままでいいよ」）
//   料金は lib/plans から。機能の言い切りは、作る前にプログラムで確かめた（コピーは全部引き継ぐ・名刺→絆リスト・領収証は主催者が出してメール・キャンセルは規定どおり自動で返金）
import Link from "next/link";
import type { Metadata } from "next";
import { Inter, Noto_Sans_JP } from "next/font/google";
import GoogleSignupButton from "@/components/GoogleSignupButton";
import { SITE_URL, softwareJsonLd } from "@/lib/site";
import { PLANS, withTax, CARD_FEE_RATE, EXTRA_ADMIN_PRICE, INCLUDED_ADMINS } from "@/lib/plans";
import "./home-lp.css";

// SNS に貼ったときのカード（2026-12-01 塙さん「LPのように綺麗に表示したい」・12/2 今の LP の一番上（細い字・グラデーションの枠）に合わせて作り直し、SNS の古い絵が残らないよう名前を og-top-2.jpg に）。1200×630
//   トップページだけに付ける（イベントのページは主催者の絵を使う・app/t/[tenant]/e/[event]/page.tsx）
const OG_TITLE = "イベントのLPを簡単作成｜イベントシステム絆太郎";
const OG_DESC = "告知ページ・申込・参加費・当日のQR受付・お礼のメールまで、ひとつの画面で。カードもコンビニ払いも使えます。";
export const metadata: Metadata = {
  alternates: { canonical: `${SITE_URL}/` },
  openGraph: {
    title: OG_TITLE,
    description: OG_DESC,
    siteName: "イベントシステム絆太郎",
    url: `${SITE_URL}/`,
    images: [{ url: "/og-top-2.jpg", width: 1200, height: 630, alt: "イベントのLPを簡単作成 イベントシステム絆太郎" }],
    locale: "ja_JP",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: OG_TITLE,
    description: OG_DESC,
    images: ["/og-top-2.jpg"],
  },
};

const inter = Inter({ subsets: ["latin"], weight: ["300", "400", "500", "600", "700"], variable: "--font-inter" });
// 日本語の細い字（Stripe のページの字に合わせる・2026-12-02 塙さん「文字のフォントがいい感じ」）。Mac と iPhone はヒラギノを先に使う
const noto = Noto_Sans_JP({ weight: ["300", "400", "500"], preload: false, display: "swap", variable: "--font-noto" });

const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
const FEE = Math.round(CARD_FEE_RATE * 100);
const STANDARD = withTax(PLANS.standard.price);
const PRO = withTax(PLANS.pro.price);
const SPOT = withTax(PLANS.spot.price);
const EXTRA = withTax(EXTRA_ADMIN_PRICE);

const Check = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden><path d="M5 12l5 5 9-10" /></svg>
);
const Bar = () => <div className="bar"><i /><i /><i /></div>;

// PC の枠とスマホを重ねる
function Duo({ pc, sp, pcAlt, spAlt }: { pc: string; sp: string; pcAlt: string; spAlt: string }) {
  return (
    <div className="duo">
      <div className="frame"><Bar /><img src={`/lp2/${pc}.webp`} alt={pcAlt} width={1400} height={875} loading="lazy" /></div>
      <div className="phone"><img src={`/lp2/${sp}.webp`} alt={spAlt} width={420} height={909} loading="lazy" /></div>
    </div>
  );
}

const DESIGNS: [string, string][] = [
  ["live", "音楽ライブ"], ["recital", "発表会・演奏会"], ["marche", "マルシェ・お祭り"], ["sport", "スポーツ"],
  ["pop", "ポップ"], ["executive", "エグゼクティブ"], ["corporate", "コーポレート"], ["editorial", "雑誌風"],
  ["lp", "集客特化"], ["mimosa", "ミモザ"], ["claude", "ターミナル"], ["chameleon", "カメレオン"],
];

const HANDY: [string, string][] = [
  ["事前アンケート", "申込のときに、聞きたいことを足せます。"],
  ["お礼とアンケート", "終わったら、ひな形からまとめて送れます。集計は自動。"],
  ["リマインド", "1週間前・前の日のご案内を、予約して送れます。"],
  ["領収証", "ボタンひとつでPDFを作り、参加者へメールで送れます。番号は自動。"],
  ["チケット・定員", "一般・学生など値段を分けて、定員になったら締め切り。"],
  ["オンライン", "Zoom の案内も、受付のメールに入ります。"],
  ["名刺スキャン", "名刺を撮ると、絆リストに入ります。"],
  ["メルマガ", "過去の参加者へ、写真入りのお知らせを一斉に。"],
];

const SPREAD: [string, string][] = [
  ["申込フォームだけのURL", "LINEの配信ツールなどに、申込の画面だけを組み込めます。"],
  ["SNSで広める", "公開ページに LINE・X・Facebook のボタン。URLのコピーも。"],
  ["検索に出す・出さない", "社内向けの研修は、検索に出さない設定に。URLを知っている人だけが見られます。"],
  ["みんなで運営", "管理の人を招待して、受付やメールを分担できます。"],
  ["支部・拠点ごとに", "プロなら、拠点ごとのイベントと、全体の集計を分けて見られます。"],
  ["収支もわかる", "売上と経費を入れて、イベントごとの収支を確かめられます。"],
  ["配信の履歴", "いつ、だれに、どのメールを送ったかが残ります。"],
  ["使い方を聞く", "画面の右下から質問すると、使い方を答えます。"],
];

const FAQ: [string, string][] = [
  ["参加者に手数料はかかりますか？", `かかりません。手数料の${FEE}%は、主催者が受け取る参加費から引かれます。`],
  ["参加費は、いつ受け取れますか？", "毎週金曜日に、登録した受け取り口座へ入ります。"],
  ["カード会社や決済会社と、自分で契約が必要ですか？", "いりません。決済は Stripe を使っています。管理画面から受け取り口座を登録し、Stripe の本人確認がすめば使えます。"],
  ["コンビニ払いは、どのお店で払えますか？", "ファミリーマート・ローソン・ミニストップ・セイコーマートです。参加費が120円〜30万円のときに使えます。期限は申込から3日です。"],
  ["無料のイベントや、当日払いでも使えますか？", "使えます。参加費なしのイベントや、会場で受け取る形にもできます。"],
  ["スマホだけでも使えますか？", "はい。イベントを作るところから、当日のQR受付まで、スマホでできます。"],
  ["無料で、どこまで使えますか？", "イベント1件まで、無料でお試しいただけます。"],
  ["パソコンが苦手でも大丈夫ですか？", "管理画面の「使い方を聞く」に質問すると、操作を答えます。写真つきの使い方のページもあります。"],
  ["チラシも作れますか？", "入れた内容から、申込のQRつきのチラシを自動で作ります。印刷やPDFにできます。"],
];

// 受付のメールの見本に描く QR の形（飾り。読み取れる QR ではない）
const QR_CELLS: [number, number][] = (() => {
  const out: [number, number][] = [];
  const finder = (x: number, y: number) => (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
    if (finder(x, y)) {
      const fx = x % 14, fy = y % 14;
      const ring = fx === 0 || fx === 6 || fy === 0 || fy === 6;
      const core = fx >= 2 && fx <= 4 && fy >= 2 && fy <= 4;
      if (ring || core) out.push([x, y]);
    } else if (!((x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12)) && (x * 7 + y * 13 + x * y) % 3 === 0) out.push([x, y]);
  }
  return out;
})();

export default function Home() {
  return (
    <div className={`kzlp ${inter.variable} ${noto.variable}`}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareJsonLd()).replace(/</g, "\\u003c") }} />

      <header className="hero">
        <div className="mesh" aria-hidden />
        <div className="in">
          <nav className="nav">
            <Link href="/" className="logo"><img src="/icon.webp" alt="" width={30} height={30} />絆太郎</Link>
            <div className="links"><a href="#feat">機能</a><a href="#pay">お支払い</a><a href="#price">料金</a><a href="#faq">よくある質問</a></div>
            <Link className="pill" href="/login">ログイン ›</Link>
          </nav>
          <div className="hgrid">
            <div>
              <h1>イベントのLPを簡単作成<br /><span className="solid">イベントシステム絆太郎</span></h1>
              <p className="lead">告知ページ・申込・参加費・当日のQR受付・お礼のメール。研修やセミナーの事務を、ひとつの画面で。</p>
              <div className="ctas">
                <Link className="btn p" href="/register">無料ではじめる <span className="ar">›</span></Link>
                <GoogleSignupButton className="btn g" />
              </div>
              <Link className="samp" href="/sample-event">申込ページの見本を見る <span className="ar">›</span></Link>
            </div>
            <div className="shot devices">
              <div className="frame"><Bar /><img src="/lp2/hero-pc.webp" alt="パソコンで見たイベントの公開ページ（見本の主催者）" width={1400} height={875} fetchPriority="high" /></div>
              <div className="phone"><img src="/lp2/hero-sp.webp" alt="スマホで見た同じイベントの公開ページ" width={420} height={909} /></div>
            </div>
          </div>
        </div>
      </header>

      <div className="in">
        <div className="gframe statframe"><div className="gin statcard"><div className="stats">
          <div className="stat"><b>10分</b><span>告知ページができるまで</span></div>
          <div className="stat"><b>15種</b><span>選べるデザイン</span></div>
          <div className="stat"><b>{FEE}%</b><span>カード・コンビニの手数料</span></div>
          <div className="stat"><b>0円</b><span>イベント1件まで</span></div>
        </div></div></div>
      </div>

      <section className="blk" id="easy">
        <div className="in">
          <div className="feat">
            <div className="txt">
              <div className="eyebrow">かんたん</div>
              <h3>イベント名と日時を<wbr />入れたら<wbr />もう告知ページです</h3>
              <p>入れるのは、ふだん案内の紙に書いていることだけ。保存すると、申込ができるページのURLが出ます。</p>
              <ol className="steps">
                <li><div><b>名前・日時・場所を入れる</b><span>定員やチケットの値段も、ここで。</span></div></li>
                <li><div><b>デザインを選ぶ</b><span>15種から、ひと押しで着せ替え。</span></div></li>
                <li><div><b>URL を配る</b><span>LINE・メール・SNS へ。チラシとQRも自動でできます。</span></div></li>
              </ol>
              <div className="both"><span>パソコンでも</span><span>スマホでも</span></div>
            </div>
            <Duo pc="new-pc" sp="new-sp" pcAlt="パソコンでイベントを作る画面" spAlt="スマホでイベントを作る画面" />
          </div>
          <div className="feat rev">
            <Duo pc="theme-pc" sp="theme-sp" pcAlt="デザインを選ぶ画面" spAlt="スマホでデザインを選ぶ画面" />
            <div className="txt">
              <div className="eyebrow">次のイベントも</div>
              <h3>前のイベントを<wbr />コピーして<wbr />日付を変えるだけ</h3>
              <p>毎月の定例会や、同じ内容の研修の2回目は、コピーのボタンから。講師・質問・チケットもそのまま引き継ぎます。</p>
            </div>
          </div>
        </div>
      </section>

      <section className="blk tint" id="feat">
        <div className="in">
          <div className="sec-h">
            <div className="eyebrow">ひとつの流れで</div>
            <h2><span className="nw">募集・当日・そのあとの</span><wbr />手作業を<wbr />まるごと置きかえます</h2>
          </div>
          <div className="flow">
            <div className="flowcard" style={{ ["--g" as string]: "linear-gradient(90deg,#635bff,#a960ee)" }}>
              <div className="ic" style={{ background: "#efeeff", color: "var(--violet)" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden><path d="M4 4h16v16H4z" /><path d="M4 9h16" /></svg></div>
              <h3>告知と申込</h3><p>デザインを選んで、聞きたいことを足すだけ。URLはすぐに出ます。</p>
            </div>
            <div className="flowcard" style={{ ["--g" as string]: "linear-gradient(90deg,#00d4ff,#635bff)" }}>
              <div className="ic" style={{ background: "#e0f8ff", color: "#0091c7" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM18 18h3v3h-3z" /></svg></div>
              <h3>当日のQR受付</h3><p>受付のメールのQRを、スマホで読むだけ。専用のアプリはいりません。</p>
            </div>
            <div className="flowcard" style={{ ["--g" as string]: "linear-gradient(90deg,#ff5996,#ffb84d)" }}>
              <div className="ic" style={{ background: "#ffe8f1", color: "#e0336f" }}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.8c1.6.8 2.6 2.6 3 5.2" /></svg></div>
              <h3>名簿とお礼</h3><p>参加した人は「絆リスト」に残ります。お礼とアンケートも、ひな形から。</p>
            </div>
          </div>

          <div style={{ textAlign: "center", maxWidth: 640, margin: "96px auto 0" }}>
            <div className="eyebrow">デザイン</div>
            <h3 style={{ fontSize: "clamp(24px,3vw,32px)", lineHeight: 1.35 }}>作るのではなく<wbr />選ぶだけ</h3>
            <p style={{ wordBreak: "keep-all", overflowWrap: "anywhere" }}>経営セミナーから音楽ライブ、<wbr />地域のお祭りまで。<wbr />イベントに合う見た目を<span className="nw">15種から選べます。</span></p>
          </div>
          <div className="strip"><div className="track">
            {[0, 1].map((round) => DESIGNS.map(([k, name]) => (
              <figure key={`${round}-${k}`} aria-hidden={round === 1 ? true : undefined}>
                <div className="phone"><img src={`/lp2/d-${k}.webp`} alt={round === 0 ? `${name}のデザイン（見本のイベント）` : ""} width={400} height={866} loading="lazy" /></div>
                <figcaption>{name}</figcaption>
              </figure>
            )))}
          </div></div>

          <div className="feat rev">
            <Duo pc="rich-pc" sp="rich-sp" pcAlt="イベントの編集で字を選ぶ画面" spAlt="蛍光ペンと色で飾った説明文" />
            <div className="txt">
              <div className="eyebrow">字と飾り</div>
              <h3>字も<wbr />目立たせたい言葉も<wbr />思いどおりに</h3>
              <p style={{ wordBreak: "keep-all", overflowWrap: "anywhere" }}>見出しと本文の字を、<wbr />明朝・丸ゴシック・<span className="nw">手書き風</span>・メイリオなど<span className="nw">9種から</span>選べます。<wbr />説明文は、<wbr />文字を選んで<wbr />ボタンを押すだけで<wbr />飾れます。</p>
              <ul><li>太字・斜め・蛍光ペン・文字の色・大きい字</li><li>暗いデザインでも読みやすい色に自動で変わる</li><li>受付のメールとチラシは、<wbr />読みやすい文字だけで出る</li></ul>
            </div>
          </div>

          <div className="feat">
            <div className="txt">
              <div className="eyebrow">管理画面</div>
              <h3>すべてのイベントを<wbr />ひとつの画面で</h3>
              <p>申込の人数、QR、チラシ、名簿のダウンロード、公開ページ。イベントごとのボタンから、すぐに開けます。</p>
              <ul><li>スマホでも同じことができる</li><li>わからないときは「使い方を聞く」に質問</li><li>管理の人を招待して、みんなで運営</li></ul>
            </div>
            <Duo pc="dash-pc" sp="dash-sp" pcAlt="管理画面のイベントの一覧" spAlt="スマホで見た管理画面" />
          </div>
          <div className="feat rev">
            <Duo pc="list-pc" sp="list-sp" pcAlt="参加者・受付の画面" spAlt="スマホで見た参加者・受付の画面" />
            <div className="txt">
              <div className="eyebrow">当日の受付</div>
              <h3>名簿の紙も<wbr />受付の行列も<wbr />なくなる</h3>
              <p>参加者に届いたQRを、スマホのカメラで読むだけ。だれが来たか、支払いが済んだかが、その場でわかります。</p>
              <ul><li>受付表は全画面にもできる</li><li>来た人・まだの人へ、まとめてメール</li><li>名簿は CSV でも出せる</li></ul>
            </div>
          </div>
          <div className="feat">
            <div className="fwrap"><div className="frame"><Bar /><img src="/lp2/analytics-pc.webp" alt="分析の画面" width={1400} height={875} loading="lazy" /></div><div className="fchip"><span>リピーター率</span><b>グラフで</b></div></div>
            <div className="txt">
              <div className="eyebrow">分析</div>
              <h3>次の企画の<wbr />手がかりが<wbr />グラフで見える</h3>
              <p>ページを見た数、申込率、出席率、リピーター率。イベントごと・月ごとに確かめられます。</p>
              <ul><li>アンケートは自動で集計</li><li>1回のイベントを1枚のまとめに</li></ul>
            </div>
          </div>
        </div>
      </section>

      <section className="blk">
        <div className="in">
          <div className="sec-h">
            <div className="eyebrow">参加する人にも</div>
            <h2>申込は<wbr />スマホで1分　<wbr />会員登録も<wbr />いりません</h2>
            <p>名前とメールアドレスを入れるだけ。申込のすぐあとに、QRつきの受付のメールが届きます。</p>
          </div>
          <div className="trio">
            <div><div className="phone"><img src="/lp2/u-apply.webp" alt="スマホで申し込む画面" width={420} height={909} loading="lazy" /></div><h3>申し込む</h3><p>チケットを選んで、名前とメール。聞きたいことは主催者が足せます。</p></div>
            <div>
              <div className="phone"><div className="mail" aria-label="参加者に届く受付のメール（見本）">
                <div className="mh"><b>みらい共創ラボ（見本）</b><span>【受付完了】はじめての生成AI活用講座</span></div>
                <div className="mb">
                  <div className="band"><small>みらい共創ラボ（見本）</small><b>はじめての生成AI活用講座</b></div>
                  佐藤 美咲 様<br />お申し込みありがとうございます。当日は、このQRを受付でお見せください。
                  <svg className="qr" viewBox="0 0 21 21" shapeRendering="crispEdges" aria-hidden>{QR_CELLS.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#111" />)}</svg>
                  <div className="t"><div><span>日時</span>1月23日（土）14:00</div><div><span>会場</span>みらいホール 会議室A</div><div><span>チケット</span>一般</div></div>
                </div>
              </div></div>
              <h3>QRが届く</h3><p>当日は、受付でこのQRを見せるだけ。紙の受講票はいりません。</p>
            </div>
            <div><div className="phone"><img src="/lp2/u-cancel.webp" alt="キャンセルの画面" width={420} height={909} loading="lazy" /></div><h3>キャンセルも<wbr />自分で</h3><p>メールのリンクから手続きできます。返金は、キャンセル規定に合わせて自動で。</p></div>
          </div>
        </div>
      </section>

      <section className="blk soft">
        <div className="in">
          <div className="feat">
            <div className="txt">
              <div className="eyebrow">終わったら</div>
              <h3>1回のイベントを<wbr />1枚のまとめに</h3>
              <p>申込と出席の数、チケットごとの金額、申込が入った日の流れ、送ったメール、アンケートの答え。報告に使える1枚が、自動でできます。</p>
              <ul><li>印刷・PDFで保存</li><li>参加者とアンケートは CSV でも</li><li>上の人への報告や、次の企画の会議に</li></ul>
            </div>
            <div className="report"><img src="/lp2/report.webp" alt="イベントのまとめの画面（見本）" width={1100} height={1192} loading="lazy" /></div>
          </div>
        </div>
      </section>

      <section className="blk">
        <div className="in">
          <div className="sec-h">
            <div className="eyebrow">あると助かる</div>
            <h2>イベントの事務で<wbr />困るところは<wbr />先回り</h2>
          </div>
          <div className="grid">
            <div className="cell big">
              <div>
                <div className="ic"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden><path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8z" /></svg></div>
                <h3>チラシも自動で</h3><p>入れた内容から、印刷できるチラシを作ります。申込のQRつき。PDFにして配れます。</p>
              </div>
              <img src="/lp2/flyer.webp" alt="自動で作ったチラシ（見本）" width={640} height={885} loading="lazy" />
            </div>
            {HANDY.map(([h, p]) => <div className="cell" key={h}><div className="ic"><Check /></div><h3>{h}</h3><p>{p}</p></div>)}
          </div>
          <div className="sec-h" style={{ marginTop: 72 }}>
            <div className="eyebrow">広げる・まわす</div>
            <h2>集客も運営も<wbr />この中で</h2>
          </div>
          <div className="grid">
            {SPREAD.map(([h, p]) => <div className="cell" key={h}><div className="ic"><Check /></div><h3>{h}</h3><p>{p}</p></div>)}
          </div>
        </div>
      </section>

      <section className="blk dark" id="pay">
        <div className="in">
          <div className="sec-h">
            <div className="eyebrow">参加費のお支払い</div>
            <h2>カードも<wbr />コンビニ払いも<wbr />使える</h2>
            <p>申込のときに参加費をいただけます。受け取りは毎週金曜日。参加者から手数料はいただきません。</p>
          </div>
          <div className="paywrap">
            <div><div className="paygrid">
              <div className="paycard"><b>{FEE}%</b><p>手数料はこれだけ。決済の手数料も含みます。3,000円なら{Math.floor(3000 * CARD_FEE_RATE)}円です。</p></div>
              <div className="paycard"><b>3日</b><p>コンビニ払いの期限。前の日の朝に、主催者の名前でお知らせが届きます。</p></div>
              <div className="paycard"><b>自動</b><p>払われたら受付のメールとQRが届きます。期限切れは自動で取り消し。</p></div>
            </div></div>
            <div className="voucher" aria-label="参加者に届くお支払いのご案内（見本）">
              <div className="vh"><small>みらい共創ラボ（見本）</small><b>はじめての生成AI活用講座</b></div>
              <div className="vb">
                <div className="row"><span>参加費</span><b>3,000円</b></div>
                <div className="row"><span>お支払い期限</span><b style={{ color: "var(--violet)" }}>1月20日（水）23:59</b></div>
                <div className="code"><div><small>支払いコード</small><b>123456</b></div><div><small>確認番号</small><b>01234567890</b></div></div>
                <div className="vbtn">お店ごとの払い方を見る</div>
              </div>
            </div>
          </div>
          <div className="gframe dk"><div className="gin safe">
            <div className="safe-ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg></div>
            <div>
              <h3><span className="nw">決済は Stripe（ストライプ）</span><wbr />だから安心</h3>
              <p>世界中で使われている決済サービスです。参加者はカードの番号を Stripe の画面で入れるので、主催者にも絆太郎にも番号は残りません。</p>
            </div>
            <div>
              <h3>決済会社との<wbr />契約はいりません</h3>
              <p>自分でカード会社や決済会社と契約しなくても、管理画面から受け取り口座を登録するだけ。Stripe の本人確認がすめば、参加費の受け付けをはじめられます。</p>
            </div>
          </div></div>
          <div className="methods"><span>クレジットカード</span><span>ファミリーマート</span><span>ローソン</span><span>ミニストップ</span><span>セイコーマート</span><span>当日払い</span><span>Square・PayPay のリンク</span></div>
        </div>
      </section>

      <section className="blk soft" id="faq">
        <div className="in">
          <div className="sec-h">
            <div className="eyebrow">よくある質問</div>
            <h2>はじめる前に</h2>
          </div>
          <div className="faq">{FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
        </div>
      </section>

      <section className="blk">
        <div className="in">
          <div className="sec-h">
            <div className="eyebrow">くらべる</div>
            <h2>1回のイベントに<wbr />数十万円は<wbr />いりません</h2>
          </div>
          <div className="tbl">
            <table>
              <thead><tr><th>頼む先</th><th>できるまで</th><th>費用</th><th>次のイベント</th></tr></thead>
              <tbody>
                <tr><td>制作会社</td><td>1〜2か月</td><td className="num">数十万円</td><td>また頼む</td></tr>
                <tr><td>フリーランス</td><td>2週間〜1か月</td><td className="num">数万〜十数万円</td><td>また頼む</td></tr>
                <tr className="me"><td>絆太郎</td><td>10分</td><td className="num">月{STANDARD.toLocaleString("ja-JP")}円から</td><td>コピーして5秒</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="blk" id="price" style={{ paddingTop: 20 }}>
        <div className="in">
          <div className="sec-h">
            <div className="eyebrow">料金</div>
            <h2>使い方に合わせて<wbr />3つから</h2>
          </div>
          <div className="gframe"><div className="gin prices">
            <div className="price">
              <div className="nm">スポット</div>
              <div className="amt">{yen(SPOT)}<small> / 1イベント</small></div>
              <ul><li>そのイベントの参加者の管理</li><li>当日のQR受付・名簿</li><li>リマインド・お礼のメール</li><li>アンケートの集計</li></ul>
              <Link className="btn o" href="/register">1回使ってみる</Link>
            </div>
            <div className="price hi">
              <div className="nm">スタンダード <span className="tag">おすすめ</span></div>
              <div className="amt">{yen(STANDARD)}<small> / 月</small></div>
              <ul><li>イベントの数は無制限</li><li>全イベントの名簿を絆リストに</li><li>過去の参加者へ一斉メール</li><li>リピート率の自動集計</li><li>管理の人{INCLUDED_ADMINS}人まで（{INCLUDED_ADMINS + 1}人目から月{EXTRA}円）</li></ul>
              <Link className="btn p" href="/register">はじめる <span className="ar">›</span></Link>
            </div>
            <div className="price">
              <div className="nm">プロ</div>
              <div className="amt">{yen(PRO)}<small> / 月</small></div>
              <ul><li>支部・拠点を増やせる</li><li>拠点ごと・全体の集計</li><li>管理の人は何人でも</li><li>優先のサポート</li></ul>
              <Link className="btn o" href="/contact">複数の拠点で使う</Link>
            </div>
          </div></div>
          <p className="free">金額は税込です。年払いなら2か月分おトク。フリー（イベント1件まで）でお試しいただけます。</p>
        </div>
      </section>

      <section className="blk endband">
        <div className="mesh" aria-hidden />
        <div className="in endbox">
          <div>
            <div className="eyebrow">まずは無料で</div>
            <h2>次のイベントから<wbr />準備の時間を<wbr />企画の時間へ</h2>
          </div>
          <div className="ctas"><Link className="btn p" href="/register">無料ではじめる <span className="ar">›</span></Link><Link className="btn s" href="/contact">お問い合わせ</Link></div>
        </div>
      </section>

      <div className="in">
        <footer>
          <span>© イベントシステム絆太郎</span>
          <nav>
            <Link href="/guide">使い方</Link><Link href="/sample-event">申込ページの見本</Link><Link href="/blog">ブログ</Link>
            <Link href="/terms">利用規約</Link><Link href="/privacy">プライバシーポリシー</Link><Link href="/legal">特定商取引法の表記</Link><Link href="/contact">お問い合わせ</Link>
          </nav>
        </footer>
      </div>
    </div>
  );
}
