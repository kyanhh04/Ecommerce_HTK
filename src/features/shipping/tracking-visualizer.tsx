/*
 * Copyright (c) 2026 MyCompany LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

"use client";

import React from "react";
import type { SupportedLocale } from "@/lib/i18n/client";
import {
  getShipmentStatusLabel,
  type ShipmentEventItem,
  type ShipmentStatus,
  type ShipmentView,
} from "./shipping-client";

interface TrackingVisualizerProps {
  shipment: ShipmentView;
  events: ShipmentEventItem[];
  locale?: SupportedLocale;
  onRefresh?: () => void;
  refreshing?: boolean;
  livePolling?: boolean;
}

interface StepDef {
  key: string;
  labelVi: string;
  labelEn: string;
}

const MAIN_STEPS: StepDef[] = [
  { key: "READY", labelVi: "Đơn đã xác nhận", labelEn: "Confirmed" },
  { key: "PICKED", labelVi: "Đã lấy hàng", labelEn: "Picked up" },
  { key: "IN_TRANSIT", labelVi: "Đang trung chuyển", labelEn: "In transit" },
  { key: "DELIVERING", labelVi: "Đang giao", labelEn: "Delivering" },
  { key: "DELIVERED", labelVi: "Giao thành công", labelEn: "Delivered" },
];

const STATUS_STAGE_INDEX: Record<ShipmentStatus, number> = {
  READY: 0,
  PICKING: 0,
  PICKED: 1,
  IN_TRANSIT: 2,
  DELIVERING: 3,
  DELIVERED: 4,
  DELIVERY_FAILED: 3,
  RETURNING: 2,
  RETURNED: 4,
  CANCELLED: 0,
};

function formatDateTime(iso?: string, locale: SupportedLocale = "vi"): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatEtaDate(iso?: string, locale: SupportedLocale = "vi"): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(locale === "en" ? "en-US" : "vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function getStatusAccent(status: ShipmentStatus): {
  dot: string;
  bg: string;
  border: string;
  text: string;
} {
  if (status === "DELIVERED") {
    return {
      dot: "#16a34a",
      bg: "#f0fdf4",
      border: "#bbf7d0",
      text: "#15803d",
    };
  }
  if (status === "DELIVERY_FAILED" || status === "RETURNING") {
    return {
      dot: "#d97706",
      bg: "#fffbeb",
      border: "#fde68a",
      text: "#b45309",
    };
  }
  if (status === "RETURNED" || status === "CANCELLED") {
    return {
      dot: "#dc2626",
      bg: "#fef2f2",
      border: "#fecaca",
      text: "#b91c1c",
    };
  }
  return {
    dot: "#0d9488",
    bg: "#f0fdfa",
    border: "#99f6e4",
    text: "#0f766e",
  };
}

export function TrackingVisualizer({
  shipment,
  events,
  locale = "vi",
  onRefresh,
  refreshing = false,
  livePolling = false,
}: TrackingVisualizerProps) {
  const isEn = locale === "en";
  const tx = (vi: string, en: string) => (isEn ? en : vi);

  const stageIndex = STATUS_STAGE_INDEX[shipment.status] ?? 0;
  const isException =
    shipment.status === "DELIVERY_FAILED" ||
    shipment.status === "RETURNING" ||
    shipment.status === "RETURNED" ||
    shipment.status === "CANCELLED";
  const isFinal =
    shipment.status === "DELIVERED" ||
    shipment.status === "RETURNED" ||
    shipment.status === "CANCELLED";
  const progress = Math.max(0, Math.min(100, shipment.progressPercent ?? 15));
  const accent = getStatusAccent(shipment.status);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Route & ETA Card */}
      <div
        style={{
          padding: "14px 16px",
          borderRadius: 10,
          background: isException ? accent.bg : "#f8fafc",
          border: `1px solid ${isException ? accent.border : "#e2e8f0"}`,
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 8,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span
              style={{
                padding: "3px 10px",
                borderRadius: 999,
                background: accent.bg,
                border: `1px solid ${accent.border}`,
                color: accent.text,
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              {getShipmentStatusLabel(shipment.status, locale)}
            </span>
            {shipment.estimatedDeliveryAt && !isFinal && (
              <span style={{ fontSize: 12.5, color: "#334155" }}>
                {tx("Dự kiến giao:", "ETA:")}{" "}
                <strong>{formatEtaDate(shipment.estimatedDeliveryAt, locale)}</strong>
              </span>
            )}
            {livePolling && !isFinal && (
              <span
                style={{
                  fontSize: 11.5,
                  color: "#0f766e",
                  background: "#ccfbf1",
                  padding: "2px 8px",
                  borderRadius: 999,
                }}
              >
                {tx("Tự động cập nhật", "Live")}
              </span>
            )}
          </div>

          {onRefresh && (
            <button
              disabled={refreshing}
              onClick={onRefresh}
              style={{
                border: "1px solid #cbd5e1",
                background: "#fff",
                borderRadius: 6,
                padding: "4px 10px",
                fontSize: 12,
                fontWeight: 600,
                cursor: refreshing ? "not-allowed" : "pointer",
                color: "#334155",
              }}
              type="button"
            >
              {refreshing
                ? tx("Đang làm mới...", "Refreshing...")
                : tx("Làm mới hành trình", "Refresh tracking")}
            </button>
          )}
        </div>

        {/* Route bar */}
        {shipment.route && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                fontSize: 12.5,
                color: "#334155",
              }}
            >
              <span>
                <strong>{tx("Điểm gửi:", "From:")}</strong>{" "}
                {shipment.route.fromLabel}
              </span>
              <span>
                <strong>{tx("Điểm nhận:", "To:")}</strong>{" "}
                {shipment.route.toLabel}
              </span>
            </div>
            <div
              style={{
                position: "relative",
                height: 8,
                borderRadius: 999,
                background: "#e2e8f0",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${progress}%`,
                  height: "100%",
                  borderRadius: 999,
                  background: accent.dot,
                  transition: "width 0.35s ease",
                }}
              />
            </div>
          </div>
        )}

        {/* 5-step Horizontal Stepper */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
            gap: 6,
            paddingTop: 4,
          }}
        >
          {MAIN_STEPS.map((step, idx) => {
            const reached = !isException ? idx <= stageIndex : idx <= stageIndex;
            const isCurrent = idx === stageIndex;
            const dotColor = isException && isCurrent ? accent.dot : reached ? "#0d9488" : "#cbd5e1";
            return (
              <div
                key={step.key}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  textAlign: "center",
                  gap: 4,
                }}
              >
                <div
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: "50%",
                    background: reached ? dotColor : "#fff",
                    border: `2px solid ${dotColor}`,
                    color: reached ? "#fff" : "#94a3b8",
                    fontSize: 11,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {reached ? "✓" : idx + 1}
                </div>
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: isCurrent ? 700 : 500,
                    color: reached ? "#0f172a" : "#94a3b8",
                    lineHeight: 1.25,
                  }}
                >
                  {isEn ? step.labelEn : step.labelVi}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Rich Vertical Timeline */}
      {events.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: "#334155" }}>
            {tx("Chi tiết hành trình vận chuyển", "Detailed tracking milestones")}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
            {events.map((ev, index) => {
              const evAccent = getStatusAccent(ev.status);
              const isLatest = index === 0;
              return (
                <div
                  key={`${ev.version}-${ev.observedAt}`}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "18px minmax(0, 1fr) auto",
                    gap: 10,
                    paddingBottom: index === events.length - 1 ? 0 : 12,
                    position: "relative",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                    }}
                  >
                    <span
                      style={{
                        width: isLatest ? 12 : 9,
                        height: isLatest ? 12 : 9,
                        marginTop: 4,
                        borderRadius: "50%",
                        background: isLatest ? evAccent.dot : "#94a3b8",
                        boxShadow: isLatest
                          ? `0 0 0 3px ${evAccent.border}`
                          : undefined,
                        flexShrink: 0,
                      }}
                    />
                    {index < events.length - 1 && (
                      <span
                        style={{
                          width: 2,
                          flex: 1,
                          minHeight: 18,
                          background: "#e2e8f0",
                          marginTop: 4,
                        }}
                      />
                    )}
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                    <div
                      style={{
                        fontSize: 13.5,
                        color: isLatest ? "#0f172a" : "#475569",
                      }}
                    >
                      <strong style={{ color: isLatest ? evAccent.text : "#334155" }}>
                        {getShipmentStatusLabel(ev.status, locale)}
                      </strong>
                      {ev.hubName ? (
                        <span style={{ color: "#334155" }}> · {ev.hubName}</span>
                      ) : null}
                      {ev.codCollected ? (
                        <span style={{ color: "#15803d", fontWeight: 600 }}>
                          {tx(" · Đã thu hộ COD", " · COD collected")}
                        </span>
                      ) : null}
                    </div>

                    {ev.description && (
                      <div style={{ fontSize: 12.5, color: "#64748b", lineHeight: 1.4 }}>
                        {ev.description}
                      </div>
                    )}

                    {ev.courier && (
                      <div style={{ fontSize: 12, color: "#0f766e" }}>
                        {tx("Bưu tá:", "Courier:")}{" "}
                        <strong>{ev.courier.name}</strong> ({ev.courier.phone})
                      </div>
                    )}

                    {ev.note && (
                      <div
                        style={{
                          fontSize: 12,
                          color: "#b45309",
                          background: "#fffbeb",
                          border: "1px solid #fde68a",
                          borderRadius: 6,
                          padding: "4px 8px",
                          marginTop: 2,
                          alignSelf: "flex-start",
                        }}
                      >
                        {tx("Ghi chú:", "Note:")} {ev.note}
                      </div>
                    )}
                  </div>

                  <div
                    style={{
                      fontSize: 12,
                      color: "#64748b",
                      whiteSpace: "nowrap",
                      paddingTop: 2,
                    }}
                  >
                    {formatDateTime(ev.observedAt, locale)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

