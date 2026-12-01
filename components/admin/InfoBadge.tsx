// 📂 components/admin/InfoBadge.tsx
// 📝 役割：管理画面の「Information」ボタンに、まだ見ていないお知らせがあるときだけ赤い印を出す（2026-12-01 塙さん）
//   いちばん新しいお知らせ1件だけを読む（announcements は全管理者が読める・firestore.rules）
"use client";

import { useEffect, useState } from "react";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { isInfoUnseen, toMs } from "@/lib/info-seen";

export default function InfoBadge({ email }: { email?: string | null }) {
  const [latest, setLatest] = useState<number | null>(null);
  const [, tick] = useState(0);

  useEffect(() => {
    if (!email) return;
    let alive = true;
    getDocs(query(collection(db, "announcements"), orderBy("createdAt", "desc"), limit(1)))
      .then((s) => { if (alive) setLatest(s.empty ? null : toMs(s.docs[0].data().createdAt)); })
      .catch(() => {});
    const onSeen = () => tick((n) => n + 1);
    window.addEventListener("bantaro-info-seen", onSeen);
    return () => { alive = false; window.removeEventListener("bantaro-info-seen", onSeen); };
  }, [email]);

  if (!email || !isInfoUnseen(email, latest)) return null;
  return (
    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold leading-[18px] text-center shadow ring-2 ring-white" aria-label="新しいお知らせがあります">
      NEW
    </span>
  );
}
