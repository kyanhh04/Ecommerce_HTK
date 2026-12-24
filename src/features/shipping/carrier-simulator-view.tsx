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
import { toast as globalToast } from "@/lib/toast";
import { getOrders } from "@/features/order/data";
import type { ShopOrderSummary } from "@/features/order/types";
import { getStoredSession, hasAuthSession } from "@/features/user/auth-client";
import {
  advanceSimulatorShipment,
  getBuyerShipmentEvents,
  getSellerShipmentEvents,
  isCarrierSimulatorEnabled,
  listSimulatorShipments,
  type ShipmentEventItem,
  type ShipmentView,
  type SimulatorAdvanceAction,
} from "./shipping-client";
import { getShortStatusLabel, TrackingVisualizer } from "./tracking-visualizer";

function isTerminalStatus(status: ShipmentView["status"]): boolean {
  return status === "DELIVERED" || status === "RETURNED" || status === "CANCELLED";
}

type SimulatorRow = Pick<
  ShopOrderSummary,
  "shopOrderId" | "checkoutId" | "shopId" | "shopName" | "shipmentId"
> & {
  shipment?: ShipmentView;
  createdAt?: string;
};

// Order and shipment pages can arrive in different orders, even for one checkout.
function mergeRows(
  previous: SimulatorRow[],
  orders: ShopOrderSummary[],
  shipments: ShipmentView[],
): SimulatorRow[] {
  const rows = new Map(previous.map((row) => [row.shopOrderId, row]));
  for (const order of orders) {
    if (order.shippingProvider !== "SIMULATOR") continue;
    const { shopOrderId, shopId, checkoutId, shopName, createdAt, shipmentId } = order;
    const existing = rows.get(shopOrderId);
    if (existing) {
      rows.set(shopOrderId, { ...existing, shopName });
    } else if (shipmentId || ["CONFIRMED", "PACKING"].includes(order.status)) {
      rows.set(shopOrderId, { shopOrderId, shopId, checkoutId, shopName, createdAt, shipmentId });
    }
  }
  for (const shipment of shipments) {
    const { shopOrderId, checkoutId, shopId, createdAt } = shipment;
    rows.set(shopOrderId, {
      shopOrderId, checkoutId, shopId, createdAt, shipment,
      shopName: rows.get(shopOrderId)?.shopName,
    });
  }
  return [...rows.values()].sort((a, b) =>
    (b.createdAt ?? "").localeCompare(a.createdAt ?? ""),
  );
}

export function CarrierSimulatorView() {
  const searchParams = useSearchParams();
  return <SimulatorList key={searchParams.toString()} searchParams={searchParams} />;
}

