// 📂 app/admin/marketing/scan/page.tsx
// 📝 役割：名刺スキャン。カメラに名刺を映すと、四つ角の枠が名刺に合わせて動き、止まったら自動で撮る → まっすぐに切り出して AI で読む → 絆リストへ
//   （2026-12-01 塙さん「名刺に合わせて４つ角のフレームが名刺に合わせて自動でスキャン」）
//   四つ角の見つけ方と切り出しは lib/card-detect.ts（重い部品は使わない・小さく縮めた絵で 1回 数ミリ秒）
//   カメラが使えないとき（許可しない・古い端末・http）は、前と同じ「写真を撮る／選ぶ」に切り替える
"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Camera, ArrowLeft, UserCircle, Building2, Mail, Phone, Tag, CheckCircle2, Loader2, ImagePlus, Zap, ZapOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { detectCard, quadDrift, smoothQuad, outputSize, warpCard, type Quad } from "@/lib/card-detect";

const SUPER_ADMIN_EMAIL = "hey870desu@gmail.com";
const DETECT_LONG = 320;      // 探すときの絵の長い辺
const DETECT_EVERY = 110;     // 探す間隔（ミリ秒）
const STABLE_FRAMES = 6;      // この回数つづけて止まっていたら撮る（約0.7秒）
const STABLE_DRIFT = 0.018;   // 止まっているとみなすずれ（画面の対角線に対する割合）
const MIN_COVER = 0.14;       // これより小さいと「近づけて」
const CARD_RATIO = 91 / 55;

type Hint = "search" | "out" | "closer" | "hold" | "shot";
const HINT_TEXT: Record<Hint, string> = {
  search: "名刺を画面に映してください",
  out: "名刺の全体を画面に入れてください",
  closer: "もう少し近づけてください",
  hold: "そのまま動かさないで…",
  shot: "撮りました",
};

