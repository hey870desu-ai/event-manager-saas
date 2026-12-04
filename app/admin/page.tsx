// 📂 app/admin/page.tsx (デザイン維持・エラー修正版)
"use client";

export const dynamic = "force-dynamic";

import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signOut, User } from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import { INCLUDED_ADMINS, EXTRA_ADMIN_PRICE, withTax, extraAdmins, isCountedAdmin } from "@/lib/plans";
// アンケート回答(answers)の新旧フォーマット3種すべてに対応するヘルパー（イベントのまとめと同じものを使う）
import { answerEntries, answerValue, customAnswerValue } from "@/lib/survey-answers";
import { isPayLinkEvent } from "@/lib/pay-link";
import { surveyUrl, downloadSurveyQr, downloadSurveySlide } from "@/lib/survey-qr";
import { useRouter } from "next/navigation";
import { collection, query, onSnapshot, deleteDoc, doc, getDocs, setDoc, getDoc, orderBy, updateDoc,addDoc,serverTimestamp } from "firebase/firestore";
import EventForm from "@/components/EventForm";
import InfoBadge from "@/components/admin/InfoBadge";
import { isScheduleLater, SCHEDULE_LATER_SHORT } from "@/lib/event-schedule";
import Link from "next/link"; // ★ Linkコンポーネントを追加
import StripeConnectButton from "../../components/admin/StripeConnectButton";
import CardPaymentSetup from "@/components/admin/CardPaymentSetup"; // 参加費の受け取り口座（Stripe の Express）
import WelcomeTour from "@/components/admin/WelcomeTour"; // イベントが0件のときの紹介（2026-12-04）
import CoachMarks, { EVENT_FORM_STEPS, AFTER_CREATE_STEPS, guideEnabled, setGuideEnabled } from "@/components/admin/CoachMarks"; // 「次はここ」のガイド（2026-12-04）
import ReceiptDialog from "@/components/admin/ReceiptDialog"; // 参加者への領収証（PDF・メール）
import { DeliveryLine, DeliveryDetail } from "@/components/admin/DeliveryStatus"; // 配信履歴の「相手に届いたか」
import { where } from "firebase/firestore";

// ★相対パスのまま維持
import { fetchAllTenants, type Tenant } from "../../lib/tenants";
import SourceLinksModal from "@/components/admin/SourceLinksModal";
import RefundButtons from "@/components/admin/RefundButtons";
import { rsvAddOns, addOnsText, applyAddOnTotal, onsiteCash, onsiteLater } from "@/lib/addons";
import { reservationMoney } from "@/lib/finance";
// 参加費＋懇親会など（申込のときに選んだ分・当日に足した分）。参加者リストの金額はこれで出す（2026-12-03 塙さん）
const ticketYen = (p: any) => Math.max(0, Math.round(Number(p?.price) || 0));
const totalYen = (p: any) => ticketYen(p) + applyAddOnTotal(p) + onsiteCash(p) + onsiteLater(p);
// 取り消した申込のキャンセル料。カードで払い済みで返金をまだ決めていないものは出さない
const cancelFeeOf = (p: any) => {
  const price = ticketYen(p) + applyAddOnTotal(p), refund = Math.max(0, Number(p?.refundAmount) || 0);
  if (p?.stripeSessionId) {
    if (p.paymentStatus !== 'refunded' && p.paymentStatus !== 'no_refund') return 0;
    return Math.max(0, (Number(p.paidAmount) || price) - refund);
  }
  return Math.max(0, price - refund);
};

// Icons
import { Maximize2, Minimize2, Menu,Plus, LogOut, Calendar, MapPin, ExternalLink, Trash2, BarChart3, Users, Check, Eye, Share2, FileDown, ShieldAlert, Settings, UserPlus, X, UserCheck, ListChecks, Copy, Mail, Send, Building2, Tag, Megaphone, BarChart2, ScanBarcode, QrCode, Star,Sparkles, MessageSquare, Clock, FileText, Shield, CreditCard, ArrowRight, Lock,ScanLine,Instagram,MessageCircle,Facebook,UserX, RefreshCw, ClipboardList, Printer, BookOpen, Download, Presentation } from "lucide-react";

const SUPER_ADMIN_EMAIL = "hey870desu@gmail.com"; 

type EventData = { id: string; title: string; date: string; location: string; venueName?: string; tenantId?: string; branchTag?: string; slug?: string; content: string; status?: string; createdAt?: any;surveyFields?:any[];preSurveyFields?:any[];theme?: string;lecturers?:  any[];contactName?: string;contactEmail?: string;contactPhone?: string;isSpotPaid?: boolean; payMode?: string; };
type AdminUser = { email: string; tenantId: string; branchId?: string; role?: string; addedAt: any; addedBy: string; };
type ReservationData = { id: string; name: string; email: string; phone: string; company: string; department: string; type: string; jobTitles: string[] | string; source: string; referrer: string; membership: string; createdAt: any; checkedIn?: boolean;amount?: number;paymentStatus?: string;paymentMethod?: string;status?: string;price?: number;refundAmount?: number;selfCancelledAt?: any; };

// テンプレート定義
const MAIL_TEMPLATES = {
  thankyou: {
    label: "御礼メール（標準）",
    subject: "【御礼】ご参加ありがとうございました",
    body: (eventTitle: string, orgName: string) => `
${eventTitle}
参加者各位

この度は、ご参加いただき誠にありがとうございました。
${orgName}です。

当日は多くの皆様にご来場いただき、無事終了することができました。
皆様にとって実りのある時間となっていれば幸いです。

今後とも、地域のつながりを大切にした活動を続けてまいります。
またのご参加を心よりお待ちしております。

--------------------------------------------------
${orgName}
--------------------------------------------------
`
  },
  remind: {
    label: "前日リマインド",
    subject: "【重要】明日のイベントについてのご案内",
    body: (eventTitle: string, orgName: string) => `
${eventTitle}
お申し込みの皆様

${orgName}です。
いよいよ明日が開催日となりました。

皆様にお会いできることを楽しみにしております。
お気をつけてお越しくださいませ。

【開催概要】
イベント名：${eventTitle}
※開始時間の5分前には受付をお済ませください。

--------------------------------------------------
${orgName}
--------------------------------------------------
`
  },
// ... remind: { ... } の後ろに追加
  ticket: {
    label: "🎟️ 当日チケット (QR)",
    subject: "【重要】当日の受付用QRコードをお送りします",
    body: (eventTitle: string, orgName: string) => `
${eventTitle}
参加者各位

${orgName}です。
いよいよ開催が近づいてまいりました。

当日の受付用QRコードをお送りします。
以下のQRコードを受付にてご提示ください。

{qr}

皆様のご来場を心よりお待ちしております。

--------------------------------------------------
${orgName}
--------------------------------------------------
`
  },
  survey: {
    label: "事後アンケート依頼",
    subject: "【アンケートのお願い】ご参加ありがとうございました",
    body: (eventTitle: string, orgName: string) => `
${eventTitle}
参加者各位

この度は、ご参加いただき誠にありがとうございました。
${orgName}です。

今後のより良いイベント運営のため、ぜひ事後アンケートにご協力ください。
下のボタンから1分ほどでご回答いただけます。

{survey}

いただいたご意見は、今後の活動に活かしてまいります。
ご協力のほど、よろしくお願いいたします。

--------------------------------------------------
${orgName}
--------------------------------------------------
`
  },
  custom: {
    label: "手動入力（空紙）",
    subject: "",
    body: () => ""
  }
};


export default function AdminDashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [events, setEvents] = useState<EventData[]>([]);
  const [permissionError, setPermissionError] = useState(false);
  const [currentUserTenant, setCurrentUserTenant] = useState<string>("");
  
  const [isSuperAdminMode, setIsSuperAdminMode] = useState(false);
  const [tenantList, setTenantList] = useState<Tenant[]>([]);

  const [counts, setCounts] = useState<{[key:string]: number}>({});
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [qrEvent, setQrEvent] = useState<EventData | null>(null);
  const [qrSaving, setQrSaving] = useState<"" | "qr" | "slide">("");

  // Modals
  const [isEventModalOpen, setIsEventModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<"org" | "legal" | "pay" | "staff" | "plan" | "guide">("org"); // 設定のどのメニューを開いているか
  const [settingsDetail, setSettingsDetail] = useState(false); // スマホで中身を開いているか（PC は左右に並ぶので使わない）
  // Stripe の受け取り口座の登録から戻ったとき（?cardpay=）は、設定を開いて様子を確かめる（CardPaymentSetup が受け取る）
  useEffect(() => {
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("cardpay")) { setIsSettingsOpen(true); setSettingsTab("pay"); setSettingsDetail(true); }
  }, []);
  const [isParticipantsOpen, setIsParticipantsOpen] = useState(false);
  // 参加者・受付を画面いっぱいに（2026-12-01 問い合わせ「受付表を全画面にできない」）。選んだ形はこの端末で覚える
  const [participantsFull, setParticipantsFull] = useState(false);
  useEffect(() => { try { setParticipantsFull(localStorage.getItem('participantsFull') === '1'); } catch {} }, []);
  const toggleParticipantsFull = () => setParticipantsFull(v => { const n = !v; try { localStorage.setItem('participantsFull', n ? '1' : '0'); } catch {} return n; });
  
  // Mail Modal
  const [isMailModalOpen, setIsMailModalOpen] = useState(false);
  const [mailSubject, setMailSubject] = useState("");
  const [mailBody, setMailBody] = useState("");
  const [mailScheduledTime, setMailScheduledTime] = useState("");
  const [sendingMail, setSendingMail] = useState(false);
  const [mailCopyToMe, setMailCopyToMe] = useState(true); // 控えを自分にも送る（初めから印）
  const [sendingTestMail, setSendingTestMail] = useState(false);
  const [mailQueueList, setMailQueueList] = useState<any[]>([]);
  const [previewMailQueue, setPreviewMailQueue] = useState<any>(null);
  const [eventMailHistory, setEventMailHistory] = useState<any[]>([]); // このイベントの配信履歴
  const [showEventHistory, setShowEventHistory] = useState(false); // 参加者画面：配信履歴パネルの開閉
  // ✅ これを足すだけで波線は消えるぞい！
  const [modalStep, setModalStep] = useState(1);
  const [isWelcomeModalOpen, setIsWelcomeModalOpen] = useState(false);
  const [showGuideTooltip, setShowGuideTooltip] = useState(false);
  const [isUpgradeModalOpen, setIsUpgradeModalOpen] = useState(false);
  // ▼ ここから貼り付ける ▼
  const [mailTargetType, setMailTargetType] = useState<'checked-in' | 'all' | 'individual' | 'selected'>('checked-in');
  const [targetParticipant, setTargetParticipant] = useState<ReservationData | null>(null);
  
  const [selectedParticipantIds, setSelectedParticipantIds] = useState<string[]>([]);
  const toggleSelectAll = () => {
    if (selectedParticipantIds.length === participants.length) setSelectedParticipantIds([]);
    else setSelectedParticipantIds(participants.map(p => p.id));
  };
  const toggleSelectParticipant = (id: string) => {
    setSelectedParticipantIds(prev => prev.includes(id) ? prev.filter(pid => pid !== id) : [...prev, id]);
  };
  // ▲ ここまで貼り付ける ▲
  const [orgName, setOrgName] = useState("絆太郎 Event Manager"); 
  const [eventsReady, setEventsReady] = useState(false);
  // 「次はここ」のガイド（2026-12-04 塙さん）：作る画面で欄を順に案内 → 閉じたら、できたイベントの「URL」を案内
  const [formGuide, setFormGuide] = useState(false);
  const [openIds, setOpenIds] = useState<Set<string> | null>(null); // 新しく作る画面を開いたときにあったイベント（閉じたときに、できたイベントを見分ける）
  const [cardGuideId, setCardGuideId] = useState<string | null>(null);
  const [guideOn, setGuideOn] = useState(true);
  useEffect(() => { setGuideOn(guideEnabled()); }, []);
  const openNewEvent = () => {
    setShowGuideTooltip(false);
    setSelectedEvent(null);
    setOpenIds(new Set(events.map((e) => e.id)));
    setCardGuideId(null);
    setFormGuide(guideEnabled());
    setIsEventModalOpen(true);
  };
  const closeEventModal = () => {
    setIsEventModalOpen(false);
    setFormGuide(false);
    if (openIds && guideEnabled()) {
      const made = events.find((e) => !openIds.has(e.id));
      if (made) setCardGuideId(made.id);
    }
    setOpenIds(null);
  }; // イベントを1回読み終えた（0件のときのおもてなしのカードを、読み込み中に出さないため）
  const [editingOrgName, setEditingOrgName] = useState(""); 

  const [legalCompanyName, setLegalCompanyName] = useState(""); // 正式な会社名
  const [representative, setRepresentative] = useState("");     // 代表者名
  const [legalAddress, setLegalAddress] = useState("");        // 所在地
  const [legalPhone, setLegalPhone] = useState("");          // 連絡先電話番号
  const [legalEmail, setLegalEmail] = useState("");           // 連絡先メールアドレス
  const [legalHomepage, setLegalHomepage] = useState("");      // 公式HP
  const [privacyPolicyUrl, setPrivacyPolicyUrl] = useState(""); // 独自プライバシーポリシーURL
  const [invoiceRegNo, setInvoiceRegNo] = useState("");         // インボイスの登録番号（T＋13けた・任意。領収証に載る）
  const [receiptTarget, setReceiptTarget] = useState<any>(null); // 領収証を出す申込（参加者リストから）

  const [currentEventForList, setCurrentEventForList] = useState<EventData | null>(null);
  const [participants, setParticipants] = useState<ReservationData[]>([]);
  const [cancelledParticipants, setCancelledParticipants] = useState<ReservationData[]>([]);
  const [participantSortMode, setParticipantSortMode] = useState<'reception' | 'kana'>('reception');

  const sortedParticipants = useMemo(() => {
    if (participantSortMode === 'kana') {
      // ふりがなはカスタム項目（customAnswers）として収集されるため、
      // 「ふりがな」系ラベルの回答をソートキーに使う（無ければ氏名でフォールバック）
      const isKanaLabel = (label: string) => /ふりがな|フリガナ|よみがな|ヨミガナ|読み仮名|かな|カナ|kana/i.test(label);
      const keyOf = (p: any): string => {
        const ca = p?.customAnswers;
        if (Array.isArray(ca)) {
          // 新形式（配列）
          const found = ca.find((a: any) => a?.label && isKanaLabel(String(a.label)));
          const v = found && (Array.isArray(found.value) ? found.value[0] : found.value);
          if (v && String(v).trim()) return String(v).trim();
        } else if (ca && typeof ca === 'object') {
          // 旧形式（オブジェクト）
          const key = Object.keys(ca).find((k) => isKanaLabel(k));
          const raw = key != null ? ca[key] : null;
          const v = Array.isArray(raw) ? raw[0] : raw;
          if (v && String(v).trim()) return String(v).trim();
        }
        return String(p?.name || '').trim();
      };
      return [...participants].sort((a, b) =>
        keyOf(a).localeCompare(keyOf(b), 'ja')
      );
    }
    return participants;
  }, [participants, participantSortMode]);
  const [selectedEvent, setSelectedEvent] = useState<EventData | null>(null);
  
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminName, setNewAdminName] = useState(""); // ✨ お名前用を追加だばい！
  
  const [newAdminBranch, setNewAdminBranch] = useState(""); 
  const [newAdminTenantId, setNewAdminTenantId] = useState(""); 
  
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sourceEv, setSourceEv] = useState<any>(null); // 入口ごとのURL を開いているイベント
  const [copiedApplyId, setCopiedApplyId] = useState<string | null>(null); // 申し込みフォーム(/apply)URLコピー用
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [feedbacks, setFeedbacks] = useState<any[]>([]);
  const [preFeedbacks, setPreFeedbacks] = useState<any[]>([]);
  const [feedbackTab, setFeedbackTab] = useState<"post" | "pre">("post");
  // ▼▼▼ 追加：複製機能のロジック ▼▼▼
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  // ✨ SNSリンク用のStateを追加だばい！
  const [instagramUrl, setInstagramUrl] = useState("");
  const [lineUrl, setLineUrl] = useState("");
  const [facebookUrl, setFacebookUrl] = useState("");
  // テナント情報をここで確定させる
  const currentTenantData = tenantList.find(t => t.id === currentUserTenant);
  
  // 両方の判定を持っておくのがコツだばい！
  const isFreePlan = currentTenantData?.plan?.toUpperCase() === 'FREE';
  // プロはスタンダードの全機能を含む（複製・2件目からの作成をフリーと同じに止めない）
  const isStandard = ['STANDARD', 'PRO'].includes(currentTenantData?.plan?.toUpperCase() || '');
  // 管理の人の数（運営のアカウントは数えない）。スタンダードは3人まで込み・4人目から1人ずつ料金が加わる
  const myMemberCount = adminUsers.filter(u => u.tenantId === currentUserTenant && isCountedAdmin(u.email)).length;
  // 💳 リンク・振込で払っていただくイベントの「支払い済み」の印（主催者が確かめて付ける・外す）
  const handleTogglePaid = async (p: ReservationData, paid: boolean) => {
    if (!currentEventForList) return;
    if (!paid && !confirm(`${p.name} 様の「支払い済み」を外して「未確認」に戻しますか？`)) return;
    try {
      await updateDoc(doc(db, "events", currentEventForList.id, "reservations", p.id), paid
        ? { paymentStatus: 'paid', paymentMethod: 'link', paidAt: serverTimestamp() }
        : { paymentStatus: 'unpaid', paymentMethod: 'link', paidAt: null });
    } catch (e) {
      console.error("支払いの印の保存に失敗:", e);
      alert("保存できませんでした。通信状況を確認して、もう一度押してください。");
    }
  };

  // ❌ 参加者のキャンセル処理（返金対応・通知メール統合版）
  const handleCancelParticipant = async (p: ReservationData) => {
    if (!currentEventForList) return;

    // 返金するのはカードで受け取った申込だけ（サーバーも stripeSessionId がある申込だけ返金する）
    const isPaid = (p as any).paymentStatus === 'paid' && !!(p as any).stripeSessionId;
    const paidByLink = (p as any).paymentStatus === 'paid' && (p as any).paymentMethod === 'link';
    const confirmMsg = isPaid
      ? `${p.name} 様の申し込みをキャンセルし、参加費を返金しますか？\n（※キャンセルと返金処理が行われ、本人に通知メールが届きます）`
      : paidByLink
      ? `${p.name} 様の申し込みをキャンセルし、本人へ通知メールを送信しますか？\n（※リンク・振込で受け取った参加費の返金は、お使いの決済サービスや振込で行ってください）`
      : `${p.name} 様の申し込みをキャンセルし、本人へ通知メールを送信しますか？\n（※この操作は取り消せません）`;

    if (!confirm(confirmMsg)) return;

    try {
      const res = await fetch('/api/cancel-registration', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reservationId: p.id,
          eventId: currentEventForList.id,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      if (isPaid && data.refunded) {
        alert(`キャンセル完了！¥${data.refundAmount?.toLocaleString() || 0}（${data.refundRate}%）を返金しました。本人に通知メール送信済みです。`);
      } else if (isPaid && data.refundRate === 0) {
        alert("キャンセル完了！キャンセルポリシーにより返金なし（0%）です。本人に通知メール送信済みです。");
      } else if (isPaid && !data.refunded) {
        alert("キャンセルは完了しましたが、返金処理に失敗しました。Stripeダッシュボードから手動で返金してください。");
      } else if (paidByLink) {
        alert("キャンセル完了！本人に通知メールを送信しました。リンク・振込で受け取った参加費の返金は、お使いの決済サービスや振込で行ってください。");
      } else {
        alert("キャンセル完了！本人に通知メールを送信しました。");
      }
    } catch (error) {
      console.error("Cancel Error:", error);
      alert("キャンセル処理に失敗しました。通信状況を確認してください。");
    }
  };

 // 📂 app/admin/page.tsx 147行目付近

  const handleDuplicate = async (e: React.MouseEvent, event: EventData) => {
  e.stopPropagation();

  // ★ スタンダード（サブスク）以外は、たとえスポットでお金を払ってても複製は禁止だぞい！
  if (!isStandard) {
    setIsUpgradeModalOpen(true);
    return;
  }

  if (!confirm('このイベントを複製しますか？')) return;
    
    setDuplicatingId(event.id);
    try {
      // IDと作成日以外のデータをコピー
      const { id, createdAt, ...eventData } = event; 
      
      await addDoc(collection(db, 'events'), {
        ...eventData,
        title: `${eventData.title} のコピー`, // タイトルを変更
        status: 'draft', // ステータスは必ず下書きに戻すっぺ！
        isSpotPaid: false, // ★重要：コピー先は「未払い」状態からスタートだぞい！
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      console.error("Duplicate error:", error);
      alert("複製に失敗しました。"); // 標準語でスマートに！
    } finally {
      setDuplicatingId(null);
    }
  };
  // ▲▲▲ 追加ここまで ▲▲▲

  const router = useRouter();
  // ★追加： 「本部」という名前を、会社名（署名）に書き換える関数
  const formatBranchName = (bName: string) => {
    // もし名前が「本部」で、かつ署名名(orgName)が設定されていたら、署名名を表示
    if (bName === "本部" && orgName) return orgName;
    return bName;
  };

  // ★安全装置: 変なデータが来てもエラーにしない関数
  const safeStr = (val: any) => {
    if (typeof val === 'string') return val;
    // オブジェクトが来たら無理やり文字列に変換せず、空文字か安全な値を返す
    return "";
  };

  // Auth & Data Fetching
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser?.email) { router.push("/admin/login"); return; }
      
      const currentEmailClean = currentUser.email.replace(/\s+/g, '').toLowerCase();
      const superAdminEmailClean = SUPER_ADMIN_EMAIL.replace(/\s+/g, '').toLowerCase();

      try {
        const tenants = await fetchAllTenants();
        setTenantList(tenants);
      } catch (e) {
        console.error("Tenants fetch error", e);
      }

      if (currentEmailClean === superAdminEmailClean) {
        setUser(currentUser);
        setCurrentUserTenant("super_admin");
        setIsSuperAdminMode(true);
      } else {
        const d = await getDoc(doc(db, "admin_users", currentUser.email));
        if (d.exists()) {
           const data = d.data() as AdminUser;
           setUser(currentUser);

           if (safeStr(data.branchId) === "sys_master_v9Xk2_secret") {
             setCurrentUserTenant("super_admin");
             setIsSuperAdminMode(true);
           } else {
             setCurrentUserTenant(safeStr(data.tenantId) || "demo");
             setIsSuperAdminMode(false);
           }
        } else { 
          if (currentEmailClean === superAdminEmailClean) {
             setUser(currentUser);
             setCurrentUserTenant("super_admin");
             setIsSuperAdminMode(true);
          } else {
             router.push("/onboarding");
             return;
          }
        }
      }
      setLoading(false); // Loading終了を確実に呼ぶ
    });
    return () => unsubscribe();
  }, [router]);

  // ▼ ここを追加：初回ログイン判定ロジック
  useEffect(() => {
    if (!loading && user) {
      // ユーザーごとに「見たよ」フラグを保存するっぺ
      const hasVisited = localStorage.getItem(`bantaro_visited_${user.email}`);
      if (!hasVisited) {
        setIsWelcomeModalOpen(true);
      }
    }
  }, [user, loading]);

  // モーダルを閉じる時の関数
  const closeWelcomeModal = () => {
    if (user?.email) {
      localStorage.setItem(`bantaro_visited_${user.email}`, 'true');
    }
    setIsWelcomeModalOpen(false);
    // ウェルカムモーダルを閉じた後、新規イベントボタンへのガイドを表示
    setTimeout(() => setShowGuideTooltip(true), 500);
  };

