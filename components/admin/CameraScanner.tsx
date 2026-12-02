// 📂 components/admin/CameraScanner.tsx
// 📝 役割：QR受付を、スマホ・タブレットのカメラで読む画面（2026-12-02 塙さん「QRコードをスマホやタブレットで読み込み受付をできるように」）
//   受講票の QR（申込の番号）を枠に映すと、受付の処理（app/admin/scan/page.tsx の processCheckIn）を呼び、
//   緑（受付した）・黄（受付済み）・赤（受付できない）で大きく出す。音とバイブでも知らせ、2秒でカメラに戻る
//   読み取りは、ブラウザの BarcodeDetector があればそれを、無ければ jsQR（iPhone・iPad の Safari など）を使う
//   StaffLinkModal：受付の係が自分のスマホで受付の画面を開く QR と URL（管理者として登録してある方だけ入れる）
"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { X, Flashlight, SwitchCamera, Copy, Check } from "lucide-react";
import { qrImageUrl } from "@/lib/survey-qr";

export type ScanOutcome = {
  type: "success" | "already" | "error" | "not_found";
  name: string;
  company?: string;
  role?: string;
  message: string;
  detail?: string;   // 「13:02 に受付」など
  tags?: string[];   // チケット・懇親会など
  pay?: string;      // 「払い済み」「当日 ¥3,000 をいただく」
};

// 音：カメラのボタンを押したときに用意する（iPhone はさわった時でないと音が出せない）
let audioCtx: AudioContext | null = null;
export function primeScanAudio() {
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    audioCtx = audioCtx || new AC();
    audioCtx?.resume?.();
  } catch { /* 音が出せなくても受付はできる */ }
}
function beep(kind: ScanOutcome["type"]) {
  try {
    const ctx = audioCtx;
    if (ctx) {
      const notes = kind === "success" ? [1320] : kind === "already" ? [660, 660] : [220];
      notes.forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.value = f; o.type = kind === "success" ? "sine" : "square";
        o.connect(g); g.connect(ctx.destination);
        const t = ctx.currentTime + i * 0.18;
        g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + (kind === "success" ? 0.18 : 0.3));
        o.start(t); o.stop(t + 0.32);
      });
    }
  } catch { /* 音なし */ }
  try { navigator.vibrate?.(kind === "success" ? 80 : [120, 80, 120]); } catch { /* バイブなし */ }
}

const RESULT_STYLE: Record<ScanOutcome["type"], { bg: string; fg: string; icon: string }> = {
  success: { bg: "bg-emerald-500", fg: "text-white", icon: "✓" },
  already: { bg: "bg-amber-400", fg: "text-amber-950", icon: "!" },
  error: { bg: "bg-red-500", fg: "text-white", icon: "✕" },
  not_found: { bg: "bg-red-500", fg: "text-white", icon: "✕" },
};

