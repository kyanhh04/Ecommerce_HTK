"use client";

import { StatePanel } from "@/components/state-panel";
import { useI18n } from "@/lib/i18n/client";

export default function Loading() {
  const { tx } = useI18n();
  return (
    <StatePanel
      title={tx("Đang tải…", "Loading…")}
      message={tx("Vui lòng đợi trong giây lát.", "Please wait a moment.")}
    />
  );
}