useEffect(() => {
    if (!user || !currentUserTenant) return; // テナントID確定まで待つ

    // 1. イベント取得（スーパー管理者は全件、それ以外は自分のテナントのみ）
    const eventQuery = isSuperAdminMode 
      ? query(collection(db, "events"))
      : query(collection(db, "events"), where("tenantId", "==", currentUserTenant));

    const unsub1 = onSnapshot(eventQuery, (s) => {
      const d = s.docs.map(doc => ({ id: doc.id, ...doc.data() })) as EventData[];
      d.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
      setEvents(d); 
      setEventsReady(true);
    });

    // 2. 管理者一覧取得（同上）
    const adminQuery = isSuperAdminMode
      ? query(collection(db, "admin_users"))
      : query(collection(db, "admin_users"), where("tenantId", "==", currentUserTenant));

    const unsub2 = onSnapshot(adminQuery, (s) => setAdminUsers(s.docs.map(d => d.data() as AdminUser)));

    // mail_queue（セミナーメール予約配信）を取得
    // ★テナント分離: 自分のテナント宛のみ取得（スーパー管理者は全件）。
    //   単一フィールドwhereのため複合インデックス不要。createdAt順はクライアント側でソート。
    const mqQuery = isSuperAdminMode
      ? query(collection(db, "mail_queue"), orderBy("createdAt", "desc"))
      : query(collection(db, "mail_queue"), where("tenantId", "==", currentUserTenant));
    const unsub4 = onSnapshot(mqQuery, (s) => {
      const list = s.docs.map(d => ({ id: d.id, ...d.data() } as any));
      list.sort((a: any, b: any) => {
        const ta = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : new Date(a.createdAt || 0).getTime();
        const tb = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : new Date(b.createdAt || 0).getTime();
        return tb - ta;
      });
      setMailQueueList(list);
    });

    // 3. 設定（署名・組織名）の取得 ★ここが重要！
    // 共通の "settings/config" ではなく、自分のテナント情報を参照するように変更
    const unsub3 = onSnapshot(doc(db, "tenants", currentUserTenant), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        // データがあればそれをセット。なければ "Event Manager" などのデフォルト値
        const name = data.orgName || data.name || "絆太郎"; // orgName(署名用)優先、なければテナント名
        setOrgName(name);
        setEditingOrgName(name);
        // ✨ 法人情報をセット
        setLegalCompanyName(data.legalCompanyName || "");
        setRepresentative(data.representative || "");
        setLegalAddress(data.address || "");
        setLegalPhone(data.phone || "");
        setLegalEmail(data.legalEmail || "");
        setLegalHomepage(data.homepage || "");
        setPrivacyPolicyUrl(data.privacyPolicyUrl || "");
        setInvoiceRegNo(data.invoiceRegistrationNumber || "");
      }
    });

    return () => { unsub1(); unsub2(); unsub3(); unsub4(); };
  }, [user, currentUserTenant, isSuperAdminMode]); // 依存配列に currentUserTenant を追加
