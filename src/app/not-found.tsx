"use client";

import Link from "next/link";
import { PageIntro } from "@/components/page-intro";
import { StatePanel } from "@/components/state-panel";
import { useI18n } from "@/lib/i18n/client";

export default function NotFound() {
  const { tx } = useI18n();
  return (
    <>
      <PageIntro
        eyebrow="404"
        title={tx("Không tìm thấy trang", "Page not found")}
        description={tx(
          "Đường dẫn bạn truy cập không tồn tại hoặc đã thay đổi.",
          "The requested path does not exist or has moved.",
        )}
      />
      <StatePanel
        title={tx("Kiểm tra lại đường dẫn", "Check the URL")}
        message={tx(
          "Vui lòng quay lại trang chủ hoặc danh sách sản phẩm.",
          "Please return to the home page or product catalog.",
        )}
      />
      <div className="action-row">
        <Link href="/">{tx("Về trang đầu", "Back to home")}</Link>
      </div>
    </>
  );
}
