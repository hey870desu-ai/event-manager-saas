// 📂 components/FontScope.tsx
// 📝 役割：告知ページの字（見出し events.fontHeading・本文 events.fontBody）をテンプレートの上から当てる（2026-12-02 塙さん）
//   「テンプレートのまま」なら何もしない。Google の字は選んだものだけ読み込む（メイリオは端末の字なので読み込まない）
import React from "react";
import { fontOf } from "@/lib/rich-text";

export default function FontScope({ event, children }: { event: any; children: React.ReactNode }) {
  const h = fontOf(event?.fontHeading);
  const b0 = fontOf(event?.fontBody);
  const b = b0 && !b0.headOnly ? b0 : undefined;
  if (!h && !b) return <>{children}</>;
  const fams = Array.from(new Set([h?.google, b?.google].filter(Boolean)));
  const css = [
    // 本文の字は、説明文と段落・表・入力欄だけ（時刻や英字の飾り文字はテンプレートの字のまま）
    b ? `.kzf-b .kz-rich, .kzf-b .kz-rich *, .kzf-b p, .kzf-b li, .kzf-b dd, .kzf-b dt, .kzf-b td, .kzf-b label, .kzf-b input, .kzf-b textarea, .kzf-b select { font-family: ${b.css} !important; }` : "",
    h ? `.kzf-h h1, .kzf-h h1 *, .kzf-h h2, .kzf-h h2 *, .kzf-h h3, .kzf-h h3 * { font-family: ${h.css} !important; }` : "",
  ].join("\n");
  return (
    <div className={`${b ? "kzf-b" : ""} ${h ? "kzf-h" : ""}`}>
      {fams.length > 0 && <link rel="stylesheet" href={`https://fonts.googleapis.com/css2?${fams.map((f) => `family=${f}`).join("&")}&display=swap`} />}
      <style>{css}</style>
      {children}
    </div>
  );
}
