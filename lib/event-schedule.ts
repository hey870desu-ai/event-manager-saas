// 📂 lib/event-schedule.ts
// 📝 役割：「日程は申込のあとに決める」イベント（個別の相談・面談など）の決まり（2026-12-01 塙さん「日程はその都度決めて対応したい」）
//   チェックを入れると scheduleLater: true。日付は内部で SCHEDULE_LATER_DATE（2099-12-31）にしておく
//   （一覧の並び・受付の自動終了・検索の情報などが日付を前提にしているため。画面とメールでは日付の代わりに SCHEDULE_LATER_TEXT を出す）

export const SCHEDULE_LATER_DATE = "2099-12-31";
export const SCHEDULE_LATER_TEXT = "お申し込みのあと、ご都合をうかがって決めます";
export const SCHEDULE_LATER_SHORT = "日程は個別に調整";

export const isScheduleLater = (e: unknown) => !!e && typeof e === "object" && (e as { scheduleLater?: unknown }).scheduleLater === true;