export default function CameraScanner({ eventTitle, counter, onCode, onClose }: {
  eventTitle: string;
  counter: string;
  onCode: (code: string) => Promise<ScanOutcome | null>;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const busyRef = useRef(false);
  const lastRef = useRef({ text: "", at: 0 });
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  const [phase, setPhase] = useState<"starting" | "scan" | "denied" | "nocamera">("starting");
  const [result, setResult] = useState<ScanOutcome | null>(null);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [torchOk, setTorchOk] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [multiCam, setMultiCam] = useState(false);

  // カメラを開く（向きを変えたら開き直す）
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setPhase("nocamera"); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } } });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        const v = videoRef.current;
        if (v) { v.srcObject = stream; await v.play().catch(() => {}); }
        const track = stream.getVideoTracks()[0];
        const caps: any = (track as any)?.getCapabilities?.() || {};
        setTorchOk(!!caps.torch);
        setTorchOn(false);
        navigator.mediaDevices.enumerateDevices?.().then((ds) => setMultiCam(ds.filter((d) => d.kind === "videoinput").length > 1)).catch(() => {});
        setPhase("scan");
      } catch (e: any) {
        if (cancelled) return;
        setPhase(e?.name === "NotAllowedError" || e?.name === "SecurityError" ? "denied" : "nocamera");
      }
    })();
    return () => { cancelled = true; streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; };
  }, [facing]);

  // 画面が消えないように（使えるときだけ）
  useEffect(() => {
    let lock: any = null;
    (navigator as any).wakeLock?.request?.("screen").then((l: any) => { lock = l; }).catch(() => {});
    return () => { lock?.release?.().catch?.(() => {}); };
  }, []);

  useEffect(() => () => { if (resumeTimer.current) clearTimeout(resumeTimer.current); }, []);

  const backToCamera = useCallback(() => {
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
    setResult(null);
    busyRef.current = false;
  }, []);

  const handleText = useCallback(async (text: string) => {
    const now = Date.now();
    // 同じ受講票を映したままのときは、続けて読まない（3秒あける）
    if (text === lastRef.current.text && now - lastRef.current.at < 3000) return;
    busyRef.current = true;
    lastRef.current = { text, at: now };
    const r = await onCodeRef.current(text);
    if (!r) { busyRef.current = false; return; }
    setResult(r);
    beep(r.type);
    resumeTimer.current = setTimeout(() => { lastRef.current.at = Date.now(); backToCamera(); }, r.type === "success" ? 2000 : 3000);
  }, [backToCamera]);

  // 読み取りのくり返し（約6回/秒）
  useEffect(() => {
    if (phase !== "scan") return;
    let stop = false;
    let detector: any = null;
    let jsQR: any = null;
    (async () => {
      try {
        const BD = (window as any).BarcodeDetector;
        if (BD && (await BD.getSupportedFormats?.())?.includes("qr_code")) detector = new BD({ formats: ["qr_code"] });
      } catch { detector = null; }
      if (!detector) jsQR = (await import("jsqr")).default;
      const tick = async () => {
        if (stop) return;
        const v = videoRef.current;
        if (!busyRef.current && v && v.readyState >= 2 && v.videoWidth) {
          try {
            let text = "";
            if (detector) {
              const codes = await detector.detect(v);
              text = codes?.[0]?.rawValue || "";
            } else if (jsQR) {
              const scale = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
              const w = Math.round(v.videoWidth * scale), h = Math.round(v.videoHeight * scale);
              const c = canvasRef.current || (canvasRef.current = document.createElement("canvas"));
              c.width = w; c.height = h;
              const g = c.getContext("2d", { willReadFrequently: true });
              if (g) {
                g.drawImage(v, 0, 0, w, h);
                const img = g.getImageData(0, 0, w, h);
                text = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" })?.data || "";
              }
            }
            if (text && !stop) await handleText(text);
          } catch { /* 次のコマで読み直す */ }
        }
        if (!stop) setTimeout(tick, 160);
      };
      tick();
    })();
    return () => { stop = true; };
  }, [phase, handleText]);

  const toggleTorch = async () => {
    const track: any = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try { await track.applyConstraints({ advanced: [{ torch: !torchOn }] }); setTorchOn(!torchOn); } catch { setTorchOk(false); }
  };

  const st = result ? RESULT_STYLE[result.type] : null;

  return (
    <div className="fixed inset-0 z-[220] bg-black text-white flex flex-col" role="dialog" aria-modal="true" aria-label="カメラで受付">
      <video ref={videoRef} playsInline muted autoPlay className={`absolute inset-0 w-full h-full object-cover ${facing === "user" ? "-scale-x-100" : ""}`} />

      {/* 上：閉じる・イベント名・受付の数 */}
      <div className="relative z-10 flex items-center justify-between gap-3 bg-gradient-to-b from-black/70 to-transparent" style={{ padding: "calc(env(safe-area-inset-top, 0px) + 12px) max(16px, env(safe-area-inset-right, 0px)) 24px max(16px, env(safe-area-inset-left, 0px))" }}>
        <button type="button" onClick={onClose} className="flex items-center gap-1 rounded-md bg-black/40 px-3 py-2 text-sm"><X size={18} />閉じる</button>
        <p className="min-w-0 flex-1 truncate text-center text-xs text-white/80">{eventTitle}</p>
        <span className="rounded-md bg-black/40 px-3 py-2 text-sm tabular-nums">{counter}</span>
      </div>

      {/* 枠（四つ角だけ） */}
      {phase === "scan" && !result && (
        <div className="pointer-events-none absolute left-1/2 top-[46%] z-10 aspect-square w-[68vmin] max-w-[340px] -translate-x-1/2 -translate-y-1/2">
          <span className="absolute left-0 top-0 h-9 w-9 border-l-4 border-t-4 border-white rounded-tl" />
          <span className="absolute right-0 top-0 h-9 w-9 border-r-4 border-t-4 border-white rounded-tr" />
          <span className="absolute bottom-0 left-0 h-9 w-9 border-b-4 border-l-4 border-white rounded-bl" />
          <span className="absolute bottom-0 right-0 h-9 w-9 border-b-4 border-r-4 border-white rounded-br" />
        </div>
      )}

      {phase === "starting" && <p className="relative z-10 m-auto text-sm text-white/80">カメラを起動しています…</p>}
      {(phase === "denied" || phase === "nocamera") && (
        <div className="relative z-10 m-auto max-w-sm px-6 text-center text-sm leading-relaxed">
          <p className="mb-2 text-base font-bold">{phase === "denied" ? "カメラが使えません" : "カメラが見つかりません"}</p>
          <p className="text-white/80">{phase === "denied" ? "ブラウザの設定で、このページのカメラを「許可」にしてから、もう一度開いてください。" : "この端末ではカメラが使えません。バーコードリーダーか、IDの入力で受付してください。"}</p>
          <button type="button" onClick={onClose} className="mt-5 rounded-md bg-white px-5 py-2.5 font-bold text-slate-900">受付の画面に戻る</button>
        </div>
      )}

      {/* 下：案内・ライト・カメラ切替 */}
      {phase === "scan" && !result && (
        <div className="relative z-10 mt-auto flex flex-col items-center gap-3 bg-gradient-to-t from-black/75 to-transparent text-center" style={{ padding: "32px max(16px, env(safe-area-inset-right, 0px)) calc(env(safe-area-inset-bottom, 0px) + 20px) max(16px, env(safe-area-inset-left, 0px))" }}>
          <p className="text-sm">受講票のQRを枠に入れてください</p>
          <div className="flex gap-2">
            {torchOk && <button type="button" onClick={toggleTorch} className={`flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs ${torchOn ? "border-white bg-white text-slate-900" : "border-white/40"}`}><Flashlight size={14} />ライト</button>}
            {multiCam && <button type="button" onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))} className="flex items-center gap-1.5 rounded-md border border-white/40 px-3 py-2 text-xs"><SwitchCamera size={14} />カメラ切替</button>}
          </div>
        </div>
      )}

      {/* 読んだ結果（押すとすぐカメラに戻る） */}
      {result && st && (
        <button type="button" onClick={backToCamera} className={`absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 px-6 text-center ${st.bg} ${st.fg}`} aria-live="assertive">
          <span className="mb-1 flex h-20 w-20 items-center justify-center rounded-full bg-white/25 text-4xl font-black">{st.icon}</span>
          <span className="text-lg font-bold">{result.message}</span>
          {result.name && <span className="text-3xl font-black leading-tight">{result.name} さん</span>}
          {(result.company || result.role) && <span className="text-sm opacity-90">{result.company}{result.company && result.role ? " / " : ""}{result.role}</span>}
          {result.detail && <span className="text-sm opacity-90">{result.detail}</span>}
          {(result.tags?.length || result.pay) && (
            <span className="mt-1 flex flex-wrap justify-center gap-1.5">
              {result.tags?.map((t, i) => <span key={i} className="rounded bg-white/25 px-2.5 py-1 text-xs font-bold">{t}</span>)}
              {result.pay && <span className={`rounded px-2.5 py-1 text-xs font-bold ${/^(当日|未払い)/.test(result.pay) ? "bg-white text-emerald-700" : "bg-white/25"}`}>{result.pay}</span>}
            </span>
          )}
          <span className="mt-4 text-xs opacity-80">{result.type === "success" ? "2秒でカメラに戻ります" : "押すとカメラに戻ります"}</span>
        </button>
      )}
    </div>
  );
}