// ▲▲▲ 修正ここまで ▲▲▲

  // 参加者画面 or メール送信モーダルを開いている間、そのイベントの配信予約・送信履歴を読み込む
  // （Firestore のルールは自分のテナントの分しか読ませないので、テナントの管理者は tenantId でも絞る。
  //   旧データの tenantId は 2026-07 の修復で全件に入っている）
  useEffect(() => {
    const active = (isParticipantsOpen || isMailModalOpen) && currentEventForList?.id;
    if (!active) { setEventMailHistory([]); return; }
    if (!isSuperAdminMode && !currentUserTenant) return;
    const q = isSuperAdminMode
      ? query(collection(db, "mail_queue"), where("eventId", "==", currentEventForList.id))
      : query(collection(db, "mail_queue"), where("eventId", "==", currentEventForList.id), where("tenantId", "==", currentUserTenant));
    const unsub = onSnapshot(q, (s) => {
      const list = s.docs.map(d => ({ id: d.id, ...d.data() } as any));
      list.sort((a: any, b: any) => {
        const ta = a.createdAt?.toDate ? a.createdAt.toDate().getTime() : new Date(a.createdAt || 0).getTime();
        const tb = b.createdAt?.toDate ? b.createdAt.toDate().getTime() : new Date(b.createdAt || 0).getTime();
        return tb - ta;
      });
      setEventMailHistory(list);
    }, (err) => { console.error("event mail history load error:", err); setEventMailHistory([]); });
    return () => unsub();
  }, [isParticipantsOpen, isMailModalOpen, currentEventForList, isSuperAdminMode, currentUserTenant]);

  useEffect(() => {
    if (events.length === 0) return;
    const unsubs = events.map(ev => {
       return onSnapshot(collection(db, "events", ev.id, "reservations"), (snap) => {
          // 🏆 【修正！】全件数（snap.size）ではなく、キャンセル以外を数えるぞい！
          const activeCount = snap.docs.filter(doc => doc.data().status !== 'cancelled').length;
          setCounts(prev => ({...prev, [ev.id]: activeCount}));
       });
    });
    return () => unsubs.forEach(u => u());
  }, [events]);

  useEffect(() => {
    if (!isParticipantsOpen || !currentEventForList) { setParticipants([]); setCancelledParticipants([]); return; }
    const q = query(collection(db, "events", currentEventForList.id, "reservations"), orderBy("createdAt", "asc"));

    return onSnapshot(q, (s) => {
      const allData = s.docs.map(d => {
        const data = d.data();
        return {
           id: d.id,
           ...data,
           checkedIn: data.status === 'attended' || data.checkedIn === true
        };
      }) as ReservationData[];

      setParticipants(allData.filter((p: any) => p.status !== 'cancelled'));
      setCancelledParticipants(allData.filter((p: any) => p.status === 'cancelled'));
    });
  }, [isParticipantsOpen, currentEventForList]);

  useEffect(() => {
    if (!isFeedbackOpen || !currentEventForList) return;
    
    // フィードバック（回答）をリアルタイム取得
    const q = query(collection(db, "events", currentEventForList.id, "feedbacks"), orderBy("createdAt", "desc"));
    const q2 = query(collection(db, "events", currentEventForList.id, "pre_feedbacks"), orderBy("createdAt", "desc"));
    const unsub1 = onSnapshot(q, (snapshot) => {
       setFeedbacks(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    const unsub2 = onSnapshot(q2, (snapshot) => {
       setPreFeedbacks(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    return () => { unsub1(); unsub2(); };
  }, [isFeedbackOpen, currentEventForList]);

  // Actions
  const handleLogout = async () => { await signOut(auth); router.push("/"); };
  const handleDelete = async (e: React.MouseEvent, id: string) => { e.stopPropagation(); if(confirm("削除しますか？")) deleteDoc(doc(db, "events", id)); };
  
  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminEmail) return;
    if (!newAdminBranch || !newAdminTenantId) {
      alert("所属を選択してください");
      return;
    }
    
    if (!confirm(`${newAdminEmail} を管理者に追加しますか？\n所属: ${newAdminBranch}`)) return;

    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) { alert("ログインが切れています。再ログインしてください"); return; }
      const res = await fetch('/api/admin/add', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`,
        },
        body: JSON.stringify({
           email: newAdminEmail,
           branchId: newAdminBranch,
           tenantId: newAdminTenantId
        }),
      });
      const data = await res.json();
      if (!res.ok) { alert(`エラー: ${data.error}`); return; }
      alert(`追加しました！\n所属: ${newAdminBranch}`);
      setNewAdminEmail(""); 
      setNewAdminBranch(""); 
      setNewAdminTenantId("");
    } catch (err) { console.error(err); alert("通信エラーが発生しました"); }
  };

  const [inviting, setInviting] = useState(false); // 送信中フラグ

  // ✨ targetName を追加したぞい！
const handleInviteStaff = async (e: React.FormEvent, rawEmail: string, targetName: string, targetTenantId: string, targetBranch: string) => {
  e.preventDefault();
  const targetEmail = rawEmail.trim().toLowerCase(); // admin_users のIDは小文字（ログインのメールと Firestore のルールがそれで探す）
  if (!targetEmail || !targetName || !targetTenantId) return alert("名前とメアドを入れてくんちぇ！");

  // 4人目からは料金が加わることを、招待の前に伝える（もういる人の招待し直しは数えない）
  const isNewMember = !adminUsers.some(u => u.email === targetEmail);
  const feeNote = isNewMember && extraAdmins(currentTenantData?.plan?.toLowerCase(), myMemberCount + 1) > 0
    ? `\n\n※スタンダードは管理の人${INCLUDED_ADMINS}人までです。${myMemberCount + 1}人目になるので、1人あたり月${withTax(EXTRA_ADMIN_PRICE).toLocaleString()}円（税込）が加わります。`
    : "";

  if (!confirm(`${targetName} さんを「絆太郎」に招待してもいいべか？${feeNote}`)) return;

  setInviting(true);
  try {
    // 1. DB（admin_users）に名前も一緒に登録するっぺ
    await setDoc(doc(db, "admin_users", targetEmail), {
      name: targetName, // ✨ 名前を保存！
      email: targetEmail,
      tenantId: targetTenantId,
      branchId: targetBranch,
      role: "staff",
      addedAt: serverTimestamp(),
    });

    // 2. メール送信APIにお名前もバトンタッチするぞい！
    const res = await fetch('/api/invite', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser?.getIdToken()}` }, // ログインした管理者として呼ぶ
      body: JSON.stringify({ 
        email: targetEmail, 
        name: targetName, // ✨ これでメールに名前がいくっぺ！
        tenantId: targetTenantId,
        tenantName: orgName 
      }),
    });

    if (res.ok) {
      alert("招待メールを飛ばしたぞい！");
      setNewAdminEmail("");
      setNewAdminName(""); // ✨ 入力欄を空にする
      setNewAdminBranch("");
    } else {
      throw new Error("メールの送信に失敗したっぺ...");
    }
  } catch (err: any) {
    console.error(err);
    alert("エラーだばい: " + err.message);
  } finally {
    setInviting(false);
  }
};

  const handleRemoveAdmin = async (email: string) => { if(email!==SUPER_ADMIN_EMAIL && confirm("削除しますか？")) deleteDoc(doc(db, "admin_users", email)); };
  
  const toggleCheckIn = async (r: ReservationData) => {
    if (!currentEventForList) return;
    const ref = doc(db, "events", currentEventForList.id, "reservations", r.id);
    const newStatus = r.checkedIn ? null : "attended";
    await updateDoc(ref, { 
       status: newStatus,
       checkedIn: !r.checkedIn,
       attendedAt: r.checkedIn ? null : new Date().toISOString()
    });
  };
  
  const handleSaveTenantSettings = async () => {
  // インボイスの登録番号は T と13けたの数字（空はなし）
  const regNo = invoiceRegNo.trim().toUpperCase();
  if (regNo && !/^T\d{13}$/.test(regNo)) { alert("インボイスの登録番号は、T と13けたの数字で入れてください（例：T1234567890123）。"); return; }
  try {
    await updateDoc(doc(db, "tenants", currentUserTenant), { 
      orgName: editingOrgName, // 表の顔（CARE DESIGN WORKS）
      legalCompanyName,        // 裏の顔（株式会社はなひろ）
      representative,
      address: legalAddress,
      phone: legalPhone,
      legalEmail: legalEmail,
      homepage: legalHomepage,
      privacyPolicyUrl,
      invoiceRegistrationNumber: regNo,
      instagramUrl,
      lineUrl,
      facebookUrl,
      updatedAt: serverTimestamp()
    });
    alert("保存しました。");
  } catch (e) { 
    alert("保存に失敗した..."); 
    console.error(e); 
  }
};

  const openMailModal = (target?: ReservationData) => {
    if (!currentEventForList) return;
    
    if (target) {
       setTargetParticipant(target);
       setMailTargetType('individual');
       setMailSubject(`【${currentEventForList.title}】ご案内`);
       setMailBody(`${target.name} 様\n\nお世話になっております。\n${orgName}です。\n\n`);
    } else if (selectedParticipantIds.length > 0) {
       // ▼ 複数選択モード
       setTargetParticipant(null);
       setMailTargetType('selected');
       setMailSubject(`【${currentEventForList.title}】ご案内`);
       setMailBody(`参加者各位\n\nお世話になっております。\n${orgName}です。\n\n`);
    } else {
       setTargetParticipant(null);
       setMailTargetType('checked-in'); 
       setMailSubject(MAIL_TEMPLATES.thankyou.subject);
       setMailBody(MAIL_TEMPLATES.thankyou.body(currentEventForList.title, orgName));
    }
    setIsMailModalOpen(true);
  };

  const applyTemplate = (key: keyof typeof MAIL_TEMPLATES) => {
    if (!currentEventForList) return;
    const tmpl = MAIL_TEMPLATES[key];
    setMailSubject(tmpl.subject);
    setMailBody(typeof tmpl.body === 'function' ? tmpl.body(currentEventForList.title, orgName) : tmpl.body);
    
    if (key === 'remind' || key === 'ticket') {
       if (mailTargetType !== 'individual' && mailTargetType !== 'selected') setMailTargetType('all');
    } else if (key === 'thankyou' || key === 'survey') {
       if (mailTargetType !== 'individual' && mailTargetType !== 'selected') setMailTargetType('checked-in');
    }
  };

  // 送信先（個別・選択・全員・受付済みのみ）。送信とテスト送信の両方で使う
  const pickMailTargets = (): ReservationData[] => {
    if (mailTargetType === 'individual' && targetParticipant) return [targetParticipant];
    // ▼ チェックされた人だけを抽出
    if (mailTargetType === 'selected') return participants.filter(p => selectedParticipantIds.includes(p.id));
    return mailTargetType === 'all' ? participants : participants.filter(p => p.checkedIn);
  };

  // 自分にテスト送信：ログインしている本人へ1通だけ（宛名は1人目の方。参加者には送らない・履歴にも残らない）
  const sendTestMail = async () => {
    if (!currentEventForList) return;
    if (!mailSubject || !mailBody) { alert("件名と本文を入力してください。"); return; }
    const sample = pickMailTargets()[0];
    setSendingTestMail(true);
    try {
      const res = await fetch('/api/send-thankyou', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser?.getIdToken()}` },
        body: JSON.stringify({
          test: true,
          eventId: currentEventForList.id,
          subject: mailSubject,
          body: mailBody,
          recipients: sample ? [{ name: sample.name, email: sample.email, id: sample.id }] : [],
        }),
      });
      const r = await res.json().catch(() => ({} as any));
      if (res.ok) alert(`${r.to} にテストメールを送りました。${r.sampleName ? `宛名は「${r.sampleName} 様」で入れています。` : ''}受信トレイを確かめてください。`);
      else alert(r.error || "テスト送信できませんでした。");
    } catch (e) { alert("通信エラーが発生しました"); } finally { setSendingTestMail(false); }
  };

  const sendMail = async () => {
    if (!currentEventForList) return;

    const targets = pickMailTargets();

    if (targets.length === 0) { alert("送信対象がいません。"); return; }
    if (!mailSubject || !mailBody) { alert("件名と本文を入力してください。"); return; }
    
    const targetName = mailTargetType === 'individual' 
       ? `${targetParticipant?.name} 様` 
       : (mailTargetType === 'selected' ? `【選択した${targets.length}名】` : (mailTargetType === 'all' ? "【全員】" : "【受付済（参加者）のみ】"));

    const copyLine = mailCopyToMe ? `\n控え: ${user?.email || '自分'} にも1通` : '';
    const confirmMsg = mailScheduledTime
      ? `【予約配信の確認】\n宛先: ${targetName}\n件数: ${targets.length} 名${copyLine}\n配信日時: ${new Date(mailScheduledTime).toLocaleString('ja-JP')}\n\n予約しますか？`
      : `【最終確認】\n宛先: ${targetName}\n件数: ${targets.length} 名${copyLine}\n\nお一人ずつ宛名（〇〇様）を入れて送信します。\n送信には少し時間がかかりますが、そのままお待ちください。\n\n本当によろしいですか？`;

    if (!confirm(confirmMsg)) return;

    setSendingMail(true);
    try {
      const res = await fetch('/api/send-thankyou', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser?.getIdToken()}` }, // ログインした管理者として呼ぶ（宛先はサーバーが申込の記録から決める）
        body: JSON.stringify({
          recipients: targets.map(p => ({ name: p.name, email: p.email, id: p.id })),
          subject: mailSubject,
          body: mailBody,
          tenantName: orgName || "", // 差出人名（テナントの表示名）。未指定だとAPIがtenantIdから解決
          tenantId: currentEventForList.tenantId || "",
          eventId: currentEventForList.id,
          eventTitle: currentEventForList.title,
          eventDate: currentEventForList.date,
          venueName: currentEventForList.venueName || "詳細は本文をご確認ください",
        contactName: currentEventForList.contactName || orgName,
        contactEmail: currentEventForList.contactEmail || "",
        contactPhone: currentEventForList.contactPhone || "",
        scheduledAt: mailScheduledTime ? new Date(mailScheduledTime).toISOString() : undefined,
        copyToMe: mailCopyToMe, // 控えの送り先はサーバーがログインした本人に決める
        }),
      });
      const r = await res.json().catch(() => ({} as any));
      if (res.ok) {
        const copyMsg = !mailCopyToMe ? ''
          : mailScheduledTime ? (r.copyTo ? `\n控えは同じ時刻に ${r.copyTo} へ届きます。` : '')
          : r.copyTo ? `\n控えを ${r.copyTo} に送りました。` : '\n控えは送れませんでした。';
        alert((mailScheduledTime
          ? `${new Date(mailScheduledTime).toLocaleString('ja-JP')} に ${targets.length}名への配信を予約しました。`
          : r.errorCount
            ? `送信しました：${r.successCount}名（${r.errorCount}名には送れませんでした）。届いたかは「配信履歴」の詳細で見られます。`
            : `送信しました：${r.successCount ?? targets.length}名。届いたかは「配信履歴」の詳細で見られます。`) + copyMsg);
        setIsMailModalOpen(false);
        setMailScheduledTime("");
      } else { alert(r.error || "送信中にエラーが発生しました。"); }
    } catch (e) { alert("通信エラーが発生しました"); } finally { setSendingMail(false); }
  };

  const handleDownloadCSV = async (e: React.MouseEvent, eventId: string, title: string) => {
  e.stopPropagation();

  // ★ ここに追加！フリープランなら門前払いだばい！
  if (isFreePlan) {
    setIsUpgradeModalOpen(true);
    return;
  }

  setDownloadingId(eventId);

  // 電話番号の整形関数
  const formatPhone = (input: any) => {
    if (!input) return "";
    const num = input.toString().replace(/[^0-9]/g, "");
    if (num.length === 11) return num.replace(/^(\d{3})(\d{4})(\d{4})$/, "$1-$2-$3");
    if (num.length === 10) {
      if (num.startsWith("03") || num.startsWith("06")) return num.replace(/^(\d{2})(\d{4})(\d{4})$/, "$1-$2-$3");
      return num.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3");
    }
    return input.toString().replace(/[="]/g, "").trim();
  };

  try {
    // 1. まずイベント情報を取得して、今の質問項目(customFields)を特定するっぺ！
    const eventSnap = await getDoc(doc(db, "events", eventId));
    if (!eventSnap.exists()) { alert("イベントが見つかりません"); return; }
    const eventData = eventSnap.data();
    const customFields = eventData.customFields || []; // 今の質問リスト

    // 2. 予約データを取得（キャンセル者を最後に並べる）
    const s = await getDocs(query(collection(db, "events", eventId, "reservations")));
    const r = s.docs.map(d => d.data() as any)
      .sort((a, b) => {
        // キャンセル者を最後に
        const aCancelled = a.status === 'cancelled' ? 1 : 0;
        const bCancelled = b.status === 'cancelled' ? 1 : 0;
        if (aCancelled !== bCancelled) return aCancelled - bCancelled;
        return (a.createdAt?.seconds || 0) - (b.createdAt?.seconds || 0);
      });
    if(!r.length) { alert("データなし"); return; }

    // 3. CSVヘッダーの作成
    const baseHeaders = ["ステータス", "名前", "メール", "電話", "形式", "チケット種別", "金額", "追加（懇親会など）"];
    const customLabels = customFields.map((f: any) => f.label);
    const headers = [...baseHeaders, ...customLabels, "申込日時"];

    // 4. 各行のデータ作成
    const csvRows = r.map(x => {
      const cleanPhone = formatPhone(x.phone);

      // ステータス判定
      let statusLabel = "未受付";
      if (x.status === 'cancelled') statusLabel = (x as any).cancelKind === 'sameday' ? "当日キャンセル" : "キャンセル";
      else if (x.checkedIn || x.status === 'attended') statusLabel = "受付済";

      const row = [
        `"${statusLabel}"`,
        `"${x.name || ""}"`,
        `"${x.email || ""}"`,
        `"${cleanPhone}"`,
        `"${x.type === 'online' ? "オンライン" : "会場"}"`,
        `"${x.selectedTicket || "通常参加"}"`,
        `"${x.price || 0}"`,
        `"${addOnsText(x).replace(/"/g, '""')}"`
      ];

      // カスタム回答（配列形式とオブジェクト形式の両方に対応。200文字で切って保存された長い質問の文でも探す）
      customLabels.forEach((label: string) => {
        const val = customAnswerValue(x.customAnswers, label);
        const answer = val == null || val === false ? "" : Array.isArray(val) ? val.join("/") : String(val);
        row.push(`"${answer.replace(/"/g, '""')}"`);
      });

      row.push(`"${x.createdAt?.toDate ? x.createdAt.toDate().toLocaleString() : ""}"`);
      return row.join(",");
    });

    // 5. CSVの合体とダウンロード
    const csv = [headers.join(","), ...csvRows].join("\r\n");
    const a = document.createElement("a"); 
    a.href = URL.createObjectURL(new Blob([new Uint8Array([0xEF,0xBB,0xBF]), csv], {type:"text/csv"})); 
    a.download = `${title}_参加者リスト.csv`; 
    a.click();

  } catch(err) { 
    console.error(err);
    alert("CSVの作成に失敗しました"); 
  } finally { 
    setDownloadingId(null); 
  }
};
// ... (export default function の中にある downloadFeedbackCSV をこれに書き換え) ...

  const downloadFeedbackCSV = () => {
    if (!feedbacks || feedbacks.length === 0) return alert("データがありません");
    
    // 1. 全回答から「質問の項目名」をすべて洗い出す (重複なし)
    // 順番を揃えるため、イベント設定に保存されているsurveyFieldsがあればそれを優先、なければ回答データから抽出
    let questionKeys: string[] = [];
    
    if (currentEventForList?.surveyFields && Array.isArray(currentEventForList.surveyFields)) {
      questionKeys = currentEventForList.surveyFields.map((f: any) => f.label);
    } else {
      questionKeys = Array.from(new Set(feedbacks.flatMap(f => answerEntries(f.answers).map(([k]) => k))));
    }

    // 2. CSVのヘッダー行を作成 (日時, 評価, [質問1], [質問2]...)
    const headers = ["回答日時", "評価(1-5)", ...questionKeys];
    
    // 3. データをCSV行に変換
    const csvRows = feedbacks.map(fb => {
      // 日付
      const date = fb.createdAt?.toDate ? fb.createdAt.toDate().toLocaleString() : "";
      
      // 各質問への回答を取り出す
      const answerColumns = questionKeys.map(key => {
        const val = answerValue(fb.answers, key);
        // 配列なら結合、文字ならエスケープ処理
        let cellData = "";
        if (Array.isArray(val)) {
          cellData = val.join(" / "); // 複数回答はスラッシュ区切り
        } else if (val) {
          cellData = String(val);
        }
        // CSVで崩れないようにダブルクォートで囲み、中のダブルクォートは2つ重ねる
        return `"${cellData.replace(/"/g, '""')}"`;
      });

      return [
        `"${date}"`,
        fb.rating,
        ...answerColumns
      ].join(",");
    });

    // 4. 全部つなげてBlobにする
    const csvContent = [headers.join(","), ...csvRows].join("\n");
    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `アンケート結果_${currentEventForList?.title || "data"}.csv`;
    link.click();
  };

  const downloadPreFeedbackCSV = () => {
    if (!preFeedbacks || preFeedbacks.length === 0) return alert("データがありません");

    let questionKeys: string[] = [];
    if (currentEventForList?.preSurveyFields && Array.isArray(currentEventForList.preSurveyFields)) {
      questionKeys = currentEventForList.preSurveyFields.map((f: any) => f.label);
    } else {
      questionKeys = Array.from(new Set(preFeedbacks.flatMap(f => answerEntries(f.answers).map(([k]) => k))));
    }

    const headers = ["回答日時", ...questionKeys];
    const csvRows = preFeedbacks.map(fb => {
      const date = fb.createdAt?.toDate ? fb.createdAt.toDate().toLocaleString() : "";
      const answerColumns = questionKeys.map(key => {
        const val = answerValue(fb.answers, key);
        let cellData = "";
        if (Array.isArray(val)) cellData = val.join(" / ");
        else if (val) cellData = String(val);
        return `"${cellData.replace(/"/g, '""')}"`;
      });
      return [`"${date}"`, ...answerColumns].join(",");
    });

    const csvContent = [headers.join(","), ...csvRows].join("\n");
    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `事前アンケート結果_${currentEventForList?.title || "data"}.csv`;
    link.click();
  };

  const copyEmails = (type: "checked-in" | "all") => {
    const t = type==="checked-in"?participants.filter(p=>p.checkedIn):participants;
    if(!t.length)alert("対象なし"); else {navigator.clipboard.writeText(t.map(p=>p.email).join(", ")); alert("コピー完了");}
  };

  const handleAdminBranchChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    if (!val) {
       setNewAdminBranch("");
       setNewAdminTenantId("");
       return;
    }
    const [tid, bname] = val.split("::");
    setNewAdminTenantId(tid);
    setNewAdminBranch(bname);
  };

  const filteredEvents = events;
  
  const targetCount = mailTargetType === 'individual' ? 1 : (mailTargetType === 'selected' ? selectedParticipantIds.length : (mailTargetType === 'all' ? participants.length : participants.filter(p => p.checkedIn).length));

  
  if (permissionError) return <div className="h-screen flex items-center justify-center bg-slate-950 text-white"><ShieldAlert className="text-red-500 w-16 mb-4"/><p>権限がありません</p></div>;
  if (loading || !user) return <div className="h-screen flex items-center justify-center bg-slate-950 text-white"><div className="animate-spin rounded-full h-12 w-12 border-t-2 border-indigo-500"></div></div>;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-600 font-sans">
      {sourceEv && (
        <SourceLinksModal
          ev={sourceEv}
          onClose={() => setSourceEv(null)}
          onSaved={(links) => setEvents((prev) => prev.map((x) => (x.id === sourceEv.id ? ({ ...x, sourceLinks: links } as EventData) : x)))}
        />
      )}
      {/* ▼▼▼ 1. このスタイル定義を追加してください ▼▼▼ */}
      <style>{`
        @keyframes burnEffect {
          0% { background-position: 0% 50%; box-shadow: 0 0 5px rgba(249, 115, 22, 0.5); }
          50% { background-position: 100% 50%; box-shadow: 0 0 20px rgba(220, 38, 38, 0.8), 0 0 10px rgba(251, 191, 36, 0.6); transform: scale(1.02); }
          100% { background-position: 0% 50%; box-shadow: 0 0 5px rgba(249, 115, 22, 0.5); }
        }
        .btn-fire {
          background: linear-gradient(90deg, #f59e0b, #ef4444, #f97316); /* 黄→赤→オレンジ */
          background-size: 200% 200%; /* グラデーションを伸ばして動かす */
          animation: burnEffect 2s infinite ease-in-out; /* 2秒かけてメラメラ動く */
          border: none; /* 枠線を消す */
        }
      `}</style>
      <header className="bg-white/90 backdrop-blur-xl border-b border-slate-200 sticky top-0 z-50 shadow-sm">
  <div className="max-w-7xl mx-auto px-4 h-16 flex justify-between items-center relative">
    
    {/* 左側：ロゴとインフォ */}
    <div className="flex items-center gap-3 shrink-0">
      <img src="/icon.webp" alt="絆太郎" className="h-8 w-8 object-contain" />
      <h1 className="text-xl font-bold text-slate-800 hidden sm:block">絆太郎</h1>
      
      {/* インフォメーションボタン（これだけは外に出しておくと便利だっぺ！） */}
      <button onClick={() => router.push("/admin/info")} className="relative flex items-center gap-2 px-3 py-1.5 bg-slate-100 text-slate-600 rounded-full hover:bg-orange-50 transition-all border border-slate-200">
        <Megaphone size={14} /> 
        <span className="hidden md:inline text-xs font-bold">Information</span>
        <InfoBadge email={user?.email} />
      </button>
      {/* 使い方（画面の写真つき・別のタブで開く） */}
      <a href="/guide" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 text-slate-600 rounded-full hover:bg-orange-50 transition-all border border-slate-200">
        <BookOpen size={14} />
        <span className="text-xs font-bold">使い方</span>
      </a>
    </div>

    {/* 【PC版】横並びメニュー（md以上の画面で見える） */}
    <div className="hidden md:flex gap-2 items-center">
      {/* 1. 名刺スキャン */}
      <button onClick={() => router.push("/admin/marketing/scan")} className="bg-white border border-slate-200 text-slate-600 px-3 py-1.5 rounded-lg text-xs font-bold flex gap-1.5 items-center hover:bg-orange-50">
  <ScanLine size={16} /> <span>名刺スキャン</span>
</button>
      {/* 2. 絆リスト */}
      <button onClick={() => router.push("/admin/marketing")} className="bg-white border border-slate-200 text-slate-600 px-3 py-1.5 rounded-lg text-xs font-bold flex gap-1.5 items-center hover:bg-orange-50">
        <Mail size={16}/> <span>絆リスト</span>
      </button>
      {/* 3. 分析 */}
      <button onClick={() => router.push("/admin/analytics")} className="bg-white border border-slate-200 text-slate-600 px-3 py-1.5 rounded-lg text-xs font-bold flex gap-1.5 items-center hover:bg-orange-50">
        <BarChart2 size={16}/> <span>分析</span>
      </button>
      {/* 4. 当日受付 */}
      <button onClick={() => router.push("/admin/scan")} className="bg-white border border-slate-200 text-slate-600 px-3 py-1.5 rounded-lg text-xs font-bold flex gap-1.5 items-center hover:bg-orange-50">
        <ScanBarcode size={16}/> <span>当日受付</span>
      </button>
      {/* 5. 契約 */}
      <button onClick={() => router.push("/dashboard")} className="bg-white border border-slate-200 text-slate-600 px-3 py-1.5 rounded-lg text-xs font-bold flex gap-1.5 items-center hover:bg-slate-100">
        <CreditCard size={16}/> <span>契約</span>
      </button>
      {/* 2.8 営業ツール（リッチメール） ✨新登場だばい！ */}
      <button
        onClick={() => router.push("/admin/marketing/newsletter")}
        className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-3 py-1.5 rounded-lg text-xs font-black flex gap-1.5 items-center hover:shadow-md transition-all shadow-blue-200/50 border-none"
      >
        <Sparkles size={16}/> <span>営業ツール</span>
      </button>

      {/* 2.9 AIメルマガ自動配信（NEW・オプション機能） */}
      <button
        onClick={() => router.push("/admin/settings/dx-newsletter")}
        className="bg-gradient-to-r from-emerald-500 to-teal-600 text-white px-3 py-1.5 rounded-lg text-xs font-black flex gap-1.5 items-center hover:shadow-md transition-all shadow-emerald-200/50 border-none"
      >
        <Megaphone size={16}/> <span>AIメルマガ</span>
      </button>

      <div className="w-px h-4 bg-slate-200 mx-1" /> {/* 仕切り線 */}
      
      {/* 6. 設定 / 7. ログアウト */}
      <button onClick={()=>setIsSettingsOpen(true)} className="p-1.5 hover:bg-slate-100 rounded-md text-slate-500"><Settings size={20}/></button>
      <button onClick={handleLogout} className="p-1.5 hover:bg-red-50 rounded-md text-slate-500 hover:text-red-500"><LogOut size={20}/></button>
    </div>

    {/* 【スマホ版】メニュー切り替えボタン（md未満の画面で見える） */}
    <button 
      onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
      className="md:hidden p-2 text-slate-600 bg-slate-100 rounded-lg active:scale-95 transition-all"
    >
      {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
    </button>

    {/* 【スマホ用】スライドメニュー本体 */}
    {isMobileMenuOpen && (
      <div className="absolute top-16 left-0 w-full bg-white/95 backdrop-blur-xl border-b border-slate-200 shadow-2xl flex flex-col p-4 gap-2 animate-in slide-in-from-top duration-300 md:hidden z-50">
        
        {/* 1. 名刺スキャン（特等席！） */}
        <button
  onClick={() => { router.push("/admin/marketing/scan"); setIsMobileMenuOpen(false); }}
  className="flex items-center gap-4 p-4 bg-gradient-to-r from-indigo-50 to-purple-50 text-indigo-700 rounded-2xl font-black border border-indigo-100 shadow-sm"
>
  <ScanLine size={24} /> <span className="text-base">名刺スキャン</span>
</button>
{/* 営業ツール（スマホでは目立つように一番上に！） */}
        <button
          onClick={() => { router.push("/admin/marketing/newsletter"); setIsMobileMenuOpen(false); }}
          className="flex items-center gap-4 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 text-blue-700 rounded-2xl font-black border border-blue-100 shadow-sm"
        >
          <Sparkles size={22} className="text-blue-600" /> <span className="text-base">営業ツール（リッチメール）</span>
        </button>

        {/* AIメルマガ自動配信（NEW・オプション機能） */}
        <button
          onClick={() => { router.push("/admin/settings/dx-newsletter"); setIsMobileMenuOpen(false); }}
          className="flex items-center gap-4 p-4 bg-gradient-to-r from-emerald-50 to-teal-50 text-emerald-700 rounded-2xl font-black border border-emerald-100 shadow-sm"
        >
          <Megaphone size={22} className="text-emerald-600" /> <span className="text-base">AIメルマガ自動配信</span>
        </button>

        <div className="grid grid-cols-1 gap-2 mt-1">
          {/* 2. 絆リスト */}
          <button onClick={() => { setIsMobileMenuOpen(false); router.push("/admin/marketing"); }} className="flex items-center gap-4 p-4 bg-slate-50 text-slate-700 rounded-2xl font-bold border border-slate-100">
            <Mail size={22} className="text-orange-500" /> <span className="text-base">絆リスト</span>
          </button>
          
          {/* 3. 分析・データ管理 */}
          <button onClick={() => { router.push("/admin/analytics"); setIsMobileMenuOpen(false); }} className="flex items-center gap-4 p-4 bg-slate-50 text-slate-700 rounded-2xl font-bold border border-slate-100">
            <BarChart2 size={22} className="text-blue-500" /> <span className="text-base">分析・データ管理</span>
          </button>
          
          {/* 4. 当日受付・QR */}
          <button onClick={() => { router.push("/admin/scan"); setIsMobileMenuOpen(false); }} className="flex items-center gap-4 p-4 bg-slate-50 text-slate-700 rounded-2xl font-bold border border-slate-100">
            <ScanBarcode size={22} className="text-emerald-500" /> <span className="text-base">当日受付・QR</span>
          </button>
          
          {/* 5. 契約・請求 */}
          <button onClick={() => { router.push("/dashboard"); setIsMobileMenuOpen(false); }} className="flex items-center gap-4 p-4 bg-slate-50 text-slate-700 rounded-2xl font-bold border border-slate-100">
            <CreditCard size={22} className="text-slate-500" /> <span className="text-base">契約・請求</span>
          </button>

          {/* 収支（売上・経費・差し引き） */}
          <button onClick={() => { router.push("/admin/finance"); setIsMobileMenuOpen(false); }} className="flex items-center gap-4 p-4 bg-slate-50 text-slate-700 rounded-2xl font-bold border border-slate-100">
            <BarChart3 size={22} className="text-emerald-600" /> <span className="text-base">収支（売上・経費）</span>
          </button>

          {/* 参加費の受け取り方（使い方） */}
          <button onClick={() => { router.push("/admin/guide/payments"); setIsMobileMenuOpen(false); }} className="flex items-center gap-4 p-4 bg-slate-50 text-slate-700 rounded-2xl font-bold border border-slate-100">
            <BookOpen size={22} className="text-orange-500" /> <span className="text-base">参加費の受け取り方</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-2">
          {/* 6. 設定 */}
          <button onClick={() => { setIsSettingsOpen(true); setIsMobileMenuOpen(false); }} className="flex items-center justify-center gap-2 p-4 bg-slate-100 text-slate-600 rounded-2xl text-sm font-bold">
            <Settings size={20} /> 設定
          </button>
          {/* 7. ログアウト */}
          <button onClick={handleLogout} className="flex items-center justify-center gap-2 p-4 bg-red-50 text-red-600 rounded-2xl text-sm font-bold">
            <LogOut size={20} /> ログアウト
          </button>
        </div>
      </div>
    )}
  </div>
</header>

      <main className="max-w-7xl mx-auto px-4 py-8">
{/* ▼▼▼ 修正：黒背景をやめ、清潔感のある薄いエメラルドグリーンに変更 ▼▼▼ */}
{user?.email === SUPER_ADMIN_EMAIL && (
  <div className="mb-8 p-5 bg-emerald-50/60 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row justify-between items-center gap-4 shadow-sm animate-in fade-in">
    <div>
      <h3 className="text-emerald-800 font-bold flex items-center gap-2 text-lg">
        <Shield size={22} className="text-emerald-600"/> スーパー管理者エリア
      </h3>
      <p className="text-emerald-600/80 text-sm mt-1">新規テナントの契約・発行などの管理業務はこちらから</p>
    </div>
    <div className="flex items-center gap-2 flex-wrap justify-end">
      <button
        onClick={async () => {
          if (!confirm('古い配信履歴にテナント情報を紐付けます（1回だけ実行すればOK）。実行しますか？')) return;
          try {
            const idToken = await auth.currentUser?.getIdToken();
            const res = await fetch('/api/admin/backfill-mailqueue', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${idToken}` },
            });
            const data = await res.json();
            if (!res.ok) { alert('エラー: ' + (data.error || '不明')); return; }
            alert(`完了：${data.fixed}件を修復しました（全${data.total}件 / 既存済${data.skippedHasTenant} / event無${data.skippedNoEvent} / 不明${data.skippedNoTenant}）`);
          } catch { alert('通信エラーが発生しました'); }
        }}
        className="bg-white text-amber-700 border border-amber-300 hover:bg-amber-50 px-4 py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm whitespace-nowrap"
        title="テナント分離前の配信履歴にテナント情報を紐付けます（1回だけ）"
      >
        配信履歴の修復
      </button>
      <Link
        href="/super-admin"
        className="bg-white text-emerald-700 border border-emerald-300 hover:bg-emerald-50 px-6 py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm hover:shadow-md whitespace-nowrap"
      >
        管理コンソールへ移動
      </Link>
    </div>
  </div>
)}
{/* ▲▲▲ 追加ここまで ▲▲▲ */}
        {/* ▼▼▼ 修正：ボタンを水色グラデーションに変更 ▼▼▼ */}
        <div className="flex justify-between items-center mb-8">
          <h2 className="text-2xl font-bold text-slate-800">Events</h2>
          <div className="relative">
            <button
  onClick={() => {
    setShowGuideTooltip(false);
    // ★ スタンダードじゃない（＝フリーの人）は1件制限だっぺ！
    if (!isStandard && events.length >= 1) {
      setIsUpgradeModalOpen(true);
      return;
    }
    openNewEvent();
  }}
  className={`px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-400 hover:to-blue-400 text-white font-bold flex gap-2 shadow-lg shadow-cyan-500/20 transition-all active:scale-95 items-center ${showGuideTooltip ? 'ring-4 ring-cyan-300 ring-offset-2 animate-pulse' : ''}`}
>
  <Plus size={20} strokeWidth={3}/> 新規イベント
</button>

            {/* 初回ガイドツールチップ */}
            {showGuideTooltip && (
              <div className="absolute top-full right-0 mt-3 z-50 animate-in fade-in slide-in-from-top-2 duration-500">
                {/* 吹き出しの三角 */}
                <div className="absolute -top-2 right-8 w-4 h-4 bg-slate-900 rotate-45 rounded-sm"></div>
                <div className="bg-slate-900 text-white rounded-2xl px-5 py-4 shadow-2xl w-72">
                  <p className="font-bold text-sm mb-1">まずはここから！</p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    「新規イベント」を押して、最初のイベントを作ってみましょう。タイトルと日時を入れるだけで、すぐに告知ページが完成します。
                  </p>
                  <button
                    onClick={() => setShowGuideTooltip(false)}
                    className="mt-3 text-[11px] text-cyan-400 hover:text-cyan-300 font-bold transition-colors"
                  >
                    OK、わかりました
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
        
        {/* グリッドをやめて、縦積みのリストにする (max-w-6xl で幅広に) */}
<div className="flex flex-col gap-6 w-full max-w-6xl mx-auto pb-20 animate-in fade-in slide-in-from-bottom-4 duration-500">
          {/* イベントが0件のときのおもてなし（すりガラスのカード・2026-12-04 塙さん「何もないところだから、最初のイベントを作るなどのおもてなしが欲しい」） */}
          {eventsReady && events.length === 0 && !isSuperAdminMode && (
            <WelcomeTour orgName={orgName} onCreate={openNewEvent} />
          )}
          {filteredEvents.map((ev) => {
            const isPublished = ev.status === 'published';
            const isClosed = ev.status === 'closed';
            // ★安全装置: テナント名が取れない場合のガード
            const tObj = tenantList.find(t => t.id === ev.tenantId);
            const tenantName = safeStr(tObj?.name) || safeStr(ev.tenantId) || "不明";
            // ★安全装置: branchTag がオブジェクトでも壊れないようにする
            const branchLabel = ev.branchTag && typeof ev.branchTag === 'string' ? ` (${ev.branchTag})` : "";
            const displayLabel = `${tenantName}${branchLabel}`;

            return (
            <div 
              key={ev.id} 
              onClick={()=>{setSelectedEvent(ev);setIsEventModalOpen(true);}} 
              className={`
                relative group flex flex-col h-full rounded-2xl overflow-hidden transition-all duration-300 cursor-pointer border
                ${isPublished 
                  /* 公開中：枠線を少し濃くし、影を強調 */
                  ? "bg-white border-orange-400/50 shadow-md hover:shadow-xl hover:border-orange-500 ring-1 ring-orange-100" 
                  : "bg-white border-slate-300 shadow-sm hover:shadow-md hover:border-slate-400"
                }
              `}
            >
              {/* ▼▼▼ 修正：黄色〜淡いオレンジの優しいグラデーションに変更 ▼▼▼ */}
<div className={`h-2 w-full absolute top-0 z-10 ${isPublished ? 'bg-gradient-to-r from-amber-200 via-orange-300 to-orange-400 shadow-sm' : isClosed ? 'bg-gradient-to-r from-blue-300 to-blue-400' : 'bg-slate-300'}`}/>
              
              <div className="p-6 flex-1 relative z-10">
                <div className="flex justify-between mb-4">
                  <div className="flex gap-2">
                    {/* ▼▼▼ 修正：公開中の時だけ btn-fire を適用 ▼▼▼ */}
<span className={`
  text-xs px-3 py-0.5 rounded-full flex items-center gap-1 font-bold tracking-wide
  ${isPublished
    ? "btn-fire text-white shadow-md"
    : isClosed
    ? "bg-blue-100 text-blue-600 border border-blue-300"
    : "bg-slate-100 text-slate-500 border border-slate-300"
  }
`}>
  {isPublished ? '公開中' : isClosed ? '受付終了' : '下書き'}
</span>
                    
                    {isSuperAdminMode && (
                       /* ▼▼▼ 修正：テナント名を「ネイビー背景・白文字」に変更 ▼▼▼ */
                       <span className="text-[10px] bg-slate-800 text-white px-3 py-0.5 rounded flex items-center gap-1 border border-slate-700 truncate max-w-[150px] shadow-sm">
                         <Tag size={10} className="text-slate-300"/> 
                         {displayLabel}
                       </span>
                    )}
                  </div>
                  {/* ▼▼▼ ここに変更！ゴミ箱の左に複製ボタンを追加 ▼▼▼ */}
                  <div className="flex items-center gap-1">
                    {/* 申し込みフォーム(/apply)URLコピー：Lステップ等への組み込み用 */}
                    <button
                      onClick={(e)=>{
                        e.stopPropagation();
                        navigator.clipboard.writeText(`${window.location.origin}/t/${ev.tenantId}/e/${ev.id}/apply`);
                        setCopiedApplyId(ev.id);
                        setTimeout(()=>setCopiedApplyId(null), 2000);
                      }}
                      className={`transition-colors bg-white rounded-full p-1.5 flex items-center gap-1 ${copiedApplyId===ev.id ? "text-emerald-600 bg-emerald-50" : "text-slate-400 hover:text-indigo-600 hover:bg-indigo-50"}`}
                      title="申し込みフォームだけのURLをコピー（Lステップ等への組み込み用）"
                    >
                        {copiedApplyId===ev.id ? <Check size={18}/> : <ClipboardList size={18}/>}
                        <span className="text-[10px] font-bold hidden sm:inline">{copiedApplyId===ev.id ? "コピー済" : "申込フォーム"}</span>
                    </button>

                    {/* 複製ボタン */}
                    <button
                      onClick={(e)=>handleDuplicate(e,ev)}
                      disabled={duplicatingId===ev.id}
                      className="text-slate-400 hover:text-orange-600 transition-colors bg-white rounded-full p-1.5 hover:bg-orange-50" 
                      title="イベントを複製"
                    >
                        {duplicatingId===ev.id ? (
                          <div className="animate-spin w-4 h-4 border-2 border-slate-300 border-t-orange-500 rounded-full"/>
                        ) : (
                          <Copy size={18}/>
                        )}
                    </button>

                    {/* 削除ボタン（既存） */}
                    <button 
                      onClick={(e)=>handleDelete(e,ev.id)} 
                      className="text-slate-400 hover:text-red-600 transition-colors bg-white rounded-full p-1.5 hover:bg-red-50" 
                      title="削除"
                    >
                        <Trash2 size={18}/>
                    </button>
                  </div>
                  {/* ▲▲▲ ここまで ▲▲▲ */}
                </div>
                
                {/* ★ここが重要！文字色を text-white から text-slate-900 (黒) に変更 */ }
                <h3 className="text-xl font-bold text-slate-900 mb-3 line-clamp-2 group-hover:text-orange-600 transition-colors leading-snug">
                  {ev.title}
                </h3>
                
                <div className="text-sm text-slate-600 flex flex-col gap-1.5 font-medium">
                  <span className="flex gap-2 items-center">
                    <Calendar size={16} className={isPublished ? "text-orange-600" : "text-slate-400"}/>
                    {isScheduleLater(ev) ? SCHEDULE_LATER_SHORT : ev.date}
                  </span>
                  <span className="flex gap-2 items-center">
                    <MapPin size={16} className={isPublished ? "text-orange-600" : "text-slate-400"}/>
                    {safeStr(ev.venueName)||"場所未定"}
                  </span>
                </div>
              </div>

              {/* ▼▼▼ 修正：背景をグレーからベージュ（bg-orange-50）に変更 ▼▼▼ */}
<div className="bg-orange-50 px-5 py-4 border-t border-orange-100 flex flex-wrap md:flex-nowrap justify-between items-center gap-4 relative z-10" onClick={e=>e.stopPropagation()}>
                
                {/* 左側：参加者ボタン（ここをグラデーションボタン化！） */}
                <div className="flex items-center gap-3 w-full md:w-auto">
                  <button 
                      onClick={(e)=>{e.stopPropagation();setCurrentEventForList(ev);setIsParticipantsOpen(true);}} 
                      /* ▼▼▼ 修正：黄色〜淡いオレンジのグラデーションに変更（ホバー時は少し濃く） ▼▼▼ */
                      className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-gradient-to-r from-amber-200 via-orange-300 to-orange-400 hover:from-amber-300 hover:via-orange-400 hover:to-orange-500 text-[#051e34] px-6 py-2.5 rounded-lg transition-all border-none text-sm font-bold shadow-md hover:shadow-lg active:scale-95"
                      title="参加者リスト"
                  >
                      <ListChecks size={18} className="text-[#051e34]"/> 
                      <span>参加者リスト</span>
                  </button>
                  
                  {/* 人数バッジ：導火線エフェクト（火花2本バージョン！） */}
                  <div className="relative group rounded-full p-[2px] overflow-hidden">
                    {/* ▼火花のアニメーション（2つの火花が追いかけっこ） */}
                    <div className="absolute inset-[-100%] animate-[spin_3s_linear_infinite] bg-[conic-gradient(from_90deg_at_50%_50%,transparent_0%,transparent_35%,#fbbf24_45%,#ef4444_50%,transparent_50%,transparent_85%,#fbbf24_95%,#ef4444_100%)]" />
                    
                    {/* ▼前面の白いプレート */}
                    <div className="relative flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-slate-700 font-bold text-xs shadow-sm">
                       <Users size={14} className="text-slate-500"/>
                       <span>{counts[ev.id] || 0}名</span>
                    </div>
                  </div>
                </div>

                {/* 右側：アクションボタン群（文字と枠を濃く） */}
                <div className="flex flex-wrap md:flex-nowrap items-center gap-2 w-full md:w-auto mt-2 md:mt-0">
                   
                   {/* 共通スタイル：border-slate-300, text-slate-600 に変更 */}
                   <button
                     onClick={(e) => {
  e.stopPropagation();
  setQrEvent(ev);
  setIsQrModalOpen(true);
}}
                     className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-white hover:bg-orange-50 hover:text-orange-700 hover:border-orange-300 px-4 py-2.5 rounded-lg text-slate-600 transition-all border border-slate-300 shadow-sm font-bold text-xs"
                   >
                       <QrCode size={18}/>
                       <span className="hidden lg:inline">QR表示</span>
                   </button>

                   <button
                     onClick={(e) => {
  e.stopPropagation();
  setCurrentEventForList(ev);
  setIsFeedbackOpen(true);
}}
                     className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-white hover:bg-orange-50 hover:text-orange-700 hover:border-orange-300 px-4 py-2.5 rounded-lg text-slate-600 transition-all border border-slate-300 shadow-sm font-bold text-xs"
                   >
                       <MessageSquare size={18}/>
                       <span className="hidden lg:inline">結果</span>
                   </button>

                   {/* イベントのまとめ（申込・出席・メール・事前／事後アンケートを1枚に。印刷・CSV） */}
                   <Link
                     href={`/admin/events/${ev.id}/report`}
                     onClick={(e) => e.stopPropagation()}
                     className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-white hover:bg-orange-50 hover:text-orange-700 hover:border-orange-300 px-4 py-2.5 rounded-lg text-slate-600 transition-all border border-slate-300 shadow-sm font-bold text-xs"
                     title="イベントのまとめ"
                   >
                       <FileText size={18}/>
                       <span className="hidden lg:inline">まとめ</span>
                   </Link>

                   <button 
                     onClick={(e)=>handleDownloadCSV(e,ev.id,ev.title)} 
                     disabled={downloadingId===ev.id} 
                     className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-white hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 px-4 py-2.5 rounded-lg text-slate-600 transition-all border border-slate-300 shadow-sm font-bold text-xs" 
                   >
                       {downloadingId===ev.id?<div className="animate-spin w-4 h-4 border-2 border-blue-500 rounded-full border-t-transparent"/>:<FileDown size={18}/>}
                       <span className="hidden lg:inline">CSV</span>
                   </button>

                   <a
                     href={`/t/${ev.tenantId}/e/${ev.id}/flyer`}
                     target="_blank"
                     rel="noopener noreferrer"
                     onClick={(e) => e.stopPropagation()}
                     className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-white hover:bg-purple-50 hover:text-purple-700 hover:border-purple-300 px-4 py-2.5 rounded-lg text-slate-600 transition-all border border-slate-300 shadow-sm font-bold text-xs"
                   >
                       <Printer size={18}/>
                       <span className="hidden lg:inline">チラシ</span>
                   </a>

                   <button
                     onClick={(e) => {
  e.stopPropagation();

  navigator.clipboard.writeText(`${window.location.origin}/t/${ev.tenantId}/e/${ev.id}`);
  setCopiedId(ev.id);
  setTimeout(() => setCopiedId(null), 2000);
}}
                     data-guide={ev.id === cardGuideId ? "copy-url" : undefined}
                     title="告知ページの URL をコピー"
                     className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-white hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300 px-4 py-2.5 rounded-lg text-slate-600 transition-all border border-slate-300 shadow-sm font-bold text-xs" 
                   >
                       {copiedId===ev.id?<Check size={18} className="text-emerald-500"/>:<Share2 size={18}/>}
                       <span className="hidden lg:inline">URL</span>
                   </button>

                   {/* 入口ごとのURL（どこから来たか・components/admin/SourceLinksModal.tsx） */}
                   <button
                     onClick={(e) => { e.stopPropagation(); setSourceEv(ev); }}
                     className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-white hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300 px-4 py-2.5 rounded-lg text-slate-600 transition-all border border-slate-300 shadow-sm font-bold text-xs"
                     title="LINE・Instagram などに貼る、入口ごとのURL"
                   >
                       <Share2 size={18}/>
                       <span className="hidden lg:inline">入口</span>
                   </button>
                   
                   <button 
  onClick={(e) => {
    e.stopPropagation();
    // 受付終了のイベントも、ページは見られる（2026-11-06〜）
    if (!isPublished && !isClosed) {
      alert("このイベントは現在「下書き」状態です。公開設定に変更するまで、参加者はこのURLにアクセスしても閲覧できません。");
      return;
    }
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || window.location.origin;
    window.open(`${baseUrl}/t/${safeStr(ev.tenantId)||"default"}/e/${ev.id}`, '_blank');
  }}
  className={`flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg transition-all border shadow-sm font-bold text-xs ${
    isPublished || isClosed
    ? "bg-white hover:bg-slate-100 text-slate-600 border-slate-300"
    : "bg-slate-50 text-slate-400 border-dashed border-slate-300 cursor-not-allowed"
  }`}
>
  {isPublished || isClosed ? <ExternalLink size={18}/> : <Lock size={18}/>}
  <span className="hidden lg:inline">{isPublished || isClosed ? '公開P' : '非公開中'}</span>
</button>
                </div>
              </div>
              {/* ▲▲▲ 差し替えここまで ▲▲▲ */}
            </div>
            );
          })}
        </div>
      </main>

      {/* モーダル類 */}
      {isEventModalOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50">
          <div className="bg-[#0f111a] border border-slate-700 rounded-2xl w-full max-w-5xl max-h-[90vh] overflow-y-auto flex flex-col">
             <div className="p-4 border-b border-slate-800 flex justify-between bg-[#0f111a] sticky top-0 z-10"><h2 className="text-xl font-bold text-white">イベント編集</h2><div className="flex items-center gap-2"><button type="button" onClick={()=>setFormGuide(true)} className="rounded-[4px] border border-slate-600 px-2.5 py-1 text-xs font-bold text-slate-300 hover:bg-slate-800">ガイド</button><button onClick={closeEventModal} aria-label="閉じる"><X/></button></div></div>
             <div className="p-6"><EventForm event={selectedEvent} onSuccess={closeEventModal} isFreePlan={isFreePlan}/></div>
          </div>
        </div>
      )}
      {isEventModalOpen && formGuide && <CoachMarks steps={EVENT_FORM_STEPS} onClose={() => { setFormGuide(false); setGuideOn(guideEnabled()); }} />}
      {!isEventModalOpen && cardGuideId && <CoachMarks steps={AFTER_CREATE_STEPS} onClose={() => { setCardGuideId(null); setGuideOn(guideEnabled()); }} />}

      {/* セミナーメール配信履歴 */}
      {mailQueueList.length > 0 && !isParticipantsOpen && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-slate-900 font-bold flex items-center gap-2 text-sm">
              <Clock size={16} className="text-emerald-500"/> メール配信履歴
            </h2>
            {mailQueueList.some(i => i.status === 'pending') && (
              <button
                onClick={async () => {
                  if (!confirm('予約中のメールを今すぐ配信チェックしますか？')) return;
                  try {
                    const res = await fetch('/api/cron', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await auth.currentUser?.getIdToken()}` }, body: '{}' }); // ログインした管理者として呼ぶ（合言葉 'manual-trigger' は 2026-10-17 に廃止）
                    const data = await res.json();
                    alert(res.ok ? `配信チェック完了！ ${data.processed || 0}件処理しました。` : 'エラー: ' + (data.error || '不明'));
                  } catch { alert('通信エラー'); }
                }}
                className="text-xs bg-amber-50 hover:bg-amber-100 text-amber-600 px-3 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1 border border-amber-200"
              >
                <RefreshCw size={12}/> 今すぐ配信チェック
              </button>
            )}
          </div>
          <div className="space-y-2">
            {mailQueueList.slice(0, 10).map((item) => (
              <div key={item.id} className="bg-slate-50 border border-slate-100 rounded-lg p-3 flex flex-col md:flex-row md:items-center justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      item.status === 'pending' ? 'bg-amber-100 text-amber-600' :
                      item.status === 'sent' ? 'bg-blue-100 text-blue-600' :
                      'bg-slate-200 text-slate-500'
                    }`}>
                      {item.status === 'pending' ? '予約中' : item.status === 'sent' ? '送信済み' : item.status}
                    </span>
                    <span className="text-xs text-slate-400">
                      {item.scheduledAt?.toDate ? item.scheduledAt.toDate().toLocaleString('ja-JP') : item.sentAt?.toDate ? item.sentAt.toDate().toLocaleString('ja-JP') : ''}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-slate-800 truncate">{item.subject}</p>
                  <p className="text-[10px] text-slate-400">{item.eventTitle ? `${item.eventTitle} / ` : ''}{item.recipients?.length || 0}名宛</p>
                  <DeliveryLine delivery={item.delivery} />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => setPreviewMailQueue(item)} className="text-xs bg-white hover:bg-slate-100 text-slate-500 px-3 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1 border border-slate-200">
                    <Eye size={12}/> 詳細
                  </button>
                  {item.status === 'pending' && (
                    <button
                      onClick={async () => {
                        if (!confirm('この予約配信を取り消しますか？\n（取り消すと、このメールは送信されません）')) return;
                        try {
                          await deleteDoc(doc(db, "mail_queue", item.id));
                        } catch (e) {
                          alert('取消に失敗しました。時間をおいて再度お試しください。');
                        }
                      }}
                      className="text-xs bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1.5 rounded-lg font-bold transition-colors flex items-center gap-1 border border-red-200"
                    >
                      <X size={12}/> 取消
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {isParticipantsOpen && currentEventForList && (
        <div className={`fixed inset-0 bg-black/60 flex items-center justify-center z-50 ${participantsFull ? "p-0" : "p-4"}`}>
          <div className={`bg-[#0f111a] border-slate-700 w-full flex flex-col shadow-2xl overflow-hidden ${participantsFull ? "h-full border-0 rounded-none" : "border rounded-2xl max-w-4xl max-h-[90vh]"}`}>
            <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-[#0f111a] shrink-0">
              <div><h2 className="text-lg md:text-xl font-bold text-white flex items-center gap-2"><ListChecks className="text-orange-400"/> 参加者・受付</h2><p className="text-xs md:text-sm text-slate-400 line-clamp-1">{currentEventForList.title}</p></div>
              <div className="flex items-center gap-1 shrink-0">
                <button type="button" onClick={toggleParticipantsFull} className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-white border border-slate-700 hover:bg-slate-800 rounded px-2.5 py-1.5" title={participantsFull ? "元の大きさに戻す" : "画面いっぱいに広げる"}>{participantsFull ? <><Minimize2 size={14}/> 元に戻す</> : <><Maximize2 size={14}/> 全画面</>}</button>
                <button onClick={()=>{setIsParticipantsOpen(false); setShowEventHistory(false);}} className="text-slate-400 hover:text-white min-w-[40px] flex justify-end" aria-label="閉じる"><X/></button>
              </div>
            </div>
            
            <div className="bg-slate-900 px-4 py-3 border-b border-slate-800 flex flex-wrap gap-2 justify-between items-center shrink-0">
               <div className="flex gap-2 items-center flex-wrap">
                 <div className="inline-flex bg-slate-800 rounded-lg p-0.5 border border-slate-700" role="group" aria-label="並び替え">
                   <button
                     onClick={() => setParticipantSortMode('reception')}
                     className={`text-xs px-3 py-1.5 rounded-md font-bold transition-all ${
                       participantSortMode === 'reception'
                         ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow'
                         : 'text-slate-400 hover:text-white'
                     }`}
                     title="申込が早い順"
                   >
                     受付順
                   </button>
                   <button
                     onClick={() => setParticipantSortMode('kana')}
                     className={`text-xs px-3 py-1.5 rounded-md font-bold transition-all ${
                       participantSortMode === 'kana'
                         ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow'
                         : 'text-slate-400 hover:text-white'
                     }`}
                     title="氏名の50音順"
                   >
                     あいうえお順
                   </button>
                 </div>
                 <button onClick={()=>copyEmails("checked-in")} className="text-xs bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-300 px-3 py-2 rounded flex gap-2"><Copy size={14}/> 受付済メアド</button>
                 <button onClick={()=>copyEmails("all")} className="hidden md:flex text-xs bg-slate-800 border border-slate-700 hover:bg-slate-700 text-slate-300 px-3 py-2 rounded gap-2"><Copy size={14}/> 全員メアド</button>
               </div>
               <div className="flex gap-2 items-center">
                 <button onClick={() => setShowEventHistory(v => !v)} className={`text-xs px-3 py-2 rounded-lg font-bold flex gap-1.5 items-center border transition-colors ${showEventHistory ? 'bg-emerald-600 border-emerald-500 text-white' : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'}`} title="このイベントのメール配信履歴を表示">
                   <Clock size={15}/> 配信履歴{eventMailHistory.length > 0 ? ` (${eventMailHistory.length})` : ''}
                 </button>
                 <button onClick={() => openMailModal()} className="text-xs bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white px-3 py-2 rounded-lg font-bold flex gap-2 shadow-lg items-center">
                   <Mail size={16}/> {selectedParticipantIds.length > 0 ? `${selectedParticipantIds.length}名に送信` : 'メール送信'}
                 </button>
               </div>
            </div>

            {/* このイベントのメール配信履歴（「配信履歴」ボタンで開閉） */}
            {showEventHistory && (
              <div className="bg-slate-900 border-b border-slate-800 px-4 py-3 shrink-0 max-h-64 overflow-y-auto">
                <div className="text-xs text-slate-400 font-bold mb-2 flex items-center gap-2"><Clock size={14} className="text-emerald-400"/> このイベントの配信予約・送信履歴</div>
                {eventMailHistory.length === 0 ? (
                  <div className="text-xs text-slate-500 py-3 text-center">まだ配信・予約はありません（「今すぐ送信」した分も今後はここに残ります）</div>
                ) : (
                  <div className="space-y-2">
                    {eventMailHistory.slice(0, 20).map((item) => (
                      <div key={item.id} className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 flex items-center justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                              item.status === 'pending' ? 'bg-amber-900/40 text-amber-300' :
                              item.status === 'sent' ? 'bg-blue-900/40 text-blue-300' :
                              'bg-slate-800 text-slate-400'
                            }`}>
                              {item.status === 'pending' ? '予約中' : item.status === 'sent' ? '送信済み' : item.status}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {item.scheduledAt?.toDate ? item.scheduledAt.toDate().toLocaleString('ja-JP') : item.sentAt?.toDate ? item.sentAt.toDate().toLocaleString('ja-JP') : ''}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-slate-200 truncate">{item.subject}</p>
                          <p className="text-[10px] text-slate-500">{item.recipients?.length || 0}名宛</p>
                          <DeliveryLine delivery={item.delivery} tone="dark" />
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button onClick={() => setPreviewMailQueue(item)} className="text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 border border-slate-700"><Eye size={12}/> 詳細</button>
                          {item.status === 'pending' && (
                            <button
                              onClick={async () => {
                                if (!confirm('この予約配信を取り消しますか？\n（取り消すと、このメールは送信されません）')) return;
                                try { await deleteDoc(doc(db, "mail_queue", item.id)); }
                                catch { alert('取消に失敗しました。時間をおいて再度お試しください。'); }
                              }}
                              className="text-[11px] bg-red-900/30 hover:bg-red-900/50 text-red-300 px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 border border-red-500/40"
                            >
                              <X size={12}/> 取消
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            
            <div className="flex-1 overflow-y-auto">
               {!participants.length ? <div className="p-10 text-center text-slate-500">参加者なし</div> : (
                 <table className="w-full text-left border-collapse">
                   <thead className="bg-slate-900 text-xs text-slate-500 sticky top-0 z-10">
                     <tr>
                       <th className="p-2 w-10 text-center"><input type="checkbox" className="w-4 h-4 accent-indigo-500 cursor-pointer" checked={participants.length > 0 && selectedParticipantIds.length === participants.length} onChange={toggleSelectAll} /></th>
                       <th className="p-2 md:p-4 whitespace-nowrap">受付</th>
                       <th className="p-2 md:p-4">参加者情報</th>
                       <th className="p-2 md:p-4">お支払い</th>
                       <th className="p-2 md:p-4">チケット</th>
                       <th className="hidden md:table-cell p-4">会社</th>
                       <th className="hidden md:table-cell p-4">形式</th>
                       <th className="p-2 md:p-4 text-center">個別送信</th>
                     </tr>
                   </thead>
                   <tbody className="divide-y divide-slate-800">
  {sortedParticipants.map((p) => (
    <tr key={p.id} className={p.checkedIn ? 'bg-emerald-900/10' : ''}>
      {/* 1. チェックボックス */}
      <td className="p-2 text-center align-middle">
        <input
          type="checkbox"
          className="w-4 h-4 accent-indigo-500 cursor-pointer"
          checked={selectedParticipantIds.includes(p.id)}
          onChange={() => toggleSelectParticipant(p.id)}
        />
      </td>

      {/* 2. 受付ボタン */}
      <td className="p-2 md:p-4 align-middle">
        <button
          onClick={() => toggleCheckIn(p)}
          className={`w-full md:w-auto px-2 md:px-3 py-2 md:py-1.5 rounded text-xs font-bold flex justify-center items-center gap-1 transition-all active:scale-95 ${
            p.checkedIn
              ? 'bg-emerald-500 text-white shadow-emerald-500/20'
              : 'bg-slate-800 text-slate-400 border border-slate-700'
          }`}
        >
          {p.checkedIn ? <Check size={16} strokeWidth={3} /> : <UserCheck size={16} />}
          <span className="hidden md:inline">{p.checkedIn ? "受付済" : "受付する"}</span>
        </button>
      </td>

      {/* 3. 参加者情報 */}
      <td className="p-2 md:p-4">
        <div className="font-bold text-white text-sm md:text-base mb-0.5">{p.name}</div>
        <div className="md:hidden space-y-1">
          <div className="text-xs text-slate-400">🏢 {p.company}</div>
          <div className="flex items-center gap-2">
            <span
              className={`text-[10px] px-1.5 py-0.5 rounded border ${
                p.type === 'online' ? 'border-blue-500/30 text-blue-400' : 'border-orange-500/30 text-orange-400'
              }`}
            >
              {p.type === 'online' ? 'オンライン' : '会場参加'}
            </span>
          </div>
        </div>
        <div className="text-xs text-slate-500 hidden md:block">{p.email}</div>
      </td>

      {/* ★ 追加：お支払い金額（ここが今回のキモだっぺ！） */}
      <td className="p-2 md:p-4 align-middle">
        <div className="flex flex-col gap-1">
          {/* 金額の表示 */}
          <span className="text-white font-black text-sm md:text-base">
            ¥{totalYen(p).toLocaleString()}
          </span>
          {totalYen(p) !== ticketYen(p) && <span className="text-[10px] text-slate-400">参加費 ¥{ticketYen(p).toLocaleString()}＋{rsvAddOns(p).map(a => a.name).join("・")}</span>}
          
          {/* 支払いステータスの出し分け（カードで払われた申込は、Stripe の知らせで status が confirmed・paymentStatus が paid になる） */}
          {((p as any).status === 'paid' || ((p as any).paymentStatus === 'paid' && (p as any).stripeSessionId)) ? (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px] font-bold border border-emerald-500/30 w-fit">
              <Check size={10} strokeWidth={3} /> 決済済み
            </span>
          ) : (p as any).status === 'payment_pending' ? (
            // 申込のときにカードで払っていただくイベントで、まだ払われていない（コンビニの支払番号を出したまま・決済の画面を閉じた）
            <span title={(p as any).paymentMethod === 'konbini' && (p as any).konbiniExpiresAt?.toDate ? `期限 ${(p as any).konbiniExpiresAt.toDate().toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : undefined}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold border border-amber-500/30 w-fit">
              {(p as any).paymentMethod === 'konbini' ? 'コンビニ払い待ち' : 'お支払い待ち'}
            </span>
          ) : isPayLinkEvent(currentEventForList) && totalYen(p) > 0 ? (
            // 主催者の決済のリンク・振込で払っていただくイベント：届いたかは主催者が確かめて印を付ける
            (p as any).paymentStatus === 'paid' ? (
              <button onClick={() => handleTogglePaid(p, false)} title="押すと「未確認」に戻します"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 text-[10px] font-bold border border-emerald-500/30 w-fit">
                <Check size={10} strokeWidth={3} /> 支払い済み
              </button>
            ) : (
              <button onClick={() => handleTogglePaid(p, true)} title="お支払いを確かめたら押してください"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold border border-amber-500/30 w-fit hover:bg-amber-500/30">
                未確認（押して支払い済みに）
              </button>
            )
          ) : totalYen(p) === 0 ? (
            <span className="text-[10px] text-slate-500">無料</span>
          ) : (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-orange-500/20 text-orange-400 text-[10px] font-bold border border-orange-500/30 w-fit">
              当日現金
            </span>
          )}
          {/* 領収証（PDF の保存・メールで送る） */}
          {totalYen(p) > 0 && (
            <button onClick={() => setReceiptTarget(p)} className="text-[10px] font-bold text-indigo-300 hover:text-white underline underline-offset-2 w-fit text-left">
              {(p as any).receiptNo ? `領収証 ${(p as any).receiptNo}${(p as any).receiptSentAt ? "・送信済み" : ""}` : "領収証を出す"}
            </button>
          )}
        </div>
      </td>

      {/* チケット種別 */}
      <td className="p-2 md:p-4 align-middle">
        {(p as any).selectedTicket && (
          <span className="inline-flex px-2 py-1 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-bold border border-indigo-500/30">
            {(p as any).selectedTicket}
          </span>
        )}
        {/* 追加で選んだもの（懇親会など）・飛び込み（2026-12-02） */}
        {rsvAddOns(p).length > 0 && <div className="mt-1 text-[10px] text-amber-300">{rsvAddOns(p).map(a => a.name + (a.pay === 'later' ? '（あとで払う）' : a.when === 'onsite' && a.pay === 'cash' ? '（当日・現金）' : '')).join('・')}</div>}
        {(p as any).walkIn && <div className="mt-1 text-[10px] text-slate-400">飛び込み</div>}
      </td>

      {/* 4. 会社名（PCのみ） */}
      <td className="p-4 text-sm text-slate-300 hidden md:table-cell">{p.company}</td>

      {/* 5. 形式（PCのみ） */}
      <td className="p-4 hidden md:table-cell">
        <span
          className={`text-xs px-2 py-1 rounded border ${
            p.type === 'online' ? 'border-blue-500/30 text-blue-400' : 'border-orange-500/30 text-orange-400'
          }`}
        >
          {p.type === 'online' ? 'Online' : 'Venue'}
        </span>
      </td>

      {/* 6. 個別メールボタン（ここを見つけて、下のコードに貼り替えるぞい！） */}
      <td className="p-2 md:p-4 text-center align-middle">
        <div className="flex items-center justify-center gap-2">
          {/* ❌ キャンセルボタン（新登場！） */}
          <button
            onClick={() => handleCancelParticipant(p)}
            className="p-2 bg-slate-800 hover:bg-red-600 text-slate-400 hover:text-white rounded transition-all active:scale-90"
            title="申し込みをキャンセルして通知を送る"
          >
            <UserX size={16} />
          </button>

          {/* ✉️ 個別メールボタン（もともとあったやつだばい） */}
          <button
            onClick={() => openMailModal(p)}
            className="p-2 bg-slate-800 hover:bg-indigo-600 text-slate-400 hover:text-white rounded transition-all active:scale-90"
            title="個別にメール"
          >
            <Mail size={16} />
          </button>
        </div>
      </td>
    </tr>
  ))}
</tbody>
                 </table>
               )}
            </div>
                        {/* ▼▼▼ フッター：合計金額の計算と表示 ▼▼▼ */}
<div className="p-4 bg-slate-900 border-t border-slate-800 flex flex-col gap-3 shrink-0">
  <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
    {/* 左側：人数統計 */}
    <div className="flex gap-4 text-xs text-slate-400">
      <span>申込数: <span className="text-white font-bold">{participants.length}</span> 名</span>
      <span>受付済: <span className="text-emerald-400 font-bold">{participants.filter(p=>p.checkedIn).length}</span> 名</span>
      {cancelledParticipants.length > 0 && (
        <span>キャンセル: <span className="text-red-400 font-bold">{cancelledParticipants.length}</span> 名</span>
      )}
      {/* 参加費の受け取り方の「払われたかの確かめ方」（リストを開いたまま見られるよう、別のタブで開く） */}
      <a href="/admin/guide/payments#check" target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:text-indigo-300 underline underline-offset-2">支払いの確かめ方</a>
      {/* このイベントの収支（経費を入れて差し引きを見る。リストを開いたまま見られるよう、別のタブで開く） */}
      {currentEventForList && <a href={`/admin/finance?event=${currentEventForList.id}`} target="_blank" rel="noopener noreferrer" className="text-indigo-400 hover:text-indigo-300 underline underline-offset-2">このイベントの収支</a>}
    </div>

    {/* 右側：金額合計 */}
    <div className="flex flex-wrap justify-end gap-3 md:gap-6">
      {/* 1. 全体の売上予定額 */}
      <div className="flex flex-col items-end">
        <span className="text-[10px] text-slate-500 uppercase font-bold">売上予定（合計）</span>
        <span className="text-white font-black text-lg">
          ¥{participants.reduce((sum, p) => sum + reservationMoney(currentEventForList, p).expected, 0).toLocaleString()}
        </span>
      </div>

      {/* 2. 受付済の徴収額 */}
      <div className="flex flex-col items-end border-l border-slate-700 pl-4 md:pl-6">
        <span className="text-[10px] text-emerald-400 uppercase font-bold">{isPayLinkEvent(currentEventForList) ? "支払い済み" : "受け取り済み"}</span>
        <span className="text-emerald-400 font-black text-lg">
          ¥{participants
            .reduce((sum, p) => sum + reservationMoney(currentEventForList, p).collected, 0)
            .toLocaleString()}
        </span>
      </div>

      {/* 3. 当日現金で回収するべき残額 */}
      <div className="flex flex-col items-end border-l border-slate-700 pl-4 md:pl-6">
        <span className="text-[10px] text-orange-400 uppercase font-bold">{isPayLinkEvent(currentEventForList) ? "支払い未確認" : "当日現金（未回収分）"}</span>
        <span className="text-orange-500 font-black text-lg">
          ¥{participants
            .reduce((sum, p) => { const m = reservationMoney(currentEventForList, p); return sum + Math.max(0, m.expected - m.collected); }, 0)
            .toLocaleString()}
        </span>
      </div>

      {/* 4. キャンセル料 */}
      {cancelledParticipants.length > 0 && (
        <div className="flex flex-col items-end border-l border-slate-700 pl-4 md:pl-6">
          <span className="text-[10px] text-red-400 uppercase font-bold">キャンセル料</span>
          <span className="text-red-400 font-black text-lg">
            ¥{cancelledParticipants
              .reduce((sum, p) => sum + cancelFeeOf(p), 0)
              .toLocaleString()}
          </span>
        </div>
      )}
    </div>
  </div>

  {/* キャンセル者一覧 */}
  {cancelledParticipants.length > 0 && (
    <details className="text-xs">
      <summary className="text-red-400 cursor-pointer hover:text-red-300 font-bold">キャンセル者 ({cancelledParticipants.length}名)</summary>
      <div className="mt-2 space-y-1 max-h-64 overflow-y-auto">
        {cancelledParticipants.map(p => {
          const price = ticketYen(p) + applyAddOnTotal(p); // 参加費＋申込のときに選んだ懇親会など
          const refund = Number(p.refundAmount) || 0;
          const cancelFee = cancelFeeOf(p);
          return (
            <div key={p.id} className="flex justify-between items-center flex-wrap gap-2 text-slate-400 bg-slate-950 px-3 py-1.5 rounded">
              <span>{p.name} <span className="text-slate-600">({p.email})</span>{(p as any).cancelKind === 'sameday' && <span className="text-red-300 ml-2">当日キャンセル</span>}</span>
              {(p as any).stripeSessionId && (p as any).paymentStatus === 'paid' && currentEventForList && (
                <RefundButtons eventId={currentEventForList.id} resId={p.id} paid={Number((p as any).paidAmount) || price} />
              )}
              <span className="flex gap-4">
                {price > 0 && <span>{applyAddOnTotal(p) > 0 ? "お支払い" : "参加費"}: ¥{price.toLocaleString()}</span>}
                {refund > 0 && <span className="text-yellow-500">返金: ¥{refund.toLocaleString()}</span>}
                {cancelFee > 0 && <span className="text-red-400 font-bold">キャンセル料: ¥{cancelFee.toLocaleString()}</span>}
                {price === 0 && refund === 0 && <span className="text-slate-600">無料</span>}
              </span>
            </div>
          );
        })}
      </div>
    </details>
  )}
</div>
{/* ▲▲▲ フッター修正ここまで ▲▲▲ */}
          </div>
        </div>
      )}

      {/* ★追加: アンケートQRモーダル */}
      {isQrModalOpen && qrEvent && (() => {
        const answerUrl = surveyUrl(window.location.origin, qrEvent.tenantId, qrEvent.id);
        // 保存する（QRだけ／スライドの形）。失敗したら知らせる
        const saveQr = async (kind: "qr" | "slide") => {
          if (qrSaving) return;
          setQrSaving(kind);
          try {
            if (kind === "qr") await downloadSurveyQr(answerUrl, qrEvent.title);
            else await downloadSurveySlide(answerUrl, qrEvent.title);
          } catch (err) {
            console.error(err);
            alert("画像を保存できませんでした。通信状況を確認して、もう一度押してください。");
          } finally {
            setQrSaving("");
          }
        };
        return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 z-[100] overflow-y-auto" onClick={() => setIsQrModalOpen(false)}>
          <div className="bg-white text-slate-900 rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl animate-in zoom-in-95 relative" onClick={e => e.stopPropagation()}>
             <button onClick={() => setIsQrModalOpen(false)} className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 p-2"><X size={24}/></button>

             <h3 className="text-xl font-bold mb-1">アンケートのお願い</h3>
             <p className="text-slate-500 text-xs mb-6">{qrEvent.title}</p>

             <div className="bg-white p-2 rounded-xl border-2 border-slate-100 inline-block mb-6 shadow-inner">
               {/* QRコード生成APIを使って画像を表示 */}
               <img
                 src={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(answerUrl)}`}
                 alt="Survey QR"
                 className="w-64 h-64 object-contain"
               />
             </div>

             <div className="bg-slate-50 p-4 rounded-xl text-left">
                <p className="text-[10px] text-slate-400 font-bold uppercase mb-1">Answer URL</p>
                <p className="text-xs text-slate-600 break-all font-mono select-all">
                  {answerUrl}
                </p>
             </div>

             <div className="mt-6">
                <p className="text-sm font-bold text-slate-700">こちらのQRコードを読み取って<br/>回答にご協力ください</p>
             </div>
          </div>

          {/* 画像で保存（スクリーンに映すカードの外に置く） */}
          <div className="mt-4 max-w-sm w-full" onClick={e => e.stopPropagation()}>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => saveQr("qr")}
                disabled={!!qrSaving}
                className="flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 disabled:opacity-60 border border-white/30 text-white px-3 py-2.5 rounded-xl text-xs font-bold transition-colors"
              >
                {qrSaving === "qr" ? <RefreshCw size={16} className="animate-spin"/> : <Download size={16}/>}
                QRコードを保存
              </button>
              <button
                onClick={() => saveQr("slide")}
                disabled={!!qrSaving}
                className="flex items-center justify-center gap-2 bg-white/10 hover:bg-white/20 disabled:opacity-60 border border-white/30 text-white px-3 py-2.5 rounded-xl text-xs font-bold transition-colors"
              >
                {qrSaving === "slide" ? <RefreshCw size={16} className="animate-spin"/> : <Presentation size={16}/>}
                スライド用を保存
              </button>
            </div>
            <p className="text-[11px] text-slate-300 mt-2 leading-relaxed text-center">PNGの画像で保存します。スライドや配布資料に貼れます。<br/>スライド用は、案内の文とQRコードを横長に並べた1枚です。</p>
          </div>
        </div>
        );
      })()}
      
{/* ★修正: アンケート結果分析モーダル（日本語・回答率付き） */}
      {isFeedbackOpen && currentEventForList && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setIsFeedbackOpen(false)} />
          
          <div className="relative w-full max-w-5xl h-[85vh] bg-[#0f111a] border border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
            
            {/* ヘッダー */}
            <div className="px-6 py-4 border-b border-slate-800 bg-[#131625] shrink-0">
              <div className="flex justify-between items-center">
                <div>
                  <h2 className="text-xl font-bold text-white flex items-center gap-2">
                    <BarChart3 className="text-indigo-400" size={24}/>
                    アンケート集計・分析
                  </h2>
                  <p className="text-xs text-slate-400 mt-1">{currentEventForList.title}</p>
                </div>
                <div className="flex items-center gap-2">
                  {!isFreePlan && (
                  <button
                     onClick={feedbackTab === "pre" ? downloadPreFeedbackCSV : downloadFeedbackCSV}
                     className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg text-xs font-bold transition-colors"
                   >
                     <FileText size={16}/> <span className="hidden sm:inline">CSV出力</span>
                   </button>
                  )}
                  <Link
                    href={`/admin/events/${currentEventForList.id}/report`}
                    className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg text-xs font-bold transition-colors"
                  >
                    <Printer size={16}/> <span className="hidden sm:inline">まとめ・印刷</span>
                  </Link>
                  <button onClick={() => setIsFeedbackOpen(false)} className="p-2 hover:bg-slate-800 rounded-full text-slate-400 hover:text-white transition-colors">
                    <X size={24}/>
                  </button>
                </div>
              </div>
              {/* タブ */}
              <div className="flex gap-1 mt-3">
                <button onClick={() => setFeedbackTab("post")} className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${feedbackTab === "post" ? "bg-emerald-600 text-white" : "bg-slate-800 text-slate-400 hover:text-white"}`}>
                  終了後アンケート ({feedbacks.length})
                </button>
                <button onClick={() => setFeedbackTab("pre")} className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${feedbackTab === "pre" ? "bg-purple-600 text-white" : "bg-slate-800 text-slate-400 hover:text-white"}`}>
                  事前アンケート ({preFeedbacks.length})
                </button>
              </div>
            </div>

            {/* メインコンテンツ */}
            <div className="flex-1 overflow-y-auto p-6 custom-scrollbar bg-[#0f111a]">

              {/* === 事前アンケートタブ === */}
              {feedbackTab === "pre" && (
                <div>
                  {preFeedbacks.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-slate-500 gap-4 opacity-50 py-20">
                      <ClipboardList size={48} strokeWidth={1} />
                      <p>まだ回答がありません</p>
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {/* スコアボード */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-slate-900/50 border border-slate-800 p-5 rounded-xl flex items-center gap-4">
                          <div className="p-3 bg-purple-500/10 text-purple-400 rounded-lg"><Users size={24}/></div>
                          <div>
                            <div className="text-xs text-slate-400 font-bold uppercase">回答数</div>
                            <div className="text-2xl font-bold text-white">{preFeedbacks.length}<span className="text-sm text-slate-500 ml-1">件</span></div>
                          </div>
                        </div>
                        <div className="bg-slate-900/50 border border-slate-800 p-5 rounded-xl flex items-center gap-4">
                          <div className="p-3 bg-purple-500/10 text-purple-400 rounded-lg"><Clock size={24}/></div>
                          <div>
                            <div className="text-xs text-slate-400 font-bold uppercase">最終回答日時</div>
                            <div className="text-sm font-bold text-white mt-1">{preFeedbacks[0]?.createdAt?.toDate ? preFeedbacks[0].createdAt.toDate().toLocaleString() : "---"}</div>
                          </div>
                        </div>
                      </div>

                      {/* 質問別の回答一覧 */}
                      {(() => {
                        const fields = currentEventForList?.preSurveyFields || [];
                        const keys = fields.length > 0 ? fields.map((f: any) => f.label) : Array.from(new Set(preFeedbacks.flatMap(f => answerEntries(f.answers).map(([k]) => k))));
                        return keys.map((key: string, qi: number) => (
                          <div key={qi} className="bg-slate-900/50 border border-slate-800 rounded-xl p-5">
                            <h4 className="text-sm font-bold text-purple-400 mb-3">Q{qi + 1}. {key}</h4>
                            <div className="space-y-2">
                              {preFeedbacks.map((fb, fi) => {
                                const val = answerValue(fb.answers, key);
                                const display = Array.isArray(val) ? val.join(", ") : (val || "---");
                                return (
                                  <div key={fi} className="flex items-start gap-3 text-sm border-b border-slate-800/50 pb-2">
                                    <span className="text-slate-500 text-xs shrink-0 mt-0.5">{fi + 1}.</span>
                                    <span className="text-slate-300">{display}</span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ));
                      })()}
                    </div>
                  )}
                </div>
              )}

              {/* === 終了後アンケートタブ === */}
              {feedbackTab === "post" && (feedbacks.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-500 gap-4 opacity-50">
                  <MessageSquare size={48} strokeWidth={1} />
                  <p>まだ回答がありません</p>
                </div>
              ) : (
                <div className="space-y-10">
                  
                  {/* 1. スコアボード (日本語化 & 回答率追加) */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    
                    {/* 回答数 & 回答率 */}
                    <div className="bg-slate-900/50 border border-slate-800 p-5 rounded-xl flex items-center gap-4">
                      <div className="p-3 bg-blue-500/10 text-blue-400 rounded-lg"><Users size={24}/></div>
                      <div>
                        <div className="text-xs text-slate-400 font-bold uppercase">回答数 / 参加者</div>
                        <div className="text-2xl font-bold text-white flex items-end gap-2">
                          {feedbacks.length}
                          <span className="text-sm text-slate-500 mb-1">件</span>
                          
                          {/* 回答率の計算: (回答数 / 参加者数) * 100 */}
                          <span className="text-sm text-emerald-400 bg-emerald-900/20 px-2 py-0.5 rounded border border-emerald-500/30 mb-1 ml-auto">
                            回答率 {counts[currentEventForList.id] ? Math.round((feedbacks.length / counts[currentEventForList.id]) * 100) : 0}%
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 平均満足度 */}
                    <div className="bg-slate-900/50 border border-slate-800 p-5 rounded-xl flex items-center gap-4">
                      <div className="p-3 bg-yellow-500/10 text-yellow-400 rounded-lg"><Star size={24} fill="currentColor"/></div>
                      <div>
                        <div className="text-xs text-slate-400 font-bold uppercase">平均満足度</div>
                        <div className="text-2xl font-bold text-white">
                          {(() => {
                            // 星評価は任意のため、回答済み(1以上)だけで平均を出す
                            const rated = feedbacks.filter(f => (f.rating || 0) > 0);
                            return rated.length > 0
                              ? (rated.reduce((acc, f) => acc + f.rating, 0) / rated.length).toFixed(1)
                              : "—";
                          })()}
                          <span className="text-sm text-slate-500 ml-1">/ 5.0</span>
                        </div>
                      </div>
                    </div>

                    {/* 最終回答日時 */}
                    <div className="bg-slate-900/50 border border-slate-800 p-5 rounded-xl flex items-center gap-4">
                      <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-lg"><Clock size={24}/></div>
                      <div>
                        <div className="text-xs text-slate-400 font-bold uppercase">最終回答日時</div>
                        <div className="text-sm font-bold text-white mt-1">
                          {feedbacks[0]?.createdAt?.toDate ? feedbacks[0].createdAt.toDate().toLocaleString() : "---"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 無料プランの場合、ここから先はロック */}
                  {isFreePlan ? (
                    <div className="relative">
                      <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#0f111a]/80 to-[#0f111a] z-10 flex flex-col items-center justify-center pt-20">
                        <div className="bg-slate-900 border border-indigo-500/30 rounded-2xl p-8 text-center max-w-md shadow-2xl">
                          <Lock size={32} className="text-indigo-400 mx-auto mb-4" />
                          <h3 className="text-lg font-black text-white mb-2">アンケート結果の詳細を見る</h3>
                          <p className="text-sm text-slate-400 mb-1">
                            <strong className="text-indigo-400">{feedbacks.length}件</strong> の回答が届いています
                          </p>
                          <p className="text-xs text-slate-500 mb-6">満足度の内訳・質問別レポート・CSV出力は有料プランでご利用いただけます。</p>
                          <button
                            onClick={() => { setIsFeedbackOpen(false); setIsUpgradeModalOpen(true); }}
                            className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl transition-all shadow-lg shadow-indigo-500/20"
                          >
                            プランをアップグレード
                          </button>
                        </div>
                      </div>
                      <div className="filter blur-md opacity-40 pointer-events-none select-none" aria-hidden="true">
                        <div className="bg-slate-900/30 border border-slate-800 p-6 rounded-xl mb-6">
                          <div className="h-32 bg-slate-800/50 rounded-lg"></div>
                        </div>
                        <div className="bg-slate-900/30 border border-slate-800 p-6 rounded-xl">
                          <div className="h-48 bg-slate-800/50 rounded-lg"></div>
                        </div>
                      </div>
                    </div>
                  ) : (
                  <>

                  {/* 2. 満足度分布グラフ */}
                  <div className="bg-slate-900/30 border border-slate-800 p-6 rounded-xl">
                    <h3 className="text-sm font-bold text-slate-300 mb-4 flex items-center gap-2"><Star size={16} className="text-yellow-400"/> 満足度の内訳</h3>
                    <div className="space-y-3">
                      {[5, 4, 3, 2, 1].map(star => {
                        const count = feedbacks.filter(f => f.rating === star).length;
                        const percent = (count / feedbacks.length) * 100;
                        return (
                          <div key={star} className="flex items-center gap-3 text-xs">
                            <span className="w-8 font-bold text-slate-400 flex justify-end gap-1">{star} <Star size={12} className="mt-0.5"/></span>
                            <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
                              <div className="h-full bg-yellow-500 rounded-full transition-all duration-500" style={{ width: `${percent}%` }}></div>
                            </div>
                            <span className="w-10 text-right text-slate-300">{count}件</span>
                            <span className="w-12 text-right text-slate-500">({percent.toFixed(0)}%)</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3. 質問ごとの自動集計 */}
                  <div className="space-y-6">
                    <h3 className="text-lg font-bold text-white flex items-center gap-2 border-b border-slate-800 pb-2">
                       <ListChecks size={20} className="text-emerald-400"/> 質問別レポート
                    </h3>
                    
                    {Array.from(new Set(feedbacks.flatMap(f => answerEntries(f.answers).map(([k]) => k)))).map((questionKey) => {

                      const aggregates: {[key: string]: number} = {};
                      let textAnswers: string[] = [];
                      let isTextType = false;

                      feedbacks.forEach(f => {
                         const val = answerValue(f.answers, questionKey);
                         if (!val) return;

                         if (Array.isArray(val)) {
                           val.forEach(v => { aggregates[v] = (aggregates[v] || 0) + 1; });
                         } else if (String(val).length > 20) { // 少し長めの回答はテキスト扱い
                           isTextType = true;
                           textAnswers.push(String(val));
                         } else {
                           aggregates[String(val)] = (aggregates[String(val)] || 0) + 1;
                         }
                      });

                      const sortedAggregates = Object.entries(aggregates).sort((a, b) => b[1] - a[1]);

                      return (
                        <div key={questionKey} className="bg-slate-900 border border-slate-800 p-5 rounded-xl">
                           <h4 className="font-bold text-indigo-300 text-sm mb-4 flex gap-2">
                             <span className="bg-indigo-500/10 px-2 py-0.5 rounded text-indigo-400">Q</span> {questionKey}
                           </h4>

                           {isTextType ? (
                             <div className="bg-slate-950 rounded-lg p-3 max-h-40 overflow-y-auto custom-scrollbar space-y-2 border border-slate-800/50">
                                {textAnswers.map((txt, idx) => (
                                  <div key={idx} className="text-xs text-slate-300 border-b border-slate-800/50 last:border-0 pb-2 last:pb-0">
                                    {txt}
                                  </div>
                                ))}
                                {textAnswers.length === 0 && <p className="text-xs text-slate-600">回答なし</p>}
                             </div>
                           ) : (
                             <div className="space-y-3">
                                {sortedAggregates.map(([label, count]) => {
                                  const percent = (count / feedbacks.length) * 100;
                                  return (
                                    <div key={label} className="group">
                                      <div className="flex justify-between text-xs mb-1">
                                        <span className="text-slate-200 font-bold">{label}</span>
                                        <span className="text-slate-400">{count}件 ({percent.toFixed(1)}%)</span>
                                      </div>
                                      <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                                        <div className="h-full bg-emerald-500 rounded-full transition-all duration-500 group-hover:bg-emerald-400" style={{ width: `${percent}%` }}></div>
                                      </div>
                                    </div>
                                  );
                                })}
                                {sortedAggregates.length === 0 && <p className="text-xs text-slate-600">回答なし</p>}
                             </div>
                           )}
                        </div>
                      );
                    })}
                  </div>

                  {/* 4. 個別の回答一覧 (新着順) */}
                  <div className="pt-8 border-t border-slate-800">
                    <h3 className="text-sm font-bold text-slate-400 mb-4">個別の回答一覧（新着順）</h3>
                    <div className="grid grid-cols-1 gap-4 opacity-90 hover:opacity-100 transition-opacity">
                      {feedbacks.map((fb, i) => (
                        <div key={i} className="bg-slate-900/30 border border-slate-800 p-4 rounded-lg flex flex-col md:flex-row gap-4 text-xs">
                           
                           {/* 日時と評価 */}
                           <div className="w-32 shrink-0 text-slate-500">
                             <div className="mb-1 font-mono">
                               {fb.createdAt?.toDate ? fb.createdAt.toDate().toLocaleString() : "---"}
                             </div>
                             {/* 星評価 */}
                             <div className="flex text-yellow-500">
                               {[1, 2, 3, 4, 5].map((s) => (
                                  <Star 
                                    key={s} 
                                    size={10} 
                                    fill={(fb.rating || 0) >= s ? "currentColor" : "none"} 
                                    className={(fb.rating || 0) >= s ? "" : "text-slate-800"} 
                                  />
                               ))}
                             </div>
                           </div>
                           
                           {/* 回答内容（ここに名前も表示されます） */}
                           <div className="flex-1 space-y-2">
                             {answerEntries(fb.answers).map(([k, v], idx) => (
                               <div key={idx} className="flex flex-col sm:flex-row gap-1 sm:gap-2 border-b border-slate-800/30 last:border-0 pb-1 last:pb-0">
                                 <span className="text-indigo-400/80 font-bold shrink-0 min-w-[100px]">{k}:</span>
                                 <span className="text-slate-200 break-all">{Array.isArray(v) ? v.join(", ") : String(v)}</span>
                               </div>
                             ))}
                           </div>

                        </div>
                      ))}
                    </div>
                  </div>

                  </>
                  )}

                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* メール送信モーダル */}
      {isMailModalOpen && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[60]">
           <div className="bg-[#0f111a] border border-slate-700 rounded-2xl w-full max-w-3xl p-6 flex flex-col max-h-[90vh]">
             {/* ...省略なし... */}
             <div className="flex justify-between mb-4 border-b border-slate-800 pb-3">
               <h2 className="text-xl font-bold text-white flex items-center gap-2"><Mail size={22}/> メール送信</h2>
               <button onClick={()=>setIsMailModalOpen(false)}><X/></button>
             </div>

             <div className="flex items-center gap-2 mb-6 overflow-x-auto pb-2 shrink-0">
               <span className="text-xs text-slate-500 py-1.5 shrink-0 whitespace-nowrap">テンプレート:</span>
               <button onClick={()=>applyTemplate('thankyou')} className="whitespace-nowrap px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors">御礼 (受付済)</button>
               <button onClick={()=>applyTemplate('remind')} className="whitespace-nowrap px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors">リマインド (全員)</button>
               <button onClick={()=>applyTemplate('ticket')} className="whitespace-nowrap px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-orange-400 border-orange-500/50 hover:bg-slate-800 hover:text-orange-300 transition-colors">🎟️ チケット (QR)</button>
               <button onClick={()=>applyTemplate('survey')} className="whitespace-nowrap px-3 py-1.5 rounded-lg border border-blue-500/50 text-xs text-blue-400 hover:bg-slate-800 hover:text-blue-300 transition-colors">📝 事後アンケート</button>
               <button onClick={()=>applyTemplate('custom')} className="whitespace-nowrap px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 hover:text-white transition-colors">空紙</button>
             </div>

             <div className="space-y-4 flex-1 overflow-y-auto pr-2">
               <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
                 <label className="block text-xs text-slate-400 mb-3 font-bold">送信先を選択</label>
{/* ▼ 置き換えここから ▼ */}
{mailTargetType === 'individual' && targetParticipant ? (
   <div className="bg-indigo-900/30 border border-indigo-500 p-3 rounded-lg flex items-center gap-3">
      <div className="bg-indigo-500 text-white rounded-full p-1"><UserCheck size={16}/></div>
      <div>
         <div className="text-sm font-bold text-white">{targetParticipant.name} 様</div>
         <div className="text-xs text-indigo-300">個別送信モード</div>
      </div>
   </div>
) : mailTargetType === 'selected' ? (
   <div className="bg-orange-900/30 border border-orange-500 p-3 rounded-lg flex items-center gap-3">
      <div className="bg-orange-500 text-white rounded-full p-1"><Check size={16}/></div>
      <div>
         <div className="text-sm font-bold text-white">選択した {selectedParticipantIds.length} 名</div>
         <div className="text-xs text-orange-300">複数選択モード</div>
      </div>
   </div>
) : (
   <div className="flex flex-col sm:flex-row gap-4">
     <label className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all flex-1 ${mailTargetType==='all' ? 'bg-indigo-900/30 border-indigo-500 ring-1 ring-indigo-500' : 'bg-slate-950 border-slate-700 hover:bg-slate-800'}`}>
       <input type="radio" name="target" checked={mailTargetType==='all'} onChange={()=>setMailTargetType('all')} className="accent-indigo-500 w-5 h-5"/>
       <div><div className="text-sm font-bold text-white">全員に送る</div><div className="text-xs text-slate-400">未受付の人も含む ({participants.length}名)</div></div>
     </label>
     <label className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all flex-1 ${mailTargetType==='checked-in' ? 'bg-emerald-900/30 border-emerald-500 ring-1 ring-emerald-500' : 'bg-slate-950 border-slate-700 hover:bg-slate-800'}`}>
       <input type="radio" name="target" checked={mailTargetType==='checked-in'} onChange={()=>setMailTargetType('checked-in')} className="accent-emerald-500 w-5 h-5"/>
       <div><div className="text-sm font-bold text-white">受付済のみに送る</div><div className="text-xs text-slate-400">来場した人のみ ({participants.filter(p=>p.checkedIn).length}名)</div></div>
     </label>
   </div>
)}
{/* ▲ 置き換えここまで ▲ */}
               </div>
               <div>
                 <label className="block text-xs text-slate-500 mb-2">件名</label>
                 <input type="text" value={mailSubject} onChange={e=>setMailSubject(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg p-3 text-white focus:border-indigo-500 outline-none" placeholder="件名を入力"/>
               </div>
               <div className="flex flex-col">
                 <label className="block text-xs text-slate-500 mb-2">本文</label>
                 <textarea value={mailBody} onChange={e=>setMailBody(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg p-4 text-white focus:border-indigo-500 outline-none resize-none min-h-[300px] leading-relaxed" placeholder="本文を入力"/>
               </div>

               {/* このイベントの配信予約・送信履歴（予約中は取消・すべて詳細で内容確認） */}
               {eventMailHistory.length > 0 && (
                 <div className="bg-slate-900 p-4 rounded-xl border border-slate-800">
                   <label className="text-xs text-slate-400 mb-3 font-bold flex items-center gap-2"><Clock size={14} className="text-emerald-400"/> このイベントの配信予約・送信履歴</label>
                   <div className="space-y-2">
                     {eventMailHistory.slice(0, 10).map((item) => (
                       <div key={item.id} className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 flex items-center justify-between gap-2">
                         <div className="flex-1 min-w-0">
                           <div className="flex items-center gap-2 mb-0.5">
                             <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                               item.status === 'pending' ? 'bg-amber-900/40 text-amber-300' :
                               item.status === 'sent' ? 'bg-blue-900/40 text-blue-300' :
                               'bg-slate-800 text-slate-400'
                             }`}>
                               {item.status === 'pending' ? '予約中' : item.status === 'sent' ? '送信済み' : item.status}
                             </span>
                             <span className="text-[10px] text-slate-500">
                               {item.scheduledAt?.toDate ? item.scheduledAt.toDate().toLocaleString('ja-JP') : item.sentAt?.toDate ? item.sentAt.toDate().toLocaleString('ja-JP') : ''}
                             </span>
                           </div>
                           <p className="text-xs font-bold text-slate-200 truncate">{item.subject}</p>
                           <p className="text-[10px] text-slate-500">{item.recipients?.length || 0}名宛</p>
                           <DeliveryLine delivery={item.delivery} tone="dark" />
                         </div>
                         <div className="flex items-center gap-1.5 shrink-0">
                           <button onClick={() => setPreviewMailQueue(item)} className="text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 border border-slate-700"><Eye size={12}/> 詳細</button>
                           {item.status === 'pending' && (
                             <button
                               onClick={async () => {
                                 if (!confirm('この予約配信を取り消しますか？\n（取り消すと、このメールは送信されません）')) return;
                                 try { await deleteDoc(doc(db, "mail_queue", item.id)); }
                                 catch { alert('取消に失敗しました。時間をおいて再度お試しください。'); }
                               }}
                               className="text-[11px] bg-red-900/30 hover:bg-red-900/50 text-red-300 px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 border border-red-500/40"
                             >
                               <X size={12}/> 取消
                             </button>
                           )}
                         </div>
                       </div>
                     ))}
                   </div>
                 </div>
               )}
             </div>

             {/* 配信タイミング選択 */}
             <div className="mt-4 bg-slate-900 p-4 rounded-xl border border-slate-800">
               <label className="block text-xs text-slate-400 mb-3 font-bold">配信タイミング</label>
               <div className="flex flex-col sm:flex-row gap-3">
                 <label className={`flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer transition-all flex-1 ${!mailScheduledTime ? 'bg-indigo-900/30 border-indigo-500' : 'bg-slate-950 border-slate-700'}`}>
                   <input type="radio" name="mailTiming" checked={!mailScheduledTime} onChange={() => setMailScheduledTime("")} className="accent-indigo-500 w-4 h-4"/>
                   <span className="text-sm text-white font-bold">今すぐ送信</span>
                 </label>
                 <label className={`flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer transition-all flex-1 ${mailScheduledTime ? 'bg-emerald-900/30 border-emerald-500' : 'bg-slate-950 border-slate-700'}`}>
                   <input type="radio" name="mailTiming" checked={!!mailScheduledTime} onChange={() => { const d = new Date(); d.setDate(d.getDate() + 1); setMailScheduledTime(`${d.toISOString().split('T')[0]}T09:00`); }} className="accent-emerald-500 w-4 h-4"/>
                   <span className="text-sm text-white font-bold">予約配信</span>
                 </label>
               </div>
               {mailScheduledTime && (
                 <div className="mt-3">
                   <div className="flex gap-2 items-center">
                     <input type="date" value={mailScheduledTime.split('T')[0] || ''} onChange={(e) => { const time = mailScheduledTime.split('T')[1] || '09:00'; setMailScheduledTime(`${e.target.value}T${time}`); }} className="bg-slate-950 border border-slate-700 text-white text-sm rounded-lg p-2.5 outline-none focus:border-emerald-500 [color-scheme:dark]" />
                     <select value={mailScheduledTime.split('T')[1] || '09:00'} onChange={(e) => { const date = mailScheduledTime.split('T')[0] || new Date().toISOString().split('T')[0]; setMailScheduledTime(`${date}T${e.target.value}`); }} className="bg-slate-950 border border-slate-700 text-white text-sm rounded-lg p-2.5 outline-none focus:border-emerald-500 [color-scheme:dark]">
                       {Array.from({length: 24}, (_, h) => [0,10,20,30,40,50].map(m => { const val = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`; return <option key={val} value={val}>{h}:{String(m).padStart(2,'0')}</option>; })).flat()}
                     </select>
                   </div>
                 </div>
               )}
             </div>

             <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4 mt-6 pt-4 border-t border-slate-800">
               <div className="text-xs text-slate-500 space-y-1 min-w-0">
                 <div>送信対象: <span className="text-white font-bold text-base">{targetCount}</span> 名</div>
                 {/* 返信先：イベントの問い合わせ先 → 送る人（サーバーの決め方と同じ） */}
                 <div>返信先: <span className="text-slate-300">{currentEventForList?.contactEmail || user?.email || ''}</span></div>
                 {/* 控え：参加者へ送るとき、同じメールを送る人にも1通（予約なら予約の時刻に）。申込しなくても届く */}
                 <label className="flex items-start gap-2 pt-1 cursor-pointer text-slate-300">
                   <input type="checkbox" checked={mailCopyToMe} onChange={e=>setMailCopyToMe(e.target.checked)} className="accent-indigo-500 w-4 h-4 shrink-0 mt-px"/>
                   <span className="min-w-0">控えを自分にも送る<span className="block text-slate-500 [overflow-wrap:anywhere]">{user?.email || ''}</span></span>
                 </label>
               </div>
               {/* スマホ：テスト送信を上の段に、キャンセルと送信を下の段に */}
               <div className="grid grid-cols-2 sm:flex gap-3 shrink-0">
                 <button onClick={()=>{setIsMailModalOpen(false); setMailScheduledTime("");}} className="px-5 py-2.5 rounded-xl bg-slate-800 text-slate-300 hover:bg-slate-700 font-bold text-sm">キャンセル</button>
                 <button onClick={sendTestMail} disabled={sendingTestMail || sendingMail} className="order-first sm:order-none col-span-2 px-4 py-2.5 rounded-xl bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-600 font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50">
                   {sendingTestMail?<div className="animate-spin h-4 w-4 border-2 border-slate-300 border-t-transparent rounded-full"/>:<Mail size={16}/>}自分にテスト送信
                 </button>
                 <button onClick={sendMail} disabled={sendingMail || targetCount===0} className={`px-8 py-2.5 rounded-xl text-white font-bold hover:shadow-lg transition-all flex items-center justify-center gap-2 text-sm disabled:opacity-50 ${mailScheduledTime ? 'bg-gradient-to-r from-emerald-600 to-teal-600' : 'bg-gradient-to-r from-blue-600 to-indigo-600'}`}>
                   {sendingMail?<div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full"/>:<Send size={16}/>}{mailScheduledTime ? '予約する' : '送信する'}
                 </button>
               </div>
             </div>
           </div>
        </div>
      )}

      {/* メール予約配信一覧モーダル */}
      {previewMailQueue && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-[60]">
          <div className="bg-[#0f111a] border border-slate-700 rounded-2xl w-full max-w-2xl p-6 max-h-[80vh] flex flex-col overflow-hidden">
            <div className="flex justify-between items-center mb-4 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-white">{previewMailQueue.status === 'sent' ? '送信済みメールの詳細' : '予約配信の内容'}</h3>
                <p className="text-xs text-slate-400 mt-1">{previewMailQueue.recipients?.length || 0}名宛</p>
              </div>
              <button onClick={() => setPreviewMailQueue(null)} className="p-2 hover:bg-slate-800 rounded-lg text-slate-400"><X size={20}/></button>
            </div>
            <div className="overflow-y-auto flex-1 space-y-4">
              <div>
                <p className="text-[10px] text-slate-500 uppercase font-bold mb-1">件名</p>
                <p className="text-white font-bold">{previewMailQueue.subject}</p>
              </div>
              <div>
                <p className="text-[10px] text-slate-500 uppercase font-bold mb-1">本文</p>
                <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 text-sm text-slate-300 whitespace-pre-wrap leading-relaxed">{previewMailQueue.body}</div>
              </div>
              {previewMailQueue.status === 'sent' ? (
                <DeliveryDetail
                  source="mail_queue"
                  sourceId={previewMailQueue.id}
                  delivery={previewMailQueue.delivery}
                  replyTo={previewMailQueue.replyTo}
                  recipients={previewMailQueue.recipients}
                  tone="dark"
                />
              ) : previewMailQueue.recipients && (
                <div>
                  {previewMailQueue.replyTo && <p className="text-xs text-slate-300 mb-2"><span className="text-slate-500">返信先：</span>{previewMailQueue.replyTo}</p>}
                  <p className="text-[10px] text-slate-500 uppercase font-bold mb-1">宛先（{previewMailQueue.recipients.length}名）</p>
                  <div className="bg-slate-900 border border-slate-800 rounded-lg p-3 max-h-40 overflow-y-auto space-y-1">
                    {previewMailQueue.recipients.map((r: any, idx: number) => (
                      <div key={idx} className="text-xs text-slate-400 flex gap-2">
                        <span className="text-slate-300 font-medium">{r.name}</span>
                        <span className="text-slate-600">{r.email}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 設定モーダル */}
      {/* 領収証のダイアログ（参加者リストの「領収証」から。表の申込が変わったら、最新の申込で出す） */}
      {receiptTarget && currentEventForList && (
        <ReceiptDialog
          event={currentEventForList}
          participant={participants.find(x => x.id === receiptTarget.id) || receiptTarget}
          onClose={() => setReceiptTarget(null)}
        />
      )}
      {/* 設定（2026-12-04 塙さん「小さいので大きく・古いので新しくわかりやすく」）：左にメニュー・右に中身。スマホは一覧から開く。
          見本：https://claude.ai/artifact/KEHu58JSLgU8D5AzCJZ269。入れる項目と保存（handleSaveTenantSettings）は前と同じ */}
      {isSettingsOpen && (() => {
        const legalMissing = [legalCompanyName, representative, legalPhone, legalEmail, legalAddress].filter(v => !String(v || "").trim()).length;
        const cp = (currentTenantData as any)?.cardPayment;
        const legacyCard = currentUserTenant === "caredesignworks" && !!(currentTenantData as any)?.stripeConnectId;
        const staffCount = adminUsers.filter(u => isSuperAdminMode || u.tenantId === currentUserTenant).length;
        const badge = (tone: "ok" | "warn" | "no", text: string) => (
          <span className={`text-[11px] font-bold rounded-[4px] px-1.5 py-px border whitespace-nowrap ${tone === "ok" ? "text-emerald-700 bg-emerald-50 border-emerald-200" : tone === "warn" ? "text-amber-700 bg-amber-50 border-amber-300" : "text-slate-500 bg-slate-50 border-slate-200"}`}>{text}</span>
        );
        const menu: { key: typeof settingsTab; icon: any; t: string; d: string; b: any }[] = [
          { key: "org", icon: Building2, t: "主催者の表示", d: "名前・SNS", b: editingOrgName.trim() ? badge("ok", "済み") : badge("warn", "まだ") },
          { key: "legal", icon: Shield, t: "会社の情報", d: "特定商取引法の表示", b: legalMissing ? badge("warn", `あと${legalMissing}つ`) : badge("ok", "済み") },
          { key: "pay", icon: CreditCard, t: "参加費の受け取り", d: "カード・コンビニ払い", b: legacyCard || cp?.ready ? badge("ok", "使えます") : cp ? badge("warn", "途中") : badge("no", "まだ") },
          { key: "staff", icon: UserPlus, t: "スタッフ", d: "招待・一覧", b: badge("no", `${staffCount}人`) },
          ...(!isSuperAdminMode ? [{ key: "plan" as const, icon: ListChecks, t: "プラン", d: "今のプラン・拠点", b: badge("no", isStandard ? "スタンダード" : "フリー") }] : []),
          { key: "guide", icon: BookOpen, t: "ガイド", d: "入力画面の案内", b: guideOn ? badge("ok", "オン") : badge("no", "オフ") },
        ];
        const saveBar = (
          <div className="sticky bottom-0 mt-auto -mx-4 md:-mx-7 px-4 md:px-7 pt-6 pb-4 bg-gradient-to-b from-white/0 via-white to-white flex justify-end">
            <button onClick={handleSaveTenantSettings} className="inline-flex items-center gap-2 rounded-[4px] bg-indigo-600 hover:bg-indigo-700 px-6 py-2.5 text-sm font-bold text-white shadow-sm"><Check size={16}/> 保存する</button>
          </div>
        );
        return (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center p-0 md:p-6 z-50">
          <div className="bg-white w-full max-w-5xl h-full md:h-[min(720px,90vh)] md:rounded-md shadow-2xl grid grid-rows-[auto_minmax(0,1fr)] overflow-hidden">
            <div className="flex items-center justify-between px-5 md:px-6 py-4 border-b border-slate-200">
              <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2"><Settings size={22} className="text-indigo-600"/> 設定</h2>
              <button onClick={()=>{ setIsSettingsOpen(false); setSettingsDetail(false); }} aria-label="閉じる" className="p-1.5 hover:bg-slate-100 rounded-[4px] text-slate-500"><X size={20}/></button>
            </div>
            <div className="grid md:grid-cols-[260px_minmax(0,1fr)] min-h-0">
              <nav className={`${settingsDetail ? "hidden md:block" : "block"} md:border-r border-slate-200 md:bg-slate-50 p-0 md:p-2.5 overflow-y-auto`}>
                {menu.map(m => {
                  const Icon = m.icon; const on = settingsTab === m.key;
                  return (
                    <button key={m.key} type="button" onClick={() => { setSettingsTab(m.key); setSettingsDetail(true); }}
                      className={`w-full grid grid-cols-[22px_minmax(0,1fr)_auto] gap-2.5 items-center text-left px-5 md:px-3 py-3 border-b md:border-b-0 border-slate-100 md:rounded-[4px] ${on ? "md:bg-white md:shadow-[0_1px_2px_rgba(15,23,42,.08),0_0_0_1px_#e2e8f0]" : "md:hover:bg-slate-100"}`}>
                      <Icon size={19} className={on ? "md:text-indigo-600 text-slate-500" : "text-slate-500"} />
                      <span><span className="block text-sm font-bold text-slate-900">{m.t}</span><span className="block text-xs text-slate-500 mt-px">{m.d}</span></span>
                      {m.b}
                    </button>
                  );
                })}
              </nav>
              <div className={`${settingsDetail ? "flex" : "hidden md:flex"} flex-col overflow-y-auto px-4 md:px-7 pt-4 md:pt-6`}>
                <button type="button" onClick={() => setSettingsDetail(false)} className="md:hidden inline-flex items-center gap-1 text-sm text-indigo-600 mb-3 self-start"><ArrowRight size={14} className="rotate-180"/> 設定</button>

                {settingsTab === "org" && (<>
                  <h3 className="text-[22px] font-bold text-slate-900">主催者の表示</h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 leading-relaxed">告知ページ・申込のメール・お知らせの署名に出る名前です。</p>
                  <div className="space-y-5">
                    <div><label className="block text-[13px] font-bold text-slate-700 mb-1.5">主催者の名前</label><input type="text" value={editingOrgName} onChange={(e)=>setEditingOrgName(e.target.value)} className="w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2.5 text-[15px] text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none" placeholder="例：CARE DESIGN WORKS" /></div>
                    <div>
                      <label className="block text-[13px] font-bold text-slate-700 mb-1.5">SNS<span className="font-normal text-slate-500 text-xs ml-1">（任意・お知らせのメールの下にボタンで出ます）</span></label>
                      <div className="space-y-2">
                        <div className="grid grid-cols-[28px_minmax(0,1fr)] gap-2 items-center"><span className="grid h-7 w-7 place-items-center rounded-[4px] bg-pink-500 text-white"><Instagram size={15}/></span><input type="text" value={instagramUrl} onChange={(e)=>setInstagramUrl(e.target.value)} className="w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2.5 text-[15px] text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none" placeholder="Instagram の URL" /></div>
                        <div className="grid grid-cols-[28px_minmax(0,1fr)] gap-2 items-center"><span className="grid h-7 w-7 place-items-center rounded-[4px] bg-green-500 text-white"><MessageCircle size={15}/></span><input type="text" value={lineUrl} onChange={(e)=>setLineUrl(e.target.value)} className="w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2.5 text-[15px] text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none" placeholder="LINE公式アカウントの URL" /></div>
                        <div className="grid grid-cols-[28px_minmax(0,1fr)] gap-2 items-center"><span className="grid h-7 w-7 place-items-center rounded-[4px] bg-blue-600 text-white"><Facebook size={15}/></span><input type="text" value={facebookUrl} onChange={(e)=>setFacebookUrl(e.target.value)} className="w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2.5 text-[15px] text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none" placeholder="Facebook の URL" /></div>
                      </div>
                    </div>
                  </div>
                  {saveBar}
                </>)}

                {settingsTab === "legal" && (<>
                  <h3 className="text-[22px] font-bold text-slate-900">会社の情報</h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 leading-relaxed">有料のイベントでは、この内容が「特定商取引法に基づく表示」のページに載ります。カードで受け取るときは、先にここを入れてください。</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-4">
                    <div className="md:col-span-2"><label className="block text-[13px] font-bold text-slate-700 mb-1.5">正式な会社名・事業者名</label><input type="text" value={legalCompanyName} onChange={(e)=>setLegalCompanyName(e.target.value)} className={`w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2.5 text-[15px] text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none ${!legalCompanyName.trim() ? "!border-amber-400 !bg-amber-50" : ""}`} placeholder="例：株式会社〇〇" /></div>
                    <div><label className="block text-[13px] font-bold text-slate-700 mb-1.5">代表者名</label><input type="text" value={representative} onChange={(e)=>setRepresentative(e.target.value)} className={`w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2.5 text-[15px] text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none ${!representative.trim() ? "!border-amber-400 !bg-amber-50" : ""}`} placeholder="例：山田 太郎" /></div>
                    <div><label className="block text-[13px] font-bold text-slate-700 mb-1.5">電話番号</label><input type="text" value={legalPhone} onChange={(e)=>setLegalPhone(e.target.value)} className={`w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2.5 text-[15px] text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none ${!legalPhone.trim() ? "!border-amber-400 !bg-amber-50" : ""}`} placeholder="例：024-000-0000" /></div>
                    <div className="md:col-span-2"><label className="block text-[13px] font-bold text-slate-700 mb-1.5">メールアドレス<span className="font-normal text-slate-500 text-xs ml-1">（表示のページに出ます）</span></label><input type="email" value={legalEmail} onChange={(e)=>setLegalEmail(e.target.value)} className={`w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2.5 text-[15px] text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none ${!legalEmail.trim() ? "!border-amber-400 !bg-amber-50" : ""}`} placeholder="info@example.com" /></div>
                    <div className="md:col-span-2"><label className="block text-[13px] font-bold text-slate-700 mb-1.5">所在地</label><input type="text" value={legalAddress} onChange={(e)=>setLegalAddress(e.target.value)} className={`w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2.5 text-[15px] text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none ${!legalAddress.trim() ? "!border-amber-400 !bg-amber-50" : ""}`} placeholder="例：福島県郡山市〇〇町1-2-3" /></div>
                    <div><label className="block text-[13px] font-bold text-slate-700 mb-1.5">ホームページ<span className="font-normal text-slate-500 text-xs ml-1">（任意）</span></label><input type="text" value={legalHomepage} onChange={(e)=>setLegalHomepage(e.target.value)} className="w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2.5 text-[15px] text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none" placeholder="https://" /></div>
                    <div><label className="block text-[13px] font-bold text-slate-700 mb-1.5">インボイスの登録番号<span className="font-normal text-slate-500 text-xs ml-1">（任意・領収証に載ります）</span></label><input type="text" value={invoiceRegNo} onChange={(e)=>setInvoiceRegNo(e.target.value)} className="w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2.5 text-[15px] text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none font-mono" placeholder="T1234567890123" /></div>
                    <div className="md:col-span-2"><label className="block text-[13px] font-bold text-slate-700 mb-1.5">プライバシーポリシーの URL<span className="font-normal text-slate-500 text-xs ml-1">（任意・空なら絆太郎の標準を使います）</span></label><input type="text" value={privacyPolicyUrl} onChange={(e)=>setPrivacyPolicyUrl(e.target.value)} className="w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2.5 text-[15px] text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none" placeholder="https://" /></div>
                    <div className="md:col-span-2"><label className="block text-[13px] font-bold text-slate-700 mb-1.5">表示のページ</label>
                      <div className="flex gap-2"><input readOnly value={`${typeof window !== "undefined" ? window.location.origin : ""}/${currentUserTenant}/legal`} className="w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2.5 text-[15px] text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 outline-none flex-1 !bg-slate-50 !text-slate-600 font-mono !text-[13px]" /><button type="button" onClick={() => window.open(`/${currentUserTenant}/legal`, '_blank')} className="shrink-0 rounded-[4px] border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50">開く</button></div>
                    </div>
                  </div>
                  {saveBar}
                </>)}

                {settingsTab === "pay" && (<div className="pb-6">
                  <h3 className="text-[22px] font-bold text-slate-900">参加費の受け取り</h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 leading-relaxed">払い方はイベントごとに選べます。カード・コンビニで受け取るときだけ、口座の登録が要ります。</p>
                  {!legacyCard && !cp?.ready && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
                      {["下のボタンから Stripe（決済の会社）の画面へ進み、口座と本人確認を入れる", "登録がすむと「使えます」に変わる", "イベントの「参加費の払い方」で「申込のときに、カードで」を選ぶ"].map((t, k) => (
                        <div key={k} className="rounded-[4px] border border-slate-200 bg-slate-50 p-3"><b className="block text-[13px] text-indigo-600 mb-1">{k + 1}</b><span className="text-[13px] leading-relaxed text-slate-700">{t}</span></div>
                      ))}
                    </div>
                  )}
                  {!legacyCard && legalMissing > 0 && (
                    <div className="mb-4 rounded-[4px] border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-800">先に「会社の情報」を入れてください（あと{legalMissing}つ）。<button type="button" onClick={() => setSettingsTab("legal")} className="font-bold underline underline-offset-2">会社の情報へ</button></div>
                  )}
    {currentUserTenant === "caredesignworks" && (currentTenantData as any)?.stripeConnectId ? (
      <StripeConnectButton
        tenantId={currentUserTenant}
        isConnected={!!(currentTenantData as any)?.stripeConnectId}
        legalPageUrl={typeof window !== 'undefined' ? `${window.location.origin}/${currentUserTenant}/legal` : ''}
        legalInfo={{
          companyName: legalCompanyName,
          representative: representative,
          address: legalAddress,
          phone: legalPhone,
          email: legalEmail,
        }}
      />
    ) : (
      <CardPaymentSetup
        tenantId={currentUserTenant}
        cardPayment={(currentTenantData as any)?.cardPayment}
        legalInfo={{ companyName: legalCompanyName, representative: representative, address: legalAddress, phone: legalPhone, email: legalEmail }}
      />
    )}
                  <div className="mt-4 rounded-[4px] border border-slate-200 p-4">
                    <p className="text-[15px] font-bold text-slate-900">当日、会場で／申込のあと、事前に</p>
                    <p className="mt-1 text-sm text-slate-600 leading-relaxed">登録はいりません。イベントの「参加費の払い方」で選びます。事前に払っていただくときは、お使いの決済のリンクや振込先を入れます。</p>
                    <Link href="/admin/guide/payments" className="mt-2 inline-block text-sm font-bold text-indigo-600 underline underline-offset-2">参加費の受け取り方（くわしい使い方）</Link>
                  </div>
                </div>)}

                {settingsTab === "staff" && (<div className="pb-6">
                  <h3 className="text-[22px] font-bold text-slate-900">スタッフ</h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 leading-relaxed">一緒に管理画面を使う人を招待します。招待のメールが届きます。</p>
                  <div className="rounded-[4px] border border-slate-200 p-4 mb-5">
                    <p className="text-[15px] font-bold text-slate-900 mb-3">スタッフを招待する</p>
                 {isSuperAdminMode ? (
                    // スーパー管理者の場合：全テナントから選べる
                    <form onSubmit={handleAddAdmin} className="space-y-2">
                      <p className="text-xs text-orange-400 mb-1">※スーパー管理者権限で操作中</p>
                      <input 
                        value={newAdminEmail} 
                        onChange={e=>setNewAdminEmail(e.target.value)} 
                        className="w-full bg-slate-950 border border-slate-700 rounded-[4px] px-3 py-2 text-white" 
                        placeholder="追加するメールアドレス" 
                        required 
                      />
                      <select 
                         value={`${newAdminTenantId}::${newAdminBranch}`} 
                         onChange={handleAdminBranchChange} 
                         className="w-full bg-slate-950 border border-slate-700 rounded-[4px] px-3 py-2 text-white"
                       >
                        <option value="::">（所属を選択してください）</option>
                        {tenantList.map((tenant) => (
                          <optgroup key={tenant.id} label={tenant.name}>
                            {(Array.isArray(tenant.branches) ? tenant.branches : ["本部"]).flatMap((b:any) => typeof b === 'string' ? b : []).map((branch:any) => (
                              <option key={`${tenant.id}-${branch}`} value={`${tenant.id}::${branch}`}>{branch}</option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      <div className="flex justify-end">
                        <button className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-[4px] font-bold text-sm">
                          権限付与して招待
                        </button>
                      </div>
                    </form>
                 ) : (

<form onSubmit={(e) => handleInviteStaff(e, newAdminEmail, newAdminName, currentUserTenant, newAdminBranch)} className="space-y-2">
  {/* ✨ 名前入力欄を追加！ */}
  <input 
    value={newAdminName} 
    onChange={e=>setNewAdminName(e.target.value)} 
    className="w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2 text-slate-900 focus:border-indigo-500 outline-none"
    placeholder="スタッフのお名前（例：塙 太郎）"
    required
  />
  <input
    value={newAdminEmail}
    onChange={e=>setNewAdminEmail(e.target.value)}
    className="w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2 text-slate-900 focus:border-indigo-500 outline-none"
    placeholder="招待するスタッフのメールアドレス"
    required
  />
  <select
    value={newAdminBranch}
    onChange={e=>setNewAdminBranch(e.target.value)}
    className="w-full bg-white border border-slate-300 rounded-[4px] px-3 py-2 text-slate-900 focus:border-indigo-500 outline-none"
  >
    <option value="">（所属部門・教室を選択）</option>
    {tenantList.find(t => t.id === currentUserTenant)?.branches?.map((b: any) => (
      typeof b === 'string' && <option key={b} value={b}>{formatBranchName(b)}</option>
    ))}
  </select>
  <div className="flex justify-end">
    <button 
      disabled={inviting}
      className="bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-[4px] font-bold text-sm disabled:opacity-50"
    >
      {inviting ? "送信中..." : "スタッフを招待する"}
    </button>
  </div>
</form>
                 )}
                  </div>
                  <table className="w-full text-sm border-collapse">
                    <thead><tr className="bg-slate-50 text-xs text-slate-500"><th className="text-left font-bold px-3 py-2 border-b border-slate-200">メールアドレス</th><th className="text-left font-bold px-3 py-2 border-b border-slate-200 hidden sm:table-cell">所属</th><th className="border-b border-slate-200 w-10"></th></tr></thead>
                    <tbody>
                      {adminUsers.filter(u => isSuperAdminMode || u.tenantId === currentUserTenant).map(u => (
                        <tr key={u.email}>
                          <td className="px-3 py-2.5 border-b border-slate-100 text-slate-900 break-all">{u.email}{u.role === 'owner' && <span className="block text-xs text-indigo-600">オーナー</span>}<span className="block sm:hidden text-xs text-slate-500">{formatBranchName(safeStr(u.branchId))}</span>{!isCountedAdmin(u.email) && <span className="block text-xs text-slate-500">運営のアカウント（人数に数えません）</span>}</td>
                          <td className="px-3 py-2.5 border-b border-slate-100 text-slate-600 hidden sm:table-cell">{formatBranchName(safeStr(u.branchId))}</td>
                          <td className="px-3 py-2.5 border-b border-slate-100 text-right">{(isSuperAdminMode || (u.email !== user?.email && u.role !== 'owner')) && (<button onClick={()=>handleRemoveAdmin(u.email)} aria-label="外す" className="text-slate-400 hover:text-red-500"><Trash2 size={16}/></button>)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>)}

                {settingsTab === "plan" && !isSuperAdminMode && (<div className="pb-6">
                  <h3 className="text-[22px] font-bold text-slate-900">プラン</h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 leading-relaxed">今のプランと拠点です。</p>
                  <div className="grid grid-cols-[110px_minmax(0,1fr)] md:grid-cols-[140px_minmax(0,1fr)] border-t border-slate-200 text-sm">
                    <div className="py-3 px-1 border-b border-slate-200 text-slate-500">プラン</div><div className="py-3 px-1 border-b border-slate-200 font-bold text-slate-900">{isStandard ? "スタンダード" : "フリー（イベント1件まで）"}</div>
                    <div className="py-3 px-1 border-b border-slate-200 text-slate-500">管理の人</div><div className="py-3 px-1 border-b border-slate-200 text-slate-900">{myMemberCount}人{currentTenantData?.plan?.toLowerCase() === 'standard' && <span className="block text-xs text-slate-500">{INCLUDED_ADMINS}人まで込み・{INCLUDED_ADMINS + 1}人目から1人 月{withTax(EXTRA_ADMIN_PRICE).toLocaleString()}円（税込）</span>}</div>
                    <div className="py-3 px-1 border-b border-slate-200 text-slate-500">拠点</div><div className="py-3 px-1 border-b border-slate-200 text-slate-900">{(tenantList.find(t=>t.id===currentUserTenant)?.branches || []).filter((b:any) => typeof b === 'string').map((b:any) => { const tt = tenantList.find(t => t.id === currentUserTenant) as any; return b === "本部" && tt ? (tt.orgName || tt.name || b) : b; }).join("・") || "本部"}</div>
                  </div>
                  {!isStandard && <button type="button" onClick={() => { setIsSettingsOpen(false); setIsUpgradeModalOpen(true); }} className="mt-5 rounded-[4px] bg-indigo-600 hover:bg-indigo-700 px-5 py-2.5 text-sm font-bold text-white">プランを見る</button>}
                  <p className="mt-4 text-sm text-slate-500">拠点（教室）の追加は、本部へお問い合わせください。</p>
                </div>)}

                {settingsTab === "guide" && (<div className="pb-6">
                  <h3 className="text-[22px] font-bold text-slate-900">ガイド</h3>
                  <p className="mt-1.5 mb-5 text-sm text-slate-600 leading-relaxed">この端末に覚えます。</p>
                  <label className="flex items-center justify-between gap-4 cursor-pointer rounded-[4px] border border-slate-200 p-4">
                    <span><span className="block text-[15px] font-bold text-slate-900">入力画面のガイドを出す</span><span className="block text-[13px] text-slate-500 mt-0.5">イベントを作る画面で、入れる欄を順に案内します。作る画面の「ガイド」からも見られます。</span></span>
                    <input type="checkbox" checked={guideOn} onChange={(e) => { setGuideEnabled(e.target.checked); setGuideOn(e.target.checked); }} className="h-5 w-5 shrink-0 accent-indigo-600" />
                  </label>
                </div>)}
              </div>
            </div>
          </div>
        </div>
        );
      })()}
        {/* ★★★ 絆太郎：おもてなしウェルカムモーダル（完全版） ★★★ */}
      {isWelcomeModalOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-xl animate-in fade-in duration-700"></div>

          <div className="relative w-full max-w-2xl bg-white rounded-[2.5rem] shadow-2xl border border-slate-100 overflow-hidden animate-in zoom-in duration-500 max-h-[90vh] overflow-y-auto">

            {/* ヘッダー：ロゴ＋ウェルカムメッセージ */}
            <div className="relative bg-gradient-to-b from-slate-50 to-white px-8 pt-10 pb-6 text-center border-b border-slate-100">
              <div className="inline-flex items-center justify-center w-20 h-20 bg-white rounded-3xl shadow-lg mb-6 border border-slate-100">
                <img src="/icon.webp" alt="絆太郎" className="w-12 h-12 object-contain" />
              </div>
              <h2 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight">
                絆太郎へようこそ！
              </h2>
              <p className="text-slate-500 font-medium mt-3 leading-relaxed">
                セミナー運営をもっと楽しく、もっと「絆」が深まるものに。
              </p>
            </div>

            <div className="px-8 md:px-10 py-8">

              {/* 絆太郎でできること */}
              <div className="mb-8">
                <div className="flex items-center gap-2 mb-4">
                  <span className="inline-block bg-indigo-50 text-indigo-600 text-xs font-bold px-3 py-1 rounded-full border border-indigo-100">絆太郎でできること</span>
                </div>
                <div className="grid gap-3">
                  {[
                    { title: "プロ品質のイベントページ", desc: "テーマを選んで情報を入力するだけ。デザイナー不要で美しい告知ページが完成します。", bg: "bg-blue-50", color: "text-blue-600" },
                    { title: "申し込み・参加者管理", desc: "フォーム作成からリアルタイムの参加者リスト、キャンセル管理まで一元化。Excelでの手作業から解放されます。", bg: "bg-violet-50", color: "text-violet-600" },
                    { title: "QRコードでスマート受付", desc: "参加者の受付メールのQRコードを、主催者のスマホで読み取るだけ。受付の進み具合もその場で分かります。", bg: "bg-indigo-50", color: "text-indigo-600" },
                    { title: "メール配信・ファン作り", desc: "リマインド・お礼・ニュースレターを簡単送信。参加者との絆を深めてリピーターを増やします。", bg: "bg-emerald-50", color: "text-emerald-600" },
                  ].map((item, idx) => (
                    <div key={idx} className={`flex items-start gap-3 p-4 ${item.bg} rounded-xl`}>
                      <div className={`mt-0.5 p-1 rounded-full bg-white shadow-sm ${item.color} flex-shrink-0`}>
                        <Check size={14} strokeWidth={3} />
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm">{item.title}</h4>
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* はじめの3ステップ */}
              <div className="mb-8">
                <div className="flex items-center gap-2 mb-4">
                  <span className="inline-block bg-slate-100 text-slate-600 text-xs font-bold px-3 py-1 rounded-full border border-slate-200">はじめの3ステップ</span>
                </div>
                <div className="grid gap-3">
                  {[
                    { step: "1", title: "イベントを作成する", desc: "「＋新規イベント」から、タイトル・日時・場所を入力。11のデザインから好みのものを選べます。", color: "text-blue-600", icon: <Plus size={15} strokeWidth={3}/> },
                    { step: "2", title: "当日はQRコードで受付", desc: "メニューの「当日受付」で、参加者のQRコード（受付のメールに入っています）を読み取ります。", color: "text-indigo-600", icon: <QrCode size={15} strokeWidth={3}/> },
                    { step: "3", title: "参加者にお礼メールを送る", desc: "イベントの「参加者リスト」→「メール送信」で、ひな形を選んで一斉送信。事後アンケートのボタンも入れられます。", color: "text-emerald-600", icon: <Mail size={15} strokeWidth={3}/> },
                  ].map((item, idx) => (
                    <div key={idx} className="flex items-start gap-3 p-4 bg-white rounded-xl border border-slate-100 shadow-sm">
                      <div className={`mt-0.5 w-7 h-7 rounded-full bg-slate-900 text-white flex items-center justify-center flex-shrink-0`}>
                        <span className="text-xs font-black">{item.step}</span>
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-900 text-sm">{item.title}</h4>
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{item.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 開始ボタン */}
              <button
                onClick={closeWelcomeModal}
                className="w-full py-4 bg-slate-900 text-white font-black rounded-2xl hover:bg-indigo-600 transition-all shadow-lg shadow-slate-200 flex items-center justify-center gap-2 group text-lg"
              >
                さっそく始める
                <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
              </button>

              <p className="mt-4 text-slate-500 text-xs font-medium text-center">
                画面の写真つきの使い方は、上の「使い方」からいつでも見られます。
                <a href="/guide" target="_blank" rel="noopener noreferrer" className="ml-1 text-indigo-600 font-bold underline underline-offset-2">いま見る</a>
              </p>
            </div>
          </div>
        </div>
      )}
      {/* 📂 ファイルの一番下（モーダル類が集まっている場所）に追加 */}
{isUpgradeModalOpen && (
  <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex items-center justify-center p-4 z-[300]">
    <div className="bg-white rounded-[2.5rem] p-8 md:p-12 max-w-md w-full text-center shadow-2xl animate-in zoom-in duration-300">
      <div className="w-20 h-20 bg-indigo-50 text-indigo-600 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-sm">
        <Shield size={40} />
      </div>
      
      {/* ★ タイトルを修正：両方のプラン名を並べるぞい！ */}
      <h3 className="text-2xl font-black text-slate-900 mb-4">
        スタンダードプラン・スポット利用 限定機能
      </h3>
      
      {/* ★ 説明文もより丁寧に修正っぺ */}
      <p className="text-slate-600 font-bold mb-8 leading-relaxed">
        データ出力や分析機能は、<br />
        <span className="text-indigo-600">スタンダードプラン</span>のお客様、または<br />
        <span className="text-orange-600">スポット利用（単発決済）</span>のお客様専用です。
      </p>
      
      <div className="flex flex-col gap-3">
        <button 
          onClick={() => router.push("/dashboard")} 
          className="w-full py-4 bg-indigo-600 text-white font-black rounded-2xl hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-200"
        >
          プランを確認・お支払い
        </button>
        <button 
          onClick={() => setIsUpgradeModalOpen(false)} 
          className="w-full py-3 text-slate-400 font-bold hover:text-slate-600 transition-all"
        >
          今は閉じる
        </button>
      </div>
    </div>
  </div>
)}
    </div>
  );
}