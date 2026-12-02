// 📂 app/admin/scan/page.tsx
"use client";
import { isScheduleLater, SCHEDULE_LATER_SHORT } from "@/lib/event-schedule";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { doc, getDoc, updateDoc, collection, onSnapshot, query, orderBy, where } from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, User, Calendar, ArrowLeft, ScanBarcode, ShieldAlert, Search, XCircle, Users, Clock, MoreHorizontal, UserPlus } from "lucide-react";
import { PersonModal, WalkInModal } from "@/components/admin/Reception";
import { eventAddOns, rsvAddOns, applyAddOnTotal } from "@/lib/addons";
import CameraScanner, { type ScanOutcome, StaffLinkModal, primeScanAudio } from "@/components/admin/CameraScanner";
import { Camera, Smartphone } from "lucide-react";

const SUPER_ADMIN_EMAIL = "hey870desu@gmail.com";

// 受付・キャンセルの時刻（日本時間の 13:02）
const hm = (v: any): string => {
  const d = v?.toDate ? v.toDate() : v ? new Date(v) : null;
  if (!d || isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" });
};

type Reservation = {
  id: string;
  name: string;
  email: string;
  company?: string;
  type?: string;
  status: string;
  checkedIn: boolean;
  attendedAt?: string;
  selectedTicket?: string;
  customAnswers?: Record<string, any>;
  [k: string]: any;
};

export default function AdminScanPage() {
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [currentUserTenant, setCurrentUserTenant] = useState("");
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const router = useRouter();

  // イベント選択
  const [events, setEvents] = useState<any[]>([]);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<any>(null);

  // 参加者名簿（リアルタイム）
  const [participants, setParticipants] = useState<Reservation[]>([]);
  // その場の変更（components/admin/Reception.tsx・2026-12-02）
  const [cancelledList, setCancelledList] = useState<Reservation[]>([]);
  const [personOpen, setPersonOpen] = useState<Reservation | null>(null);
  const [walkOpen, setWalkOpen] = useState(false);
  const [toast, setToast] = useState("");
  const showToast = (m: string) => { setToast(m); setTimeout(() => setToast(""), 2200); };
  const [nameFilter, setNameFilter] = useState("");

  // スキャン
  const [inputCode, setInputCode] = useState("");
  const [scanResult, setScanResult] = useState<ScanOutcome | null>(null);
  // カメラで読む（スマホ・タブレット・components/admin/CameraScanner.tsx・2026-12-02）
  const [cameraOpen, setCameraOpen] = useState(false);
  const [staffLinkOpen, setStaffLinkOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const scanCooldown = useRef(false);
  const lastScannedId = useRef("");

  // 1. 権限チェック
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user?.email) { router.push(`/admin/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`); return; }
      const email = user.email.replace(/\s+/g, '').toLowerCase();
      const superEmail = SUPER_ADMIN_EMAIL.replace(/\s+/g, '').toLowerCase();

      if (email === superEmail) {
        setIsSuperAdmin(true);
        setCurrentUserTenant("super_admin");
      } else {
        const d = await getDoc(doc(db, "admin_users", user.email));
        if (d.exists()) {
          const data = d.data();
          if (data.branchId === "全国本部" || data.branchId === "sys_master_v9Xk2_secret") {
            setIsSuperAdmin(true);
            setCurrentUserTenant("super_admin");
          } else {
            setCurrentUserTenant(data.tenantId || "demo");
          }
        } else {
          router.push("/");
          return;
        }
      }
      setLoadingAuth(false);
    });
    return () => unsubscribe();
  }, [router]);

  // 2. イベント一覧取得
  useEffect(() => {
    if (loadingAuth || !currentUserTenant) return;
    // ★テナント分離：運営者は全件、テナント管理者は where で自テナント分のみ取得（防御多層化）
    const eventsQuery = isSuperAdmin
      ? collection(db, "events")
      : query(collection(db, "events"), where("tenantId", "==", currentUserTenant));
    const unsub = onSnapshot(eventsQuery, (snap) => {
      const list = snap.docs
        .map(d => ({ id: d.id, ...d.data() } as any))
        .filter(e => e.status === 'published' || e.status === 'closed') // 受付終了（申込を止めた）イベントも、当日の受付はする
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      setEvents(list);
      // 今日のイベントがあれば自動選択
      // 「係のスマホで開く」の URL（?event=…）で来たときは、そのイベントを選ぶ
      const fromUrl = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('event') : null;
      if (!selectedEventId && fromUrl && list.some(e => e.id === fromUrl)) { setSelectedEventId(fromUrl); return; }
      if (!selectedEventId && list.length > 0) {
        const today = new Date().toISOString().slice(0, 10);
        const todayEvent = list.find(e => e.date === today);
        if (todayEvent) setSelectedEventId(todayEvent.id);
      }
    });
    return () => unsub();
  }, [loadingAuth, currentUserTenant, isSuperAdmin]);

  // 3. 選択イベントの参加者をリアルタイム取得
  useEffect(() => {
    if (!selectedEventId) { setParticipants([]); setSelectedEvent(null); return; }

    const ev = events.find(e => e.id === selectedEventId);
    setSelectedEvent(ev || null);

    const q = query(collection(db, "events", selectedEventId, "reservations"), orderBy("name"));
    const unsub = onSnapshot(q, (snap) => {
      const all = snap.docs.map(d => ({ id: d.id, ...d.data() } as Reservation));
      setParticipants(all.filter(r => r.status !== 'cancelled'));
      setCancelledList(all.filter(r => r.status === 'cancelled'));
    });
    return () => unsub();
  }, [selectedEventId, events]);

  // 4. スキャン処理（高速・連続対応）
  //   読んだ結果を返す（カメラの画面が緑・黄・赤で出す）
  const processCheckIn = useCallback(async (code: string): Promise<ScanOutcome | null> => {
    // QR は申込の番号。URL の形で来たときは最後の部分を使う
    const cleanId = code.trim().split(/[/?#]/).filter(Boolean).pop() || "";
    if (!cleanId || !selectedEventId || isProcessing) return null;
    if (!/^[A-Za-z0-9_-]{3,64}$/.test(cleanId)) {
      const r: ScanOutcome = { type: 'not_found', name: '', message: 'この受付のQRではありません' };
      setScanResult(r);
      return r;
    }

    // 連続スキャン防止（同じIDを2秒以内に再スキャン）
    if (scanCooldown.current && lastScannedId.current === cleanId) return null;

    setIsProcessing(true);
    setScanResult(null);

    try {
      // 選択中イベントの予約から直接検索（collectionGroup不要で高速）
      const resRef = doc(db, "events", selectedEventId, "reservations", cleanId);
      const resSnap = await getDoc(resRef);

      if (!resSnap.exists()) {
        const r: ScanOutcome = { type: 'not_found', name: '', message: 'このイベントの申込が見つかりません', detail: '別のイベントの受講票かもしれません' };
        setScanResult(r);
        setIsProcessing(false);
        return r;
      }

      const resData = resSnap.data();
      const participantName = resData.name || "ゲスト";
      const answers = resData.customAnswers || {};
      const companyName = resData.company || answers['会社名'] || answers['所属'] || answers['団体名'] || '';
      const roleName = answers['役職'] || answers['肩書き'] || answers['部署'] || '';

      // 既に受付済み
      // キャンセルした申込は受付しない（2026-12-02）
      if (resData.status === 'cancelled') {
        const r: ScanOutcome = { type: 'error', name: resData.name || '', message: 'キャンセル済みの申込です', detail: hm(resData.cancelledAt) ? `${hm(resData.cancelledAt)} にキャンセル` : '' };
        setScanResult(r);
        return r;
      }
      if (resData.checkedIn === true || resData.status === 'attended') {
        const r: ScanOutcome = { type: 'already', name: participantName, company: companyName, role: roleName, message: '受付済みです', detail: hm(resData.attendedAt) ? `${hm(resData.attendedAt)} に受付` : '' };
        setScanResult(r);
        setIsProcessing(false);
        lastScannedId.current = cleanId;
        scanCooldown.current = true;
        setTimeout(() => { scanCooldown.current = false; }, 2000);
        return r;
      }

      // 受付実行（checkedInとstatusの両方を更新して整合性を保つ）
      await updateDoc(resRef, {
        checkedIn: true,
        status: "attended",
        attendedAt: new Date().toISOString(),
      });

      // チケット・懇親会など・払い方（受付の係が、その場でお金をもらうか分かるように）
      const tags: string[] = [];
      if (resData.selectedTicket) tags.push(String(resData.selectedTicket));
      rsvAddOns(resData).forEach((a) => tags.push(a.name));
      const due = (Number(resData.price) || 0) + applyAddOnTotal(resData);
      let pay = '';
      if (resData.paymentStatus === 'paid') pay = '払い済み';
      else if (due > 0) pay = selectedEvent?.payMode === 'link' ? `未払い ¥${due.toLocaleString()}` : `当日 ¥${due.toLocaleString()} をいただく`;
      const r: ScanOutcome = { type: 'success', name: participantName, company: companyName, role: roleName, message: '受付しました', tags, pay };
      setScanResult(r);
      lastScannedId.current = cleanId;
      scanCooldown.current = true;
      setTimeout(() => { scanCooldown.current = false; }, 2000);
      return r;

    } catch (error) {
      console.error("CheckIn Error:", error);
      const r: ScanOutcome = { type: 'error', name: '', message: 'エラーが起きました', detail: '通信を確かめて、もう一度映してください' };
      setScanResult(r);
      return r;
    } finally {
      setIsProcessing(false);
      setInputCode("");
      // 入力欄にフォーカスを戻す（バーコードリーダー用。スマホではキーボードが出るので戻さない）
      if (typeof window !== 'undefined' && window.matchMedia('(pointer: fine)').matches) setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [selectedEventId, selectedEvent, isProcessing]);

  // 受付取り消し
  const handleUndoCheckIn = async (participantId: string, participantName: string) => {
    if (!selectedEventId) return;
    if (!confirm(`${participantName} さんの受付を取り消しますか？`)) return;
    try {
      const resRef = doc(db, "events", selectedEventId, "reservations", participantId);
      await updateDoc(resRef, {
        checkedIn: false,
        status: "confirmed",
        attendedAt: null,
      });
      setScanResult({ type: 'error', name: participantName, message: '受付を取り消しました' });
    } catch (e) {
      console.error("Undo Error:", e);
    }
  };

  // フォームSubmit（Enter or ボタン）
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    processCheckIn(inputCode);
  };

  // 結果バナー自動消去
  useEffect(() => {
    if (scanResult) {
      const timer = setTimeout(() => setScanResult(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [scanResult]);

  // customAnswersから会社名・役職を抽出
  const getCompanyInfo = (p: Reservation) => {
    const answers = p.customAnswers || {};
    const company = p.company || answers['会社名'] || answers['所属'] || answers['団体名'] || '';
    const role = answers['役職'] || answers['肩書き'] || answers['部署'] || '';
    return { company: String(company), role: String(role) };
  };

  // 名簿フィルタ
  const filteredParticipants = nameFilter
    ? participants.filter(p => {
        const { company, role } = getCompanyInfo(p);
        const q = nameFilter.toLowerCase();
        return p.name?.toLowerCase().includes(q) ||
          p.email?.toLowerCase().includes(q) ||
          company.toLowerCase().includes(q) ||
          role.toLowerCase().includes(q);
      })
    : participants;

  // 集計
  const checkedInCount = participants.filter(p => p.checkedIn || p.status === 'attended').length;
  const totalCount = participants.length;

  if (loadingAuth) return <div className="min-h-screen bg-[#0B0D17] flex items-center justify-center text-indigo-500"><div className="animate-spin h-8 w-8 border-2 border-current border-t-transparent rounded-full"/></div>;

  return (
    <div className="fixed inset-0 z-[100] bg-[#0B0D17] text-white font-sans overflow-hidden flex flex-col">

      {/* ヘッダー */}
      <header className="bg-[#0f1219] border-b border-slate-800 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 min-h-14 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-white transition-colors">
              <ArrowLeft size={18}/>
            </Link>
            <ScanBarcode size={20} className="text-indigo-400"/>
            <h1 className="text-sm font-bold text-white whitespace-nowrap">QR受付</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
            {/* イベント選択 */}
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white outline-none focus:border-indigo-500 max-w-[250px] min-w-0"
            >
              <option value="">イベントを選択...</option>
              {events.map(ev => (
                <option key={ev.id} value={ev.id}>
                  {isScheduleLater(ev) ? SCHEDULE_LATER_SHORT : ev.date} | {ev.title.length > 20 ? ev.title.slice(0, 20) + '…' : ev.title}
                </option>
              ))}
            </select>
            {selectedEventId && (
              <button type="button" onClick={() => setWalkOpen(true)} className="bg-indigo-600 hover:bg-indigo-500 rounded-lg px-3 py-1.5 text-sm font-bold flex items-center gap-1.5 whitespace-nowrap"><UserPlus size={14}/><span className="hidden sm:inline">飛び込み参加</span><span className="sm:hidden">追加</span></button>
            )}
            {/* 受付カウンター */}
            {selectedEventId && (
              <div className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 flex items-center gap-2 text-sm">
                <Users size={14} className="text-indigo-400"/>
                <span className="font-bold text-emerald-400">{checkedInCount}</span>
                <span className="text-slate-500">/</span>
                <span className="text-slate-300">{totalCount}</span>
                {cancelledList.length > 0 && <span className="text-red-300 text-xs ml-1">キャンセル {cancelledList.length}</span>}
                {eventAddOns(selectedEvent).map(a => {
                  const n = participants.filter(p => rsvAddOns(p).some(x => x.id === a.id)).length;
                  return n > 0 ? <span key={a.id} className="text-amber-300 text-xs ml-1 whitespace-nowrap">{a.name} {n}</span> : null;
                })}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* イベント未選択 */}
      {!selectedEventId && (
        <div className="flex flex-col items-center justify-center h-[70vh] text-slate-500 gap-4">
          <Calendar size={48} className="opacity-30"/>
          <p className="text-sm font-bold">受付するイベントを選択してください</p>
        </div>
      )}

      {/* メインコンテンツ */}
      {selectedEventId && (
        <div className="flex-1 overflow-hidden max-w-7xl mx-auto px-4 py-4 w-full">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 h-full min-h-0">

            {/* 左側: スキャンエリア */}
            <div className="lg:col-span-1 space-y-4 overflow-y-auto">

              {/* スキャン入力 */}
              <div className="bg-[#151926] p-5 rounded-2xl border border-slate-800">
                <button type="button" onClick={() => { primeScanAudio(); setCameraOpen(true); }} className="w-full mb-3 py-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-base font-bold flex items-center justify-center gap-2"><Camera size={20}/>カメラで読む</button>
                <form onSubmit={handleSubmit}>
                  <div className="relative">
                    <input
                      ref={inputRef}
                      type="text"
                      value={inputCode}
                      onChange={(e) => setInputCode(e.target.value)}
                      placeholder="QRコード / ID入力"
                      className="w-full bg-[#0B0D17] border border-slate-700 rounded-xl py-4 pl-12 pr-20 text-lg text-white placeholder-slate-600 focus:border-indigo-500 outline-none transition-all"
                    />
                    <ScanBarcode className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={20}/>
                    <button type="submit" disabled={isProcessing || !inputCode}
                      className="absolute right-2 top-1/2 -translate-y-1/2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 text-white text-xs px-4 py-2 rounded-lg font-bold transition-colors">
                      {isProcessing ? "..." : "受付"}
                    </button>
                  </div>
                </form>
                <p className="text-[10px] text-slate-600 mt-2 text-center">バーコードリーダーで読み取ると自動で受付されます</p>
                <button type="button" onClick={() => setStaffLinkOpen(true)} className="mt-3 w-full py-2 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 text-xs flex items-center justify-center gap-1.5"><Smartphone size={14}/>係のスマホで開く</button>
              </div>

              {/* スキャン結果バナー */}
              {scanResult && (
                <div className={`p-5 rounded-2xl border text-center animate-in zoom-in-95 duration-200 ${
                  scanResult.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 shadow-lg shadow-emerald-500/10' :
                  scanResult.type === 'already' ? 'bg-amber-500/10 border-amber-500/30' :
                  'bg-red-500/10 border-red-500/30'
                }`}>
                  {scanResult.type === 'success' && <CheckCircle2 size={40} className="mx-auto mb-2 text-emerald-400"/>}
                  {scanResult.type === 'already' && <Clock size={40} className="mx-auto mb-2 text-amber-400"/>}
                  {(scanResult.type === 'error' || scanResult.type === 'not_found') && <XCircle size={40} className="mx-auto mb-2 text-red-400"/>}

                  {scanResult.name && (
                    <p className="text-xl font-black text-white mb-0.5">{scanResult.name} 様</p>
                  )}
                  {(scanResult.company || scanResult.role) && (
                    <p className="text-xs text-slate-400 mb-2">
                      {scanResult.company}{scanResult.company && scanResult.role ? ' / ' : ''}{scanResult.role}
                    </p>
                  )}
                  <p className={`text-sm font-bold ${
                    scanResult.type === 'success' ? 'text-emerald-400' :
                    scanResult.type === 'already' ? 'text-amber-400' :
                    'text-red-400'
                  }`}>{scanResult.message}</p>
                </div>
              )}

              {/* イベント情報 */}
              {selectedEvent && (
                <div className="bg-[#151926] p-4 rounded-2xl border border-slate-800 text-sm">
                  <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mb-2">開催イベント</p>
                  <p className="text-white font-bold mb-2">{selectedEvent.title}</p>
                  <div className="flex items-center gap-3 text-xs text-slate-400">
                    {!isScheduleLater(selectedEvent) && <span>{selectedEvent.date}</span>}
                    <span>{isScheduleLater(selectedEvent) ? SCHEDULE_LATER_SHORT : `${selectedEvent.startTime} - ${selectedEvent.endTime}`}</span>
                  </div>
                  {selectedEvent.venueName && (
                    <p className="text-xs text-slate-500 mt-1">{selectedEvent.venueName}</p>
                  )}
                  {/* プログレスバー */}
                  <div className="mt-3 pt-3 border-t border-slate-800">
                    <div className="flex justify-between text-[10px] text-slate-400 mb-1">
                      <span>受付進捗</span>
                      <span className="font-bold text-indigo-400">{totalCount > 0 ? Math.round((checkedInCount / totalCount) * 100) : 0}%</span>
                    </div>
                    <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-indigo-500 to-emerald-500 rounded-full transition-all duration-500"
                        style={{ width: `${totalCount > 0 ? (checkedInCount / totalCount) * 100 : 0}%` }}/>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 右側: 参加者名簿 */}
            <div className="lg:col-span-2 min-h-0">
              <div className="bg-[#151926] rounded-2xl border border-slate-800 overflow-hidden flex flex-col h-full">
                {/* 名簿ヘッダー */}
                <div className="p-4 border-b border-slate-800 flex items-center gap-3">
                  <div className="relative flex-1">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"/>
                    <input
                      type="text"
                      value={nameFilter}
                      onChange={(e) => setNameFilter(e.target.value)}
                      placeholder="名前・メール・会社名で検索..."
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-slate-600 focus:border-indigo-500 outline-none"
                    />
                  </div>
                  <div className="text-xs text-slate-400 whitespace-nowrap">
                    {filteredParticipants.length}件
                  </div>
                </div>

                {/* 名簿リスト */}
                <div className="overflow-y-auto flex-1">
                  {filteredParticipants.length === 0 ? (
                    <div className="p-8 text-center text-slate-600">
                      <Users size={32} className="mx-auto mb-2 opacity-30"/>
                      <p className="text-sm">参加者がいません</p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-800/50">
                      {/* 受付済みを下に、未受付を上に */}
                      {[...filteredParticipants]
                        .sort((a, b) => {
                          const aChecked = a.checkedIn || a.status === 'attended';
                          const bChecked = b.checkedIn || b.status === 'attended';
                          // 直近の受付を一番上に
                          if (aChecked && !bChecked) return 1;
                          if (!aChecked && bChecked) return -1;
                          // 受付済み同士は受付時間の降順
                          if (aChecked && bChecked) return (b.attendedAt || '').localeCompare(a.attendedAt || '');
                          return 0;
                        })
                        .map((p) => {
                          const isChecked = p.checkedIn || p.status === 'attended';
                          const isJustCheckedIn = isChecked && lastScannedId.current === p.id;
                          const { company, role } = getCompanyInfo(p);
                          return (
                            <div key={p.id}
                              className={`flex items-center gap-3 px-4 py-2.5 transition-all ${
                                isJustCheckedIn ? 'bg-emerald-500/15 border-l-4 border-l-emerald-400 animate-pulse' :
                                isChecked ? 'bg-slate-900/20' : ''
                              }`}
                            >
                              {/* チェックマーク */}
                              <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${
                                isChecked ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-800 text-slate-600'
                              }`}>
                                {isChecked ? <CheckCircle2 size={14}/> : <User size={14}/>}
                              </div>

                              {/* 参加者情報（押すと、その人の画面：当日キャンセル・懇親会を足す） */}
                              <div className="flex-1 min-w-0 cursor-pointer" onClick={() => setPersonOpen(p)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') setPersonOpen(p); }}>
                                <div className="flex items-center gap-2">
                                  <p className={`text-sm font-bold truncate ${isChecked ? 'text-slate-400' : 'text-white'}`}>
                                    {p.name}
                                  </p>
                                  {p.type && (
                                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${
                                      p.type === 'online' ? 'bg-cyan-500/20 text-cyan-400' : 'bg-violet-500/20 text-violet-400'
                                    }`}>
                                      {p.type === 'online' ? 'Online' : '会場'}
                                    </span>
                                  )}
                                </div>
                                {(company || role) && (
                                  <p className={`text-[11px] truncate ${isChecked ? 'text-slate-600' : 'text-indigo-400/70'}`}>
                                    {company}{company && role ? ' / ' : ''}{role}
                                  </p>
                                )}
                                <p className="text-[10px] text-slate-600 truncate">{p.email}{p.walkIn ? '（飛び込み）' : ''}</p>
                                {rsvAddOns(p).length > 0 && <p className="text-[10px] text-amber-300 truncate">{rsvAddOns(p).map(a => a.name + (a.pay === 'later' ? '（あとで払う）' : '')).join('・')}</p>}
                              </div>
                              <button type="button" onClick={() => setPersonOpen(p)} className="text-slate-500 hover:text-white p-1.5 rounded hover:bg-slate-800 flex-shrink-0" title="キャンセル・追加など"><MoreHorizontal size={16}/></button>

                              {/* ステータス */}
                              <div className="flex-shrink-0 flex items-center gap-2">
                                {isChecked ? (
                                  <>
                                    <div className="text-right">
                                      <p className="text-[10px] text-emerald-400 font-bold">受付済</p>
                                      {p.attendedAt && (
                                        <p className="text-[9px] text-slate-600">{new Date(p.attendedAt).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })}</p>
                                      )}
                                    </div>
                                    <button
                                      onClick={() => handleUndoCheckIn(p.id, p.name)}
                                      className="text-[9px] text-slate-600 hover:text-red-400 px-1.5 py-1 rounded hover:bg-red-500/10 transition-colors"
                                      title="受付を取り消す"
                                    >
                                      <XCircle size={14}/>
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    onClick={() => processCheckIn(p.id)}
                                    className="text-[10px] bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg font-bold transition-colors"
                                  >
                                    受付
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                  {cancelledList.length > 0 && (
                    <details className="border-t border-slate-800">
                      <summary className="px-4 py-2.5 text-xs text-red-300 cursor-pointer">キャンセル（{cancelledList.length}名）</summary>
                      <div className="divide-y divide-slate-800/50">
                        {cancelledList.map(p => (
                          <button type="button" key={p.id} onClick={() => setPersonOpen(p)} className="w-full text-left px-4 py-2 flex items-center justify-between gap-2 hover:bg-slate-900/40">
                            <span className="text-sm text-slate-400 truncate">{p.name}</span>
                            <span className="text-[10px] text-red-300 whitespace-nowrap">{p.cancelKind === 'sameday' ? '当日キャンセル' : 'キャンセル'}</span>
                          </button>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {personOpen && selectedEvent && (
        <PersonModal event={selectedEvent} eventId={selectedEventId} person={personOpen} me={auth.currentUser?.email || ""} onClose={() => setPersonOpen(null)} onToast={showToast} />
      )}
      {walkOpen && selectedEvent && (
        <WalkInModal event={selectedEvent} eventId={selectedEventId} me={auth.currentUser?.email || ""} onClose={() => setWalkOpen(false)} onToast={showToast} />
      )}
      {cameraOpen && selectedEvent && (
        <CameraScanner eventTitle={selectedEvent.title || ""} counter={`${checkedInCount} / ${totalCount}`} onCode={processCheckIn} onClose={() => setCameraOpen(false)} />
      )}
      {staffLinkOpen && selectedEvent && (
        <StaffLinkModal eventId={selectedEventId} eventTitle={selectedEvent.title || ""} onClose={() => setStaffLinkOpen(false)} />
      )}
      {toast && <div className="fixed left-1/2 -translate-x-1/2 bottom-6 z-[210] bg-white text-slate-900 rounded-lg px-4 py-2.5 text-sm shadow-xl" role="status">{toast}</div>}
    </div>
  );
}