// 係のスマホで開く：受付の画面（このイベントを選んだ状態）の QR と URL
export function StaffLinkModal({ eventId, eventTitle, onClose }: { eventId: string; eventTitle: string; onClose: () => void }) {
  const url = typeof window !== "undefined" ? `${window.location.origin}/admin/scan?event=${encodeURIComponent(eventId)}` : "";
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* 手で選んでもらう */ }
  };
  return (
    <div className="fixed inset-0 z-[220] flex items-center justify-center bg-black/70 p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label="係のスマホで開く">
      <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-[#151926] p-5 text-white" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-bold">係のスマホで開く</h2>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white" aria-label="閉じる"><X size={18} /></button>
        </div>
        <p className="mb-4 truncate text-xs text-slate-400">{eventTitle}</p>
        <div className="mx-auto mb-4 w-48 rounded-lg bg-white p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrImageUrl(url, 360)} alt="受付の画面を開くQRコード" width={180} height={180} className="block h-auto w-full" />
        </div>
        <p className="mb-2 select-all break-all rounded-md bg-[#0B0D17] px-3 py-2 text-[11px] text-slate-300">{url}</p>
        <button type="button" onClick={copy} className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2.5 text-sm font-bold hover:bg-indigo-500">{copied ? <><Check size={16} />コピーしました</> : <><Copy size={16} />URLをコピー</>}</button>
        <p className="mt-3 text-[11px] leading-relaxed text-slate-400">係の方がスマホのカメラでこのQRを読むと、受付の画面が開きます。使えるのは、絆太郎の管理者として登録してある方だけです。</p>
      </div>
    </div>
  );
}
