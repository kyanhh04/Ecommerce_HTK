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

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { GatewayError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/client";
import { formatVnd } from "@/lib/format";
import { getStoredSession } from "@/features/user/auth-client";
import {
  advanceSimulatorShipment,
  getBuyerShipmentEvents,
  getSellerShipmentEvents,
  getShipmentStatusLabel,
  isCarrierSimulatorEnabled,
  listSimulatorShipments,
  type ShipmentEventItem,
  type ShipmentView,
  type SimulatorAdvanceAction,
} from "./shipping-client";
import { TrackingVisualizer } from "./tracking-visualizer";

function isTerminalStatus(status: ShipmentView["status"]): boolean {
  return status === "DELIVERED" || status === "RETURNED" || status === "CANCELLED";
}

export function CarrierSimulatorView() {
  const { locale, tx } = useI18n();
  const searchParams = useSearchParams();
  const simulatorEnabled = isCarrierSimulatorEnabled();

  const [shipments, setShipments] = useState<ShipmentView[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [events, setEvents] = useState<ShipmentEventItem[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [advancingAction, setAdvancingAction] =
    useState<SimulatorAdvanceAction | null>(null);
  const [autoDemoId, setAutoDemoId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const requestedShipmentId = searchParams.get("shipmentId") ?? "";
  const requestedTracking = searchParams.get("trackingCode") ?? "";

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((cur) => (cur === msg ? null : cur));
    }, 3000);
  }, []);

  const loadShipments = useCallback(async () => {
    if (!simulatorEnabled) {
      setLoadingList(false);
      return;
    }
    const session = getStoredSession();
    if (!session?.tokens?.accessToken) {
      setIsUnauthenticated(true);
      setLoadingList(false);
      return;
    }
    setLoadingList(true);
    setErrorMsg(null);
    try {
      const page = await listSimulatorShipments(1, 30);
      const items = page.items ?? [];
      setShipments(items);
      setSelectedId((prev) => {
        if (prev && items.some((s) => s.shipmentId === prev)) return prev;
        if (requestedShipmentId && items.some((s) => s.shipmentId === requestedShipmentId)) {
          return requestedShipmentId;
        }
        if (requestedTracking) {
          const byCode = items.find((s) => s.trackingCode === requestedTracking);
          if (byCode) return byCode.shipmentId;
        }
        return items[0]?.shipmentId ?? "";
      });
    } catch (err) {
      if (err instanceof GatewayError && err.status === 401) {
        setIsUnauthenticated(true);
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : tx(
                "Không thể tải danh sách vận đơn mô phỏng.",
                "Failed to load simulator shipments.",
              ),
        );
      }
    } finally {
      setLoadingList(false);
    }
  }, [requestedShipmentId, requestedTracking, simulatorEnabled, tx]);

  const loadSelectedEvents = useCallback(async (shipmentId: string) => {
    if (!shipmentId) {
      setEvents([]);
      return;
    }
    setLoadingEvents(true);
    try {
      const page = await getBuyerShipmentEvents(shipmentId, { pageSize: 30 }).catch(
        () => getSellerShipmentEvents(shipmentId),
      );
      setEvents(page.items ?? []);
    } catch {
      setEvents([]);
    } finally {
      setLoadingEvents(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      await Promise.resolve();
      if (!active) return;
      await loadShipments();
    };
    void init();
    return () => {
      active = false;
    };
  }, [loadShipments]);

  useEffect(() => {
    let active = true;
    const syncEvents = async () => {
      await Promise.resolve();
      if (!active) return;
      await loadSelectedEvents(selectedId);
    };
    void syncEvents();
    return () => {
      active = false;
    };
  }, [selectedId, loadSelectedEvents]);

  const selectedShipment = useMemo(
    () => shipments.find((s) => s.shipmentId === selectedId) ?? null,
    [shipments, selectedId],
  );

  const handleAdvance = useCallback(
    async (action: SimulatorAdvanceAction, targetId = selectedId) => {
      if (!targetId || advancingAction) return;
      setAdvancingAction(action);
      setErrorMsg(null);
      try {
        const updated = await advanceSimulatorShipment(targetId, {
          action,
          note: noteDraft,
        });
        setShipments((prev) =>
          prev.map((item) =>
            item.shipmentId === updated.shipmentId ? updated : item,
          ),
        );
        if (action === "FAIL" || action === "RETURN") {
          setNoteDraft("");
        }
        await loadSelectedEvents(targetId);
        showToast(
          tx(
            `Đã cập nhật trạng thái: ${getShipmentStatusLabel(updated.status, locale)}`,
            `Updated status: ${getShipmentStatusLabel(updated.status, locale)}`,
          ),
        );
        if (isTerminalStatus(updated.status)) {
          setAutoDemoId((cur) => (cur === updated.shipmentId ? null : cur));
        }
      } catch (err) {
        setAutoDemoId(null);
        setErrorMsg(
          err instanceof Error
            ? err.message
            : tx("Không thể chuyển trạng thái vận đơn.", "Failed to advance shipment."),
        );
      } finally {
        setAdvancingAction(null);
      }
    },
    [advancingAction, loadSelectedEvents, locale, noteDraft, selectedId, showToast, tx],
  );

  const isAutoDemoRunning = Boolean(
    autoDemoId &&
      selectedShipment &&
      autoDemoId === selectedShipment.shipmentId &&
      !isTerminalStatus(selectedShipment.status) &&
      selectedShipment.nextRecommendedStatus,
  );

  useEffect(() => {
    if (!isAutoDemoRunning || !autoDemoId) return;
    const timer = window.setInterval(() => {
      void handleAdvance("NEXT", autoDemoId);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [autoDemoId, handleAdvance, isAutoDemoRunning]);

  const filteredShipments = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return shipments;
    return shipments.filter(
      (s) =>
        (s.trackingCode ?? "").toLowerCase().includes(q) ||
        s.shopOrderId.toLowerCase().includes(q) ||
        (s.route?.fromLabel ?? "").toLowerCase().includes(q) ||
        (s.route?.toLabel ?? "").toLowerCase().includes(q),
    );
  }, [searchTerm, shipments]);

  if (!simulatorEnabled) {
    return (
      <main style={{ maxWidth: 960, margin: "40px auto", padding: "0 20px" }}>
        <div
          style={{
            padding: 24,
            borderRadius: 12,
            border: "1px solid #fecaca",
            background: "#fef2f2",
            color: "#991b1b",
          }}
        >
          <h1 style={{ margin: "0 0 8px", fontSize: 18 }}>
            {tx("Cổng giả lập ĐVVC đang tắt", "Carrier Simulator is disabled")}
          </h1>
          <p style={{ margin: 0, fontSize: 14 }}>
            {tx(
              "Đặt SHIPPING_SIMULATOR_ENABLED=true (BE) và NEXT_PUBLIC_SHIPPING_SIMULATOR_ENABLED=true (FE) nếu bạn muốn bật lại trên môi trường demo.",
              "Set SHIPPING_SIMULATOR_ENABLED=true and NEXT_PUBLIC_SHIPPING_SIMULATOR_ENABLED=true to enable demo simulation.",
            )}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main style={{ maxWidth: 1180, margin: "28px auto", padding: "0 20px 60px" }}>
      {toastMsg && (
        <div
          style={{
            position: "fixed",
            right: 20,
            bottom: 20,
            zIndex: 60,
            background: "#0f172a",
            color: "#fff",
            padding: "10px 16px",
            borderRadius: 10,
            fontSize: 13.5,
            boxShadow: "0 10px 25px rgba(15,23,42,0.22)",
          }}
        >
          {toastMsg}
        </div>
      )}

      <div
        style={{
          padding: "14px 18px",
          borderRadius: 12,
          background: "#fffbeb",
          border: "1px solid #fde68a",
          marginBottom: 18,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: "#92400e" }}>
            {tx(
              "Cổng giả lập Đơn vị vận chuyển (GHN Simulator Console)",
              "Carrier Webhook Simulator Console",
            )}
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "#78350f" }}>
            {tx(
              "Đóng vai hệ thống GHN gửi webhook cập nhật hành trình về shipping-service → đồng bộ order-service & COD.",
              "Acts as external 3PL webhook emitter into shipping-service → order-service sync & COD.",
            )}
          </p>
        </div>
        <button
          disabled={loadingList}
          onClick={() => void loadShipments()}
          style={{
            border: "1px solid #d97706",
            background: "#fff",
            color: "#b45309",
            borderRadius: 8,
            padding: "7px 14px",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
          }}
          type="button"
        >
          {loadingList
            ? tx("Đang tải...", "Loading...")
            : tx("Tải lại danh sách", "Reload list")}
        </button>
      </div>

      {isUnauthenticated ? (
        <div
          style={{
            padding: 28,
            borderRadius: 12,
            border: "1px solid #e2e8f0",
            background: "#fff",
            textAlign: "center",
          }}
        >
          <p style={{ margin: "0 0 12px", fontSize: 14.5 }}>
            {tx(
              "Vui lòng đăng nhập bằng tài khoản Buyer hoặc Seller sở hữu đơn hàng để thao tác giả lập.",
              "Please log in as the Buyer or Seller owning the shipment to simulate carrier webhooks.",
            )}
          </p>
          <Link
            href="/login"
            style={{
              display: "inline-block",
              padding: "9px 18px",
              borderRadius: 8,
              background: "#0d9488",
              color: "#fff",
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            {tx("Đăng nhập", "Log in")}
          </Link>
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(280px, 360px) minmax(0, 1fr)",
            gap: 18,
            alignItems: "start",
          }}
        >
          {/* Left column: shipments */}
          <section
            style={{
              background: "#fff",
              border: "1px solid #e2e8f0",
              borderRadius: 12,
              padding: 14,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <input
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={tx(
                "Tìm mã vận đơn / tỉnh thành...",
                "Search tracking code / province...",
              )}
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "8px 10px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                fontSize: 13,
              }}
              value={searchTerm}
            />

            {filteredShipments.length === 0 ? (
              <p style={{ margin: "8px 0", fontSize: 13, color: "#64748b" }}>
                {loadingList
                  ? tx("Đang tải vận đơn...", "Loading shipments...")
                  : tx(
                      "Chưa có vận đơn SIMULATOR nào thuộc tài khoản này.",
                      "No SIMULATOR shipments found for this account.",
                    )}
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {filteredShipments.map((item) => {
                  const active = item.shipmentId === selectedId;
                  return (
                    <button
                      key={item.shipmentId}
                      onClick={() => {
                        setAutoDemoId(null);
                        setSelectedId(item.shipmentId);
                      }}
                      style={{
                        textAlign: "left",
                        padding: "10px 12px",
                        borderRadius: 9,
                        border: active
                          ? "2px solid #0d9488"
                          : "1px solid #e2e8f0",
                        background: active ? "#f0fdfa" : "#fff",
                        cursor: "pointer",
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                      }}
                      type="button"
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <strong style={{ fontSize: 13, color: "#0f766e" }}>
                          {item.trackingCode || item.shipmentId.slice(0, 12)}
                        </strong>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: "2px 7px",
                            borderRadius: 999,
                            background: "#f1f5f9",
                            color: "#334155",
                          }}
                        >
                          {getShipmentStatusLabel(item.status, locale)}
                        </span>
                      </div>
                      {item.route && (
                        <div style={{ fontSize: 12, color: "#475569" }}>
                          {item.route.fromProvince} → {item.route.toProvince}
                        </div>
                      )}
                      <div style={{ fontSize: 11.5, color: "#64748b" }}>
                        COD: {formatVnd(item.codAmountVnd)}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right column: controls & live visualizer */}
          <section
            style={{
              background: "#fff",
              border: "1px solid #e2e8f0",
              borderRadius: 12,
              padding: 20,
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            {errorMsg && (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: 8,
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  color: "#b91c1c",
                  fontSize: 13,
                }}
              >
                {errorMsg}
              </div>
            )}

            {!selectedShipment ? (
              <p style={{ margin: 0, fontSize: 14, color: "#64748b" }}>
                {tx(
                  "Chọn một vận đơn ở cột bên trái để bắt đầu mô phỏng hành trình.",
                  "Select a shipment on the left to simulate carrier progress.",
                )}
              </p>
            ) : (
              <>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 12, color: "#64748b" }}>
                      {tx("Mã vận đơn", "Tracking code")}
                    </div>
                    <div style={{ fontSize: 17, fontWeight: 800, color: "#0f766e" }}>
                      {selectedShipment.trackingCode || selectedShipment.shipmentId}
                    </div>
                  </div>
                  <Link
                    href={`/orders/${encodeURIComponent(selectedShipment.shopOrderId)}`}
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      color: "#0f766e",
                      textDecoration: "none",
                      border: "1px solid #99f6e4",
                      background: "#f0fdfa",
                      padding: "6px 12px",
                      borderRadius: 8,
                    }}
                  >
                    {tx("Xem dưới góc nhìn Buyer ↗", "Open Buyer Order ↗")}
                  </Link>
                </div>

                {/* Controls */}
                <div
                  style={{
                    padding: 14,
                    borderRadius: 10,
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700, color: "#1e293b" }}>
                    {tx("Điều khiển giả lập Webhook", "Webhook Simulation Controls")}
                  </div>

                  <input
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder={tx(
                      "Ghi chú tùy chọn cho sự kiện tiếp theo (vd: Khách hẹn giao lại chiều mai)...",
                      "Optional note for next carrier event...",
                    )}
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "7px 10px",
                      borderRadius: 8,
                      border: "1px solid #cbd5e1",
                      fontSize: 13,
                      background: "#fff",
                    }}
                    value={noteDraft}
                  />

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {selectedShipment.nextRecommendedStatus && (
                      <button
                        disabled={Boolean(advancingAction)}
                        onClick={() => void handleAdvance("NEXT")}
                        style={{
                          background: "#0d9488",
                          color: "#fff",
                          border: "none",
                          borderRadius: 8,
                          padding: "8px 14px",
                          fontSize: 13,
                          fontWeight: 700,
                          cursor: advancingAction ? "not-allowed" : "pointer",
                        }}
                        type="button"
                      >
                        {advancingAction === "NEXT"
                          ? tx("Đang gửi...", "Sending...")
                          : `${tx("Đẩy bước tiếp", "Next step")} → ${getShipmentStatusLabel(
                              selectedShipment.nextRecommendedStatus,
                              locale,
                            )}`}
                      </button>
                    )}

                    {selectedShipment.status === "DELIVERING" && (
                      <button
                        disabled={Boolean(advancingAction)}
                        onClick={() => void handleAdvance("FAIL")}
                        style={{
                          background: "#fffbeb",
                          color: "#b45309",
                          border: "1px solid #f59e0b",
                          borderRadius: 8,
                          padding: "8px 12px",
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                        type="button"
                      >
                        {tx("Giao thất bại", "Delivery failed")}
                      </button>
                    )}

                    {selectedShipment.status === "DELIVERY_FAILED" && (
                      <button
                        disabled={Boolean(advancingAction)}
                        onClick={() => void handleAdvance("RETRY")}
                        style={{
                          background: "#eff6ff",
                          color: "#1d4ed8",
                          border: "1px solid #93c5fd",
                          borderRadius: 8,
                          padding: "8px 12px",
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                        type="button"
                      >
                        {tx("Hẹn giao lại", "Retry delivery")}
                      </button>
                    )}

                    {["DELIVERING", "DELIVERY_FAILED", "IN_TRANSIT", "RETURNING"].includes(
                      selectedShipment.status,
                    ) && (
                      <button
                        disabled={Boolean(advancingAction)}
                        onClick={() => void handleAdvance("RETURN")}
                        style={{
                          background: "#fef2f2",
                          color: "#b91c1c",
                          border: "1px solid #fca5a5",
                          borderRadius: 8,
                          padding: "8px 12px",
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                        type="button"
                      >
                        {selectedShipment.status === "RETURNING"
                          ? tx("Xác nhận đã hoàn kho", "Confirm returned")
                          : tx("Chuyển hoàn về shop", "Return to seller")}
                      </button>
                    )}

                    {["READY", "PICKING"].includes(selectedShipment.status) && (
                      <button
                        disabled={Boolean(advancingAction)}
                        onClick={() => void handleAdvance("CANCEL")}
                        style={{
                          background: "#fff",
                          color: "#64748b",
                          border: "1px solid #cbd5e1",
                          borderRadius: 8,
                          padding: "8px 12px",
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                        type="button"
                      >
                        {tx("Hủy vận đơn", "Cancel shipment")}
                      </button>
                    )}

                    {!isTerminalStatus(selectedShipment.status) &&
                      selectedShipment.nextRecommendedStatus && (
                        <button
                          onClick={() =>
                            setAutoDemoId((cur) =>
                              cur === selectedShipment.shipmentId
                                ? null
                                : selectedShipment.shipmentId,
                            )
                          }
                          style={{
                            marginLeft: "auto",
                            background:
                              autoDemoId === selectedShipment.shipmentId
                                ? "#1e293b"
                                : "#fff",
                            color:
                              autoDemoId === selectedShipment.shipmentId
                                ? "#fff"
                                : "#0f172a",
                            border: "1px solid #0f172a",
                            borderRadius: 8,
                            padding: "8px 14px",
                            fontSize: 13,
                            fontWeight: 700,
                            cursor: "pointer",
                          }}
                          type="button"
                        >
                          {autoDemoId === selectedShipment.shipmentId
                            ? tx("Dừng Auto Demo", "Stop Auto Demo")
                            : tx("Auto Demo (5s/chặng)", "Auto Demo (5s/step)")}
                        </button>
                      )}
                  </div>
                </div>

                <TrackingVisualizer
                  events={events}
                  livePolling={autoDemoId === selectedShipment.shipmentId}
                  locale={locale}
                  onRefresh={() => void loadSelectedEvents(selectedShipment.shipmentId)}
                  refreshing={loadingEvents}
                  shipment={selectedShipment}
                />
              </>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