function SimulatorList({ searchParams }: { searchParams: ReturnType<typeof useSearchParams> }) {
  const { locale, tx } = useI18n();
  const simulatorEnabled = isCarrierSimulatorEnabled();

  const [allRows, setRows] = useState<SimulatorRow[]>([]);
  // Keep names across pages, but never label an already booked order as waiting.
  const rows = useMemo(
    () => allRows.filter((row) => row.shipment || !row.shipmentId),
    [allRows],
  );
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [history, setHistory] = useState<{ id: string; events: ShipmentEventItem[] } | null>(null);
  const [eventRefresh, setEventRefresh] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [advancingAction, setAdvancingAction] =
    useState<SimulatorAdvanceAction | null>(null);
  const [autoDemoId, setAutoDemoId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);

  const requestedShipmentId = searchParams.get("shipmentId") ?? "";
  const requestedTracking = searchParams.get("trackingCode") ?? "";
  const checkoutId = searchParams.get("checkoutId")?.toLowerCase() || undefined;
  const requestedOrderId = searchParams.get("shopOrderId") ?? "";
  const selectedRow =
    rows.find((row) => row.shopOrderId === selectedOrderId) ??
    rows.find((row) => row.shopOrderId === requestedOrderId) ??
    rows.find((row) => row.shipment?.shipmentId === requestedShipmentId) ??
    rows.find((row) => row.shipment?.trackingCode === requestedTracking) ??
    (requestedOrderId || requestedShipmentId || requestedTracking ? undefined : rows[0]);
  const selectedShipment = selectedRow?.shipment;
  const selectedId = selectedShipment?.shipmentId ?? "";

  const showToast = useCallback((msg: string) => {
    globalToast.show(msg);
  }, []);

  const loadShipments = useCallback(async (page = 1) => {
    if (!simulatorEnabled) {
      setLoadingList(false);
      return;
    }
    const session = getStoredSession();
    if (!hasAuthSession(session)) {
      setIsUnauthenticated(true);
      setLoadingList(false);
      return;
    }
    setLoadingList(true);
    setErrorMsg(null);
    try {
      const pageSize = 50;
      const [shipmentPage, orderPage] = await Promise.all([
        listSimulatorShipments(page, pageSize, undefined, checkoutId),
        session?.user?.role === "ADMIN"
          ? null
          : getOrders(undefined, page, pageSize, checkoutId).catch(() => {
              setErrorMsg(tx(
                "Không tải được đơn đang chờ tạo vận đơn. Hãy tải lại.",
                "Could not load orders awaiting booking. Please reload.",
              ));
              return null;
            }),
      ]);
      setRows((previous) =>
        mergeRows(page === 1 ? [] : previous, orderPage?.items ?? [], shipmentPage.items),
      );
      const moreShipments = shipmentPage.hasMore ?? shipmentPage.items.length === pageSize;
      setNextPage(moreShipments || (orderPage && orderPage.total > page * pageSize)
        ? page + 1
        : null);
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
  }, [checkoutId, simulatorEnabled, tx]);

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
      if (!selectedId) return;
      setLoadingEvents(true);
      try {
        const page = await getBuyerShipmentEvents(selectedId, { pageSize: 30 }).catch(
          () => getSellerShipmentEvents(selectedId),
        );
        if (active) setHistory({ id: selectedId, events: page.items ?? [] });
      } catch {
        if (active) setHistory(null);
      } finally {
        if (active) setLoadingEvents(false);
      }
    };
    void syncEvents();
    return () => {
      active = false;
    };
  }, [selectedId, eventRefresh]);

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
        setRows((prev) =>
          prev.map((item) =>
            item.shipment?.shipmentId === updated.shipmentId
              ? { ...item, shipment: updated }
              : item,
          ),
        );
        if (action === "FAIL" || action === "RETURN") {
          setNoteDraft("");
        }
        setEventRefresh((value) => value + 1);
        showToast(getShortStatusLabel(updated.status, locale));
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
    [advancingAction, locale, noteDraft, selectedId, showToast, tx],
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
    if (!q) return rows;
    return rows.filter((row) =>
      [
        row.shopName, row.shopId, row.shopOrderId, row.checkoutId,
        row.shipment?.trackingCode, row.shipment?.route?.fromLabel, row.shipment?.route?.toLabel,
      ].some((value) => value?.toLowerCase().includes(q)),
    );
  }, [searchTerm, rows]);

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
            {tx("Giả lập vận chuyển đang tắt", "Carrier Simulator is disabled")}
          </h1>
        </div>
      </main>
    );
  }

  return (
    <main style={{ maxWidth: 1180, margin: "28px auto", padding: "0 20px 60px" }}>
      <div
        style={{
          marginBottom: 16,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <h1 style={{ margin: 0, fontSize: "clamp(22px, 2.5vw, 28px)", fontWeight: 600 }}>
          {tx("Giả lập vận chuyển", "Shipping simulator")}
        </h1>
        <button
          disabled={loadingList}
          onClick={() => void loadShipments()}
          style={{
            border: "1px solid var(--border)",
            background: "var(--surface)",
            color: "var(--brand)",
            minHeight: 44,
            borderRadius: 4,
            padding: "7px 14px",
            fontSize: 13,
            fontWeight: 600,
            cursor: "pointer",
          }}
          type="button"
        >
          {loadingList
            ? tx("Đang tải...", "Loading...")
            : errorMsg ? tx("Thử lại", "Retry") : tx("Tải lại", "Reload")}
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
              "Đăng nhập bằng tài khoản mua hoặc bán đơn hàng này.",
              "Sign in as the buyer or seller for this order.",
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
            display: "flex",
            flexWrap: "wrap",
            gap: 16,
            alignItems: "flex-start",
          }}
        >
          {/* Left column: shipments */}
          <section
            style={{
              background: "#fff",
              border: "1px solid #e2e8f0",
              borderRadius: 12,
              flex: "1 1 320px",
              minWidth: 0,
              padding: 16,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            {checkoutId && (
              <Link href="/carrier-simulator" style={{ color: "var(--brand)", fontSize: 14 }}>
                {tx("Xem tất cả đơn", "View all orders")}
              </Link>
            )}
            <input
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label={tx("Tìm đơn hàng hoặc vận đơn", "Search orders or shipments")}
              placeholder={tx("Tên shop, mã đơn hoặc mã vận đơn", "Shop, order or tracking code")}
              style={{
                minHeight: 44,
                width: "100%",
                boxSizing: "border-box",
                padding: "8px 10px",
                borderRadius: 8,
                border: "1px solid #cbd5e1",
                fontSize: 13,
              }}
              value={searchTerm}
            />

            {loadingList && rows.length === 0 ? (
              <div role="status" aria-label={tx("Đang tải vận đơn...", "Loading shipments...")}>
                {[1, 2].map((key) => (
                  <div key={key} style={{ height: 96, marginBottom: 8, background: "var(--background)" }} />
                ))}
              </div>
            ) : filteredShipments.length === 0 ? (
              <p style={{ margin: "8px 0", fontSize: 13, color: "#64748b" }}>
                {searchTerm.trim()
                  ? tx("Không tìm thấy đơn phù hợp.", "No matching orders.")
                  : tx("Chưa có đơn vận chuyển giả lập.", "No simulator orders yet.")}
              </p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {filteredShipments.map((row) => {
                  const item = row.shipment;
                  const active = row.shopOrderId === selectedRow?.shopOrderId;
                  return (
                    <button
                      key={row.shopOrderId}
                      aria-pressed={active}
                      disabled={Boolean(advancingAction)}
                      onClick={() => {
                        setAutoDemoId(null);
                        if (!active) setNoteDraft("");
                        setSelectedOrderId(row.shopOrderId);
                      }}
                      style={{
                        textAlign: "left",
                        overflowWrap: "anywhere",
                        padding: 12,
                        borderRadius: 4,
                        border: active
                          ? "2px solid var(--brand)"
                          : "1px solid var(--border)",
                        background: "var(--surface)",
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
                          flexWrap: "wrap",
                          gap: 8,
                        }}
                      >
                        <strong style={{ fontSize: 14, color: "var(--text)" }}>
                          {row.shopName || `Shop #${row.shopId.slice(0, 8).toUpperCase()}`}
                        </strong>
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            padding: "4px 8px",
                            borderRadius: 4,
                            background: "var(--background)",
                            color: "var(--muted)",
                          }}
                        >
                          {item
                            ? getShortStatusLabel(item.status, locale)
                            : tx("Chờ tạo vận đơn", "Awaiting booking")}
                        </span>
                      </div>
                      <span style={{ fontSize: 13, color: "var(--brand)" }}>
                        {tx("Đơn", "Order")} #{row.shopOrderId.slice(0, 8).toUpperCase()}
                        {item?.trackingCode && ` · ${item.trackingCode}`}
                      </span>
                      {item?.route && (
                        <div style={{ fontSize: 12, color: "#475569" }}>
                          {item.route.fromProvince} → {item.route.toProvince}
                        </div>
                      )}
                      {item && (
                        <span style={{ fontSize: 12, color: "var(--muted)", fontVariantNumeric: "tabular-nums" }}>
                          COD: {formatVnd(item.codAmountVnd)}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
            {nextPage && (
              <button
                type="button"
                disabled={loadingList}
                onClick={() => void loadShipments(nextPage)}
                style={{ minHeight: 44, color: "var(--brand)", background: "var(--surface)", border: "1px solid var(--border)", borderRadius: 4 }}
              >
                {tx("Xem thêm", "Load more")}
              </button>
            )}
          </section>

          {/* Right column: controls & live visualizer */}
          <section
            style={{
              background: "#fff",
              border: "1px solid #e2e8f0",
              borderRadius: 12,
              flex: "2 1 480px",
              minWidth: 0,
              overflowWrap: "anywhere",
              padding: 16,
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

            {selectedRow && (
              <strong style={{ color: "var(--text)", fontSize: 14 }}>
                {selectedRow.shopName || `Shop #${selectedRow.shopId.slice(0, 8).toUpperCase()}`}
                {" · "}{tx("Đơn", "Order")} #{selectedRow.shopOrderId.slice(0, 8).toUpperCase()}
              </strong>
            )}
            {selectedRow && !selectedShipment ? (
              <>
                <p style={{ margin: 0, color: "var(--muted)" }}>
                  {tx(
                    "Shop chưa tạo vận đơn cho đơn này. Bạn có thể giả lập giao hàng sau khi shop tạo vận đơn.",
                    "This shop hasn't booked a shipment yet. Simulation will be available once it does.",
                  )}
                </p>
                <Link href={`/orders/${encodeURIComponent(selectedRow.shopOrderId)}`} style={{ color: "var(--brand)" }}>
                  {tx("Xem đơn hàng", "View order")}
                </Link>
              </>
            ) : !selectedShipment ? (
              <p style={{ margin: 0, fontSize: 14, color: "#64748b" }}>
                {tx(
                  "Chọn vận đơn để bắt đầu.",
                  "Select a shipment to start.",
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
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, color: "var(--brand)" }}>
                    {selectedShipment.trackingCode || selectedShipment.shipmentId}
                  </h2>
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
                    {tx("Xem đơn hàng", "View order")}
                  </Link>
                </div>

                {/* Controls */}
                {!isTerminalStatus(selectedShipment.status) && (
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
                    <input
                      aria-label={tx("Ghi chú cho bước tiếp theo", "Note for next step")}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder={tx("Ghi chú (không bắt buộc)", "Optional note")}
                      style={{
                        minHeight: 44,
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
                            : `${tx("Tiếp", "Next")}: ${getShortStatusLabel(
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
                              ? tx("Xác nhận hoàn hàng", "Confirm returned")
                              : tx("Hoàn hàng", "Return to seller")}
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

                      {selectedShipment.nextRecommendedStatus && (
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
                            ? tx("Dừng tự động", "Stop auto-run")
                            : tx("Tự động (5 giây/bước)", "Auto-run (5s/step)")}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <TrackingVisualizer
                  key={selectedShipment.shipmentId}
                  compact
                  events={history?.id === selectedId ? history.events : []}
                  livePolling={autoDemoId === selectedShipment.shipmentId}
                  locale={locale}
                  onRefresh={() => setEventRefresh((value) => value + 1)}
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