export default function CardScanner() {
  const router = useRouter();
  const [imgData, setImgData] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [tenantId, setTenantId] = useState<string | null>(null);
  const [camera, setCamera] = useState<"starting" | "on" | "off">("starting");
  const [hint, setHint] = useState<Hint>("search");
  const [auto, setAuto] = useState(true);
  const [flash, setFlash] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // 毎回の描き直しで使う値（再描画を起こさない）
  const loopRef = useRef({ running: false, last: 0, stable: 0, prevQuad: null as Quad | null, shown: null as Quad | null, target: null as Quad | null, cover: 0, smallScale: 1, busy: false, progress: 0 });
  const autoRef = useRef(true);
  useEffect(() => { autoRef.current = auto; }, [auto]);

  // 認証＆テナント取得
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!user) { router.push("/login"); return; }
      const userDoc = await getDoc(doc(db, "admin_users", user.email!));
      if (userDoc.exists()) {
        setTenantId(userDoc.data().tenantId);
      } else if (user.email === SUPER_ADMIN_EMAIL) {
        setTenantId("demo");
      }
    });
    return () => unsubscribe();
  }, []);

  // カメラを始める（背面のカメラ・なるべく高い画質）
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setCamera("off"); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        const v = videoRef.current!;
        v.srcObject = stream;
        await v.play().catch(() => {});
        setCamera("on");
      } catch (e: any) {
        console.warn("カメラを使えません:", e?.name || e);
        setCamera("off");
      }
    })();
    return () => { cancelled = true; loopRef.current.running = false; streamRef.current?.getTracks().forEach((t) => t.stop()); };
  }, []);

  // 画面の座標 ↔ カメラの絵の座標（object-cover で表示している）
  const coverMap = () => {
    const v = videoRef.current!, box = boxRef.current!;
    const cw = box.clientWidth, ch = box.clientHeight, vw = v.videoWidth, vh = v.videoHeight;
    const s = Math.max(cw / vw, ch / vh);
    return { s, ox: (cw - vw * s) / 2, oy: (ch - vh * s) / 2, cw, ch, vw, vh };
  };

  // 名刺が見つからないときに出す、真ん中の名刺の形の枠（画面の座標）
  const guideQuad = (cw: number, ch: number): Quad => {
    let gw = cw * 0.84, gh = gw / CARD_RATIO;
    if (gh > ch * 0.6) { gh = ch * 0.6; gw = gh * CARD_RATIO; }
    const x = (cw - gw) / 2, y = (ch - gh) / 2;
    return [{ x, y }, { x: x + gw, y }, { x: x + gw, y: y + gh }, { x, y: y + gh }];
  };

  // 四つ角の枠を描く
  const draw = useCallback((q: Quad, found: boolean, progress: number) => {
    const c = overlayRef.current, box = boxRef.current;
    if (!c || !box) return;
    const dpr = window.devicePixelRatio || 1, cw = box.clientWidth, ch = box.clientHeight;
    if (c.width !== Math.round(cw * dpr) || c.height !== Math.round(ch * dpr)) { c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); }
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);
    // 名刺の外を少し暗く
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.beginPath(); g.rect(0, 0, cw, ch); g.moveTo(q[0].x, q[0].y); for (let i = 3; i >= 0; i--) g.lineTo(q[i].x, q[i].y); g.closePath(); g.fill("evenodd");
    if (found) {
      g.fillStyle = `rgba(99,91,255,${0.12 + progress * 0.18})`;
      g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fill();
      g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = 1.5; g.stroke();
    }
    // 四つ角の L
    g.strokeStyle = found ? (progress >= 1 ? "#34d399" : "#22d3ee") : "rgba(255,255,255,0.9)";
    g.lineWidth = 5; g.lineCap = "round"; g.lineJoin = "round";
    for (let i = 0; i < 4; i++) {
      const p = q[i], a = q[(i + 3) % 4], b = q[(i + 1) % 4];
      const da = Math.hypot(a.x - p.x, a.y - p.y) || 1, db2 = Math.hypot(b.x - p.x, b.y - p.y) || 1;
      const la = Math.max(16, da * 0.16), lb = Math.max(16, db2 * 0.16);
      g.beginPath();
      g.moveTo(p.x + ((a.x - p.x) / da) * la, p.y + ((a.y - p.y) / da) * la);
      g.lineTo(p.x, p.y);
      g.lineTo(p.x + ((b.x - p.x) / db2) * lb, p.y + ((b.y - p.y) / db2) * lb);
      g.stroke();
    }
    // 止まっている間、上の辺に沿って進み具合
    if (found && progress > 0 && progress < 1) {
      g.strokeStyle = "#34d399"; g.lineWidth = 5;
      g.beginPath(); g.moveTo(q[0].x, q[0].y); g.lineTo(q[0].x + (q[1].x - q[0].x) * progress, q[0].y + (q[1].y - q[0].y) * progress); g.stroke();
    }
  }, []);

  // AI解析（Gemini Vision）
  const handleAnalyze = async (base64Image: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await auth.currentUser?.getIdToken()}` }, // ログインした管理者として呼ぶ
        body: JSON.stringify({ image: base64Image }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      // 全項目を空文字で初期化してからAI結果をマージ（入力欄が動かなくなる不具合を防止）
      setResult({ name: "", company: "", title: "", email: "", phone: "", ...data });
    } catch (err: any) {
      console.error("OCR analyze error:", err?.message || err);
      alert("うまく読み取れませんでした。\n\n明るい場所で名刺全体がはっきり写るようにもう一度撮影するか、下の欄に手で入力してください。");
      reset();
    } finally {
      setLoading(false);
    }
  };
  const analyzeRef = useRef(handleAnalyze);
  analyzeRef.current = handleAnalyze;

  // 撮る：見つかった四つ角があれば、元の画質のまま切り出してまっすぐに。無ければ真ん中の枠の部分を切る
  const capture = useCallback((quadSmall: Quad | null) => {
    const v = videoRef.current; if (!v || !v.videoWidth) return;
    const L = loopRef.current; if (L.busy) return;
    L.busy = true; L.running = false;
    try {
      const vw = v.videoWidth, vh = v.videoHeight;
      const full = document.createElement("canvas"); full.width = vw; full.height = vh;
      const fg = full.getContext("2d", { willReadFrequently: true })!; fg.drawImage(v, 0, 0, vw, vh);
      let dataUrl: string;
      if (quadSmall) {
        const q = quadSmall.map((p) => ({ x: p.x / L.smallScale, y: p.y / L.smallScale })) as Quad;
        const { w, h } = outputSize(q, 1200);
        const px = warpCard(fg.getImageData(0, 0, vw, vh), q, w, h);
        const out = document.createElement("canvas"); out.width = w; out.height = h;
        out.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(px), w, h), 0, 0);
        dataUrl = out.toDataURL("image/jpeg", 0.85);
      } else {
        const m = coverMap();
        const gq = guideQuad(m.cw, m.ch);
        const sx = (gq[0].x - m.ox) / m.s, sy = (gq[0].y - m.oy) / m.s, sw = (gq[1].x - gq[0].x) / m.s, sh = (gq[3].y - gq[0].y) / m.s;
        const scale = Math.min(1, 1200 / Math.max(sw, sh));
        const out = document.createElement("canvas"); out.width = Math.round(sw * scale); out.height = Math.round(sh * scale);
        out.getContext("2d")!.drawImage(full, Math.max(0, sx), Math.max(0, sy), sw, sh, 0, 0, out.width, out.height);
        dataUrl = out.toDataURL("image/jpeg", 0.85);
      }
      setHint("shot");
      setFlash(true); setTimeout(() => setFlash(false), 180);
      navigator.vibrate?.(30);
      setImgData(dataUrl);
      analyzeRef.current(dataUrl);
    } finally {
      L.busy = false;
    }
  }, []);

  // 名刺を探しつづける
  useEffect(() => {
    if (camera !== "on" || imgData) return;
    const L = loopRef.current;
    L.running = true; L.stable = 0; L.prevQuad = null; L.target = null; L.progress = 0;
    const small = document.createElement("canvas");
    const sg = small.getContext("2d", { willReadFrequently: true })!;
    let raf = 0;
    const tick = (t: number) => {
      if (!L.running) return;
      raf = requestAnimationFrame(tick);
      const v = videoRef.current; if (!v || !v.videoWidth || !boxRef.current) return;
      const m = coverMap();
      const toScreen = (q: Quad) => q.map((p) => ({ x: (p.x / L.smallScale) * m.s + m.ox, y: (p.y / L.smallScale) * m.s + m.oy })) as Quad;
      if (t - L.last >= DETECT_EVERY) {
        L.last = t;
        L.smallScale = DETECT_LONG / Math.max(m.vw, m.vh);
        small.width = Math.round(m.vw * L.smallScale); small.height = Math.round(m.vh * L.smallScale);
        sg.drawImage(v, 0, 0, small.width, small.height);
        const img = sg.getImageData(0, 0, small.width, small.height);
        const d = detectCard({ data: img.data, width: img.width, height: img.height, channels: 4 });
        // 画面に見えている範囲の外にはみ出す名刺は数えない
        const visible = d && toScreen(d.quad).every((p) => p.x >= -4 && p.y >= -4 && p.x <= m.cw + 4 && p.y <= m.ch + 4);
        if (d && visible) {
          const still = L.prevQuad && quadDrift(L.prevQuad, d.quad, small.width, small.height) < STABLE_DRIFT;
          L.stable = still ? L.stable + 1 : 0;
          L.prevQuad = d.quad; L.target = d.quad; L.cover = d.coverage;
        } else {
          L.stable = 0; L.prevQuad = null; L.target = null;
        }
        const big = !!L.target && L.cover >= MIN_COVER;
        L.progress = big ? Math.min(1, L.stable / STABLE_FRAMES) : 0;
        setHint(d && !visible ? "out" : !L.target ? "search" : !big ? "closer" : "hold");
        if (big && autoRef.current && L.stable >= STABLE_FRAMES) { capture(L.target); return; }
      }
      // 表示はなめらかに追いかける
      const target = L.target ? toScreen(L.target) : guideQuad(m.cw, m.ch);
      L.shown = smoothQuad(L.shown, target, 0.35);
      draw(L.shown, !!L.target, L.progress);
    };
    raf = requestAnimationFrame(tick);
    return () => { L.running = false; cancelAnimationFrame(raf); };
  }, [camera, imgData, capture, draw]);

  // 写真から選ぶ（前と同じ）
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    createImageBitmap(file).then((bitmap) => {
      const canvas = document.createElement("canvas");
      const maxW = 1024;
      const scale = Math.min(maxW / bitmap.width, maxW / bitmap.height, 1);
      canvas.width = bitmap.width * scale;
      canvas.height = bitmap.height * scale;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const resized = canvas.toDataURL("image/jpeg", 0.7);
      setImgData(resized);
      handleAnalyze(resized);
    });
    e.target.value = "";
  };

  // 絆リストに保存
  const handleSave = async () => {
    if (!result || !tenantId) return;
    // メールを小文字正規化（大文字違いで別人扱い→重複・配信漏れを防ぐ）
    const normEmail = (result.email || "").trim().toLowerCase();
    const phone = (result.phone || "").trim();
    // メールが無くても電話があれば保存OK（介護の名刺は電話のみが多い）
    if (!normEmail && !phone) {
      alert("メールアドレスか電話番号のどちらかを入力してください。");
      return;
    }
    setSaving(true);
    try {
      // ドキュメントID: メールがあればメール、無ければ電話ベースの一意IDにフォールバック
      const docId = normEmail || `card_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const contactRef = doc(db, "tenants", tenantId, "manual_contacts", docId);
      await setDoc(contactRef, {
        email: normEmail,
        name: result.name || "",
        company: result.company || "",
        phone: phone,
        role: result.title || "",
        source: "business_card_scan",
        updatedAt: new Date(),
      }, { merge: true });
      setSaved(true);
      // 1.5秒後にリセットして次の名刺へ
      setTimeout(() => {
        reset();
        setSaved(false);
      }, 1500);
    } catch (e: any) {
      alert("保存に失敗だっぺ。\n\n" + (e?.message || "不明なエラー"));
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setImgData(null);
    setResult(null);
    setSaved(false);
    setHint("search");
    loopRef.current.shown = null;
  };

  return (
    <div className="min-h-[100dvh] bg-black text-white flex flex-col font-sans">

      {/* ヘッダー */}
      <div className="p-4 flex items-center justify-between z-10 bg-black/80 border-b border-white/10">
        <Link href="/admin/marketing" className="p-2" aria-label="もどる"><ArrowLeft size={24}/></Link>
        <h1 className="text-sm font-bold text-white">名刺スキャン</h1>
        <div className="w-10"></div>
      </div>

      {/* メインエリア */}
      <div className="flex-1 flex items-center justify-center overflow-hidden relative min-h-[60vh]">
        {/* カメラ（撮ったあとも裏で動かしておく＝撮り直しがすぐ） */}
        {camera !== "off" && (
          <div ref={boxRef} className={`absolute inset-0 ${imgData ? "invisible" : ""}`}>
            <video ref={videoRef} playsInline muted autoPlay className="absolute inset-0 w-full h-full object-cover" />
            <canvas ref={overlayRef} className="absolute inset-0 w-full h-full pointer-events-none" />
            {flash && <div className="absolute inset-0 bg-white/80 pointer-events-none" />}
            {camera === "starting" && <div className="absolute inset-0 flex items-center justify-center text-slate-400 text-sm"><Loader2 className="animate-spin mr-2" size={18}/>カメラを準備しています</div>}
            {camera === "on" && !imgData && (
              <>
                <div className="absolute top-4 left-0 right-0 flex justify-center pointer-events-none">
                  <div className={`px-4 py-2 rounded-full text-sm font-bold backdrop-blur ${hint === "hold" ? "bg-emerald-500/85" : hint === "closer" || hint === "out" ? "bg-amber-500/85" : "bg-black/60"}`}>{HINT_TEXT[hint]}</div>
                </div>
                <div className="absolute bottom-0 left-0 right-0 pb-8 pt-16 bg-gradient-to-t from-black/80 to-transparent">
                  <p className="text-center text-[11px] text-slate-300 mb-4">暗い色の机の上に置くと、名刺の角を見つけやすくなります</p>
                  <div className="flex items-center justify-around px-6">
                    <button onClick={() => fileInputRef.current?.click()} className="w-14 h-14 rounded-full bg-white/15 flex flex-col items-center justify-center text-[10px] gap-0.5" aria-label="写真から選ぶ">
                      <ImagePlus size={20}/>写真
                    </button>
                    <button onClick={() => capture(loopRef.current.target)} className="w-20 h-20 bg-white rounded-full border-8 border-slate-700 flex items-center justify-center active:scale-90 transition-all shadow-xl" aria-label="撮る">
                      <Camera size={30} className="text-black" />
                    </button>
                    <button onClick={() => setAuto((a) => !a)} className={`w-14 h-14 rounded-full flex flex-col items-center justify-center text-[10px] gap-0.5 ${auto ? "bg-cyan-500/30 text-cyan-200" : "bg-white/15 text-slate-300"}`} aria-pressed={auto} aria-label="自動で撮る">
                      {auto ? <Zap size={20}/> : <ZapOff size={20}/>}{auto ? "自動" : "手動"}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* カメラが使えないとき：前と同じ「撮る／選ぶ」 */}
        {camera === "off" && !imgData && (
          <div className="flex flex-col items-center gap-6 p-8">
            <div className="w-[280px] aspect-[1.6/1] border-2 border-dashed border-indigo-500/50 rounded-2xl flex items-center justify-center bg-slate-900/50">
              <div className="text-center">
                <Camera size={48} className="text-indigo-400 mx-auto mb-3" />
                <p className="text-sm text-slate-400">名刺を撮影してください</p>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 text-center leading-relaxed max-w-[280px]">
              ① 明るい場所で　② 名刺を枠いっぱいに　③ 影が入らないように
            </p>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="w-20 h-20 bg-white rounded-full border-8 border-slate-800 flex items-center justify-center active:scale-90 transition-all shadow-xl"
            >
              <Camera size={32} className="text-black" />
            </button>
            <p className="text-xs text-slate-500 text-center">タップでカメラ起動<br/><span className="text-[11px]">（カメラの使用を許可すると、名刺を自動で見つけて撮れます）</span></p>
          </div>
        )}
        <input ref={fileInputRef} type="file" accept="image/*" capture={camera === "off" ? "environment" : undefined} onChange={handleFileChange} className="hidden" />

        {imgData && (
          <div className="relative w-full h-full flex flex-col items-center justify-center bg-slate-900 p-6 z-10">
            <img src={imgData} className={`w-full max-w-sm rounded-lg shadow-2xl transition-all ${loading ? 'opacity-50' : 'opacity-100'}`} alt="撮った名刺" />
            {loading && (
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <div className="w-full max-w-sm h-[2px] bg-cyan-400 shadow-[0_0_15px_#22d3ee] animate-[scan_1.5s_infinite] absolute"></div>
                <p className="mt-40 text-cyan-400 font-bold animate-pulse">名刺を読んでいます…</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 操作パネル（結果表示） */}
      {imgData && result && !saved && (
        <div className="p-6 bg-black border-t border-white/10">
          <div className="bg-slate-900 p-6 rounded-3xl border border-indigo-500/30 text-left space-y-4 animate-in zoom-in">
            <div className="flex items-center gap-3 border-b border-white/5 pb-2">
              <UserCircle size={18} className="text-indigo-400"/>
              <input value={result.name} onChange={e=>setResult({...result, name:e.target.value})} className="bg-transparent text-white font-bold w-full outline-none" placeholder="名前" />
            </div>
            <div className="flex items-center gap-3 border-b border-white/5 pb-2 text-sm text-slate-300">
              <Building2 size={16}/>
              <input value={result.company} onChange={e=>setResult({...result, company:e.target.value})} className="bg-transparent w-full outline-none" placeholder="会社名" />
            </div>
            <div className="flex items-center gap-3 border-b border-white/5 pb-2 text-sm text-slate-300">
              <Tag size={16}/>
              <input value={result.title || ""} onChange={e=>setResult({...result, title:e.target.value})} className="bg-transparent w-full outline-none" placeholder="役職" />
            </div>
            <div className="flex items-center gap-3 border-b border-white/5 pb-2 text-xs text-slate-400">
              <Mail size={16}/>
              <input value={result.email} onChange={e=>setResult({...result, email:e.target.value})} className="bg-transparent w-full outline-none" placeholder="メールアドレス" />
            </div>
            <div className="flex items-center gap-3 border-b border-white/5 pb-2 text-xs text-slate-400">
              <Phone size={16}/>
              <input value={result.phone || ""} onChange={e=>setResult({...result, phone:e.target.value})} className="bg-transparent w-full outline-none" placeholder="電話番号" />
            </div>
            <div className="flex gap-2">
              <button onClick={reset} className="flex-1 py-3 bg-slate-800 rounded-xl font-bold">撮り直す</button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="flex-[2] py-3 bg-indigo-600 hover:bg-indigo-500 rounded-xl font-black shadow-lg flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {saving ? <Loader2 size={18} className="animate-spin"/> : <CheckCircle2 size={18}/>}
                {saving ? "保存中..." : "絆リストに保存"}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 text-center mt-1">メールが無くても、電話番号だけで絆リストに残せます</p>
          </div>
        </div>
      )}

      {/* 保存完了 */}
      {saved && (
        <div className="p-6 bg-black border-t border-white/10 text-center">
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-3xl p-8 animate-in zoom-in">
            <CheckCircle2 size={48} className="text-emerald-400 mx-auto mb-3"/>
            <p className="text-emerald-400 font-black text-lg">保存完了！</p>
            <p className="text-slate-400 text-xs mt-2">次の名刺を準備してください...</p>
          </div>
        </div>
      )}

      <style jsx>{`
        @keyframes scan { 0%, 100% { top: 25%; } 50% { top: 70%; } }
      `}</style>
    </div>
  );
}
