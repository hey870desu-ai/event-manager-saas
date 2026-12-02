// 📂 components/RichText.tsx
// 📝 役割：告知ページで説明文を出す。飾り（events.contentRich）があれば掃除してから出し、無ければ今までどおり文字だけ（2026-12-02）
//   飾りの見た目（.k-hl-y など）は app/globals.css
import { sanitizeRich } from "@/lib/rich-text";

export default function RichText({ event }: { event: any }) {
  const rich = event?.contentRich ? sanitizeRich(event.contentRich) : "";
  if (rich) return <div className="kz-rich" style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: rich }} />;
  return <div className="kz-rich" style={{ display: "contents" }}>{event?.content}</div>;
}
