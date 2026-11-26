"use client";

import { StatePanel } from "@/components/state-panel";
import { useI18n } from "@/lib/i18n/client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { tx } = useI18n();
  return (
    <div className="stack">
      <StatePanel
        title={tx("Có lỗi khi hiển thị trang", "Unable to display this page")}
        message={tx(
          "Vui lòng thử lại. Nếu lỗi tiếp diễn, kiểm tra API Gateway và cấu hình môi trường.",
          "Please try again. If the error persists, verify API Gateway and environment settings.",
        )}
      />
      <button className="button" onClick={reset} type="button">
        {tx("Thử lại", "Retry")}
      </button>
    </div>
  );
}
