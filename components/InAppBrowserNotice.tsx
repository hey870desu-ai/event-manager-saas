// 📂 components/InAppBrowserNotice.tsx
// 📝 役割：アプリの中のブラウザで Google のボタンを押したときの案内（2026-12-03 塙さん）
//   LINE は「Safari・Chrome で開く」でそのまま開き直せる。ほかのアプリは URL をコピーするか、右上のメニューから開いてもらう
"use client";

import { useState } from "react";
import { InAppKind, inAppName, openInExternalBrowser } from "@/lib/in-app-browser";

const box: React.CSSProperties = { marginTop: 12, padding: "12px 14px", borderRadius: 4, border: "1px solid #f5c26b", background: "#fff8e6", color: "#5c3d00", fontSize: 14, lineHeight: 1.7, textAlign: "left" };
const btn: React.CSSProperties = { display: "inline-block", marginTop: 8, marginRight: 8, padding: "8px 14px", borderRadius: 4, border: "1px solid #c98a00", background: "#fff", color: "#5c3d00", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "inherit", textDecoration: "none" };

export default function InAppBrowserNotice({ kind, hint }: { kind: InAppKind; hint?: string }) {
  const [copied, setCopied] = useState(false);
  const href = typeof window !== "undefined" ? window.location.href : "";
  const copy = async () => {
    try { await navigator.clipboard.writeText(href); setCopied(true); } catch { window.prompt("このURLをコピーしてください", href); }
  };
  return (
    <div style={box} role="alert">
      <div>{inAppName(kind)} の中では、Google での登録・ログインができません。Safari か Chrome で開いてください。</div>
      <div>
        <button type="button" style={btn} onClick={() => openInExternalBrowser(href)}>Safari・Chrome で開く</button>
        <button type="button" style={btn} onClick={copy}>{copied ? "コピーしました" : "URLをコピー"}</button>
      </div>
      <div style={{ marginTop: 8 }}>開かないときは、メニューの「ブラウザで開く」を押すか、コピーした URL を Safari に貼ってください。</div>
      {hint && <div style={{ marginTop: 8 }}>{hint}</div>}
    </div>
  );
}
