// 📂 components/PageViewCounter.tsx
// 📝 役割：申込フォームだけのページ（サーバーで作るページ）で、見た数を数えるための小さな部品（lib/page-view.ts）
"use client";

import { useEffect } from "react";
import { countPageView } from "@/lib/page-view";

export default function PageViewCounter({ eventId }: { eventId: string }) {
  useEffect(() => { countPageView(eventId); }, [eventId]);
  return null;
}
