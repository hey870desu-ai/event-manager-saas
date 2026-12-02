"use client";

import React, { useEffect, useRef } from "react";
import { countPageView } from "@/lib/page-view";
import FontScope from "@/components/FontScope";
import { db } from "@/lib/firebase"; 

// 3つのデザインをすべて読み込みます
import TechLayout from "@/components/templates/TechLayout";
import CorporateLayout from "@/components/templates/CorporateLayout"; 
import PopLayout from "@/components/templates/PopLayout"; // 👈 これを追加！
import MimosaLayout from "@/components/templates/MimosaLayout";
import ChameleonLayout from "@/components/templates/ChameleonLayout";
import LPLayout from "@/components/templates/LPLayout";
import MedicalLayout from "@/components/templates/MedicalLayout";
import NatureLayout from "@/components/templates/NatureLayout";
import ClaudeCodeLayout from "@/components/templates/ClaudeCodeLayout";
import ExecutiveLayout from "@/components/templates/ExecutiveLayout";
import EditorialLayout from "@/components/templates/EditorialLayout";
// ジャンル別（2026-12-02）：音楽ライブ・発表会・マルシェ・スポーツ
import LiveLayout from "@/components/templates/LiveLayout";
import RecitalLayout from "@/components/templates/RecitalLayout";
import MarcheLayout from "@/components/templates/MarcheLayout";
import SportLayout from "@/components/templates/SportLayout";

// 親からデータをもらうための型定義
type Props = {
  event: any;
  tenant: any;
  eventId: string;
  tenantId: string;
};

// 字（フォント）の選択をテンプレートの上から当てる（components/FontScope.tsx・2026-12-02）
export default function EventClient(props: Props) {
  // 暗いテンプレートでは、蛍光ペンを「はっきりした下地に濃い字」にする（app/globals.css の .kz-dark）
  const dark = ["dark", "claude", "executive", "live"].includes(props.event?.theme || "dark");
  return <div className={dark ? "kz-dark" : undefined}><FontScope event={props.event}><EventClientInner {...props} /></FontScope></div>;
}

function EventClientInner({ event, tenant, eventId, tenantId }: Props) {
  const processed = useRef(false);

  // 1. PVカウント (データを受け取った時点で実行)
  useEffect(() => {
    const countView = async () => {
      // 2重カウント防止 & データがある時だけ実行
      if (!event || processed.current) return;
      processed.current = true;
      
      // 同じ端末から同じ日は1回・管理者が開いた分は数えない（lib/page-view.ts・2026-12-02）
      countPageView(eventId);
    };
    countView();
  }, [eventId, event]);

  // データがない場合のガード
  if (!event) return <div className="min-h-screen bg-[#0B0D17] text-slate-500 flex items-center justify-center">イベントが見つかりません</div>;

  // 2. テーマによる振り分け
  const theme = event.theme || "dark"; 

  // ★ポップ（Pop）テーマ
  if (theme === "pop") {
    return <PopLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;
  }

  // ★追加：カメレオンテーマ（画像から自動配色）
  if (theme === "chameleon") {
    return <ChameleonLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;
  }

  // ★追加：ミモザテーマ
  if (theme === "mimosa") {
    return <MimosaLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;
  }

  // ★ビジネス（Corporate）テーマ
  if (theme === "corporate") {
    return <CorporateLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;
  }
  
  // ★LP型テーマ
  if (theme === "lp") {
    return <LPLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;
  }

  // ★医療・福祉テーマ
  if (theme === "medical") {
    return <MedicalLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;
  }

  // ★ナチュラルテーマ
  if (theme === "nature") {
    return <NatureLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;
  }

  // ★Claude Code テーマ（ターミナル風 / ダーク+オレンジ）
  if (theme === "claude") {
    return <ClaudeCodeLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;
  }

  // ★Executive テーマ（黒+ゴールド / コンサル・経営者塾）
  if (theme === "executive") {
    return <ExecutiveLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;
  }

  // ★Editorial テーマ（雑誌風 / 洗練ビジネス）
  if (theme === "editorial") {
    return <EditorialLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;
  }

  // ★ジャンル別（2026-12-02）
  if (theme === "live") return <LiveLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;
  if (theme === "recital") return <RecitalLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;
  if (theme === "marche") return <MarcheLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;
  if (theme === "sport") return <SportLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;

  // ★デフォルト（Tech / Dark）
  return <TechLayout event={event} tenant={tenant} eventId={eventId} tenantId={tenantId} />;
}