// 📂 app/admin/layout.tsx
// 📝 役割：管理画面のすべてのページの右下に「使い方を聞く」を出す（ログインの画面とログイン前は出さない＝GuideBot の中で判断）
import type { ReactNode } from "react";
import GuideBot from "@/components/admin/GuideBot";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <GuideBot />
    </>
  );
}
