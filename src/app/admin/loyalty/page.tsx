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
import {
  adminGetPlatformVouchers,
  adminGetUsers,
} from "@/features/admin/admin-api";
import type { AdminUser } from "@/features/admin/types";
import {
  adjustAdminUserPoints,
  getAdminLoyaltyConfig,
  getAdminLoyaltyReport,
  listAdminLoyaltyVouchers,
  updateAdminLoyaltyConfig,
  upsertAdminLoyaltyReward,
} from "@/features/order/data";
import type {
  AdminLoyaltyConfig,
  AdminLoyaltyReport,
} from "@/features/order/types";
import { formatVnd } from "@/lib/format";
import { toast } from "@/lib/toast";

const TIER_DEFINITIONS = [
  { code: "NEW", label: "Thành viên mới", defaultThreshold: 0, defaultMultiplier: 1 },
  { code: "SILVER", label: "Hạng Bạc", defaultThreshold: 3_000_000, defaultMultiplier: 1.2 },
  { code: "GOLD", label: "Hạng Vàng", defaultThreshold: 10_000_000, defaultMultiplier: 1.5 },
  { code: "DIAMOND", label: "Hạng Kim Cương", defaultThreshold: 30_000_000, defaultMultiplier: 2 },
] as const;

const INPUT_STYLE: React.CSSProperties = {
  width: "100%",
  minHeight: 44,
  marginTop: 4,
  padding: "0 10px",
  border: "1px solid #e4e4e7",
  borderRadius: 4,
  background: "#ffffff",
  color: "#18181b",
  fontSize: 14,
  boxSizing: "border-box",
};

export default function AdminLoyaltyPage() {
  const [config, setConfig] = useState<AdminLoyaltyConfig | null>(null);
  const [report, setReport] = useState<AdminLoyaltyReport | null>(null);
  const [vouchers, setVouchers] = useState<
    Array<{ id: string; code: string; title?: Record<string, string> }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingAdjust, setSavingAdjust] = useState(false);
  const [savingReward, setSavingReward] = useState(false);
  const [togglingRewardId, setTogglingRewardId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Manual adjustment state + user autocomplete search
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [userSearchResults, setUserSearchResults] = useState<AdminUser[]>([]);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [adjustUserId, setAdjustUserId] = useState("");
  const [adjustDelta, setAdjustDelta] = useState("10");
  const [adjustReason, setAdjustReason] = useState("");

  // Reward create / edit state
  const [editingRewardId, setEditingRewardId] = useState<string | null>(null);
  const [rewardVoucherId, setRewardVoucherId] = useState("");
  const [rewardTitle, setRewardTitle] = useState("");
  const [rewardPointsCost, setRewardPointsCost] = useState("20");
  const [rewardStock, setRewardStock] = useState("100");
  const [rewardPerUserLimit, setRewardPerUserLimit] = useState("3");
  const [rewardActive, setRewardActive] = useState(true);

  // Adjustment history filter
  const [adjSearch, setAdjSearch] = useState("");
  const [adjDirection, setAdjDirection] = useState<"ALL" | "PLUS" | "MINUS">(
    "ALL",
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfg, rep, vRes] = await Promise.all([
        getAdminLoyaltyConfig(),
        getAdminLoyaltyReport(),
        listAdminLoyaltyVouchers().catch(async () => {
          const fallback = await adminGetPlatformVouchers(1, 50).catch(() => ({
            items: [],
          }));
          return { items: fallback.items };
        }),
      ]);
      setConfig(cfg);
      setReport(rep);
      setVouchers(vRes.items ?? []);
      if (vRes.items?.[0]) {
        setRewardVoucherId((cur) => cur || vRes.items[0].id);
        setRewardTitle(
          (cur) => cur || vRes.items[0].title?.vi || vRes.items[0].code,
        );
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải dữ liệu cấu hình điểm.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const run = async () => {
      await Promise.resolve();
      if (active) await loadAll();
    };
    void run();
    return () => {
      active = false;
    };
  }, [loadAll]);

  // Debounced user search for manual point adjustments
  useEffect(() => {
    const q = userSearchQuery.trim();
    if (!q || selectedUser) {
      const clearTimer = setTimeout(() => {
        setUserSearchResults([]);
        setIsSearchingUsers(false);
      }, 0);
      return () => clearTimeout(clearTimer);
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearchingUsers(true);
      try {
        const res = await adminGetUsers({ search: q, limit: 8, page: 1 });
        if (!cancelled) {
          setUserSearchResults(res.items ?? []);
        }
      } catch {
        if (!cancelled) setUserSearchResults([]);
      } finally {
        if (!cancelled) setIsSearchingUsers(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userSearchQuery, selectedUser]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setError(null);
    setMessage(null);
    setSavingConfig(true);
    try {
      const updated = await updateAdminLoyaltyConfig(config);
      setConfig(updated);
      const msg = "Đã lưu cấu hình chính sách điểm tích lũy và ngưỡng hạng.";
      setMessage(msg);
      toast.success(msg);
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : "Lưu cấu hình thất bại.";
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAdjustPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedUser?.id || adjustUserId.trim();
    if (!targetId) {
      setError("Vui lòng tìm và chọn người dùng (hoặc nhập UUID hợp lệ).");
      return;
    }
    const delta = Number(adjustDelta);
    if (!Number.isFinite(delta) || delta === 0) {
      setError("Số điểm điều chỉnh phải khác 0.");
      return;
    }
    setError(null);
    setMessage(null);
    setSavingAdjust(true);
    try {
      await adjustAdminUserPoints({
        userId: targetId,
        deltaPoints: delta,
        reason: adjustReason.trim(),
      });
      setAdjustReason("");
      const msg = `Đã ${delta > 0 ? `cộng +${delta}` : `trừ ${delta}`} điểm cho ${selectedUser?.email || targetId}.`;
      setMessage(msg);
      toast.success(msg);
      await loadAll();
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : "Không thể điều chỉnh điểm.";
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setSavingAdjust(false);
    }
  };

  const resetRewardForm = () => {
    setEditingRewardId(null);
    const first = vouchers[0];
    setRewardVoucherId(first?.id ?? "");
    setRewardTitle(first ? first.title?.vi || first.code : "");
    setRewardPointsCost("20");
    setRewardStock("100");
    setRewardPerUserLimit("3");
    setRewardActive(true);
  };

  const handleStartEditReward = (
    rw: AdminLoyaltyReport["rewards"][number],
  ) => {
    setEditingRewardId(rw.id);
    setRewardVoucherId(rw.voucherId);
    setRewardTitle(rw.title);
    setRewardPointsCost(String(rw.pointsCost));
    setRewardStock(rw.stock !== null && rw.stock !== undefined ? String(rw.stock) : "");
    setRewardPerUserLimit(String(rw.perUserLimit ?? 3));
    setRewardActive(Boolean(rw.active));
    setError(null);
    setMessage(null);
  };

  const handleToggleRewardActive = async (
    rw: AdminLoyaltyReport["rewards"][number],
  ) => {
    setTogglingRewardId(rw.id);
    setError(null);
    setMessage(null);
    try {
      await upsertAdminLoyaltyReward({
        voucherId: rw.voucherId,
        voucherCode: rw.voucherCode,
        title: rw.title,
        pointsCost: rw.pointsCost,
        stock: rw.stock ?? null,
        perUserLimit: rw.perUserLimit ?? 3,
        active: !rw.active,
      });
      const msg = !rw.active
        ? `Đã kích hoạt ưu đãi đổi điểm ${rw.voucherCode}.`
        : `Đã tạm dừng ưu đãi đổi điểm ${rw.voucherCode}.`;
      setMessage(msg);
      toast.success(msg);
      await loadAll();
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : "Không thể cập nhật trạng thái ưu đãi.";
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setTogglingRewardId(null);
    }
  };

  const handleSaveReward = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenVoucher = vouchers.find((v) => v.id === rewardVoucherId);
    const existingReward = report?.rewards?.find(
      (r) => r.id === editingRewardId || r.voucherId === rewardVoucherId,
    );
    const voucherId = chosenVoucher?.id || existingReward?.voucherId;
    const voucherCode = chosenVoucher?.code || existingReward?.voucherCode;
    if (!voucherId || !voucherCode) {
      setError("Vui lòng chọn mã voucher hợp lệ.");
      return;
    }

    const pointsCost = Number(rewardPointsCost);
    const perUserLimit = Math.max(1, Number(rewardPerUserLimit) || 1);
    if (!Number.isFinite(pointsCost) || pointsCost <= 0) {
      setError("Số điểm cần đổi phải lớn hơn 0.");
      return;
    }

    setError(null);
    setMessage(null);
    setSavingReward(true);
    try {
      await upsertAdminLoyaltyReward({
        voucherId,
        voucherCode,
        title: rewardTitle.trim() || voucherCode,
        pointsCost,
        stock: rewardStock.trim() !== "" ? Number(rewardStock) : null,
        perUserLimit,
        active: rewardActive,
      });
      const msg = editingRewardId
        ? `Đã cập nhật ưu đãi đổi điểm ${voucherCode}.`
        : `Đã thêm ưu đãi đổi điểm ${voucherCode}.`;
      setMessage(msg);
      toast.success(msg);
      setEditingRewardId(null);
      await loadAll();
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : "Không thể lưu ưu đãi.";
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setSavingReward(false);
    }
  };

  const updateTierThreshold = (code: string, value: number) => {
    if (!config) return;
    setConfig({
      ...config,
      tierThresholdsJson: {
        ...(config.tierThresholdsJson ?? {}),
        [code]: Math.max(0, value),
      },
    });
  };

  const updateTierMultiplier = (code: string, value: number) => {
    if (!config) return;
    setConfig({
      ...config,
      tierMultipliersJson: {
        ...(config.tierMultipliersJson ?? {}),
        [code]: Math.max(0.1, value),
      },
    });
  };

  const filteredAdjustments = useMemo(() => {
    const list = report?.recentAdjustments ?? [];
    const q = adjSearch.trim().toLowerCase();
    return list.filter((adj) => {
      if (adjDirection === "PLUS" && adj.deltaPoints < 0) return false;
      if (adjDirection === "MINUS" && adj.deltaPoints >= 0) return false;
      if (q && !adj.note.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [report?.recentAdjustments, adjSearch, adjDirection]);

  return (
    <main style={{ padding: "clamp(16px, 3vw, 24px)", maxWidth: 1160, color: "#18181b" }}>
      <h1 style={{ fontSize: 24, fontWeight: 600, margin: "0 0 4px" }}>
        Quản lý điểm tích lũy và hạng thành viên
      </h1>
      <p style={{ margin: "0 0 20px", fontSize: 14, color: "#71717a" }}>
        Cấu hình quy đổi, giới hạn tiêu điểm, ngưỡng hạng thành viên, thời gian giữ Pending, đồng tài trợ và báo cáo công nợ điểm.
      </p>

      {error && (
        <div
          style={{
            padding: 12,
            border: "1px solid #e5482d",
            borderRadius: 4,
            color: "#e5482d",
            marginBottom: 16,
            fontSize: 13.5,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
          }}
        >
          <span>{error}</span>
          {!config && (
            <button
              onClick={() => void loadAll()}
              style={{
                minHeight: 36,
                padding: "0 12px",
                borderRadius: 4,
                border: "1px solid #e5482d",
                background: "#ffffff",
                color: "#e5482d",
                fontWeight: 600,
                cursor: "pointer",
              }}
              type="button"
            >
              Thử lại
            </button>
          )}
        </div>
      )}
      {message && (
        <div
          style={{
            padding: 12,
            border: "1px solid #18181b",
            borderRadius: 4,
            color: "#18181b",
            marginBottom: 16,
            fontSize: 13.5,
          }}
        >
          {message}
        </div>
      )}

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
              gap: 12,
            }}
          >
            {[1, 2, 3, 4, 5, 6].map((k) => (
              <div
                key={k}
                style={{ height: 84, background: "#f6f6f7", borderRadius: 4 }}
              />
            ))}
          </div>
          <div style={{ height: 220, background: "#f6f6f7", borderRadius: 4 }} />
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {report && (
            <section
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                gap: 12,
              }}
            >
              {[
                { label: "Điểm khả dụng toàn sàn", val: report.totalAvailablePoints },
                { label: "Điểm đang chờ duyệt", val: report.totalPendingPoints },
                { label: "Điểm đã tiêu / đổi", val: report.totalSpentPoints },
                { label: "Sắp hết hạn (30 ngày)", val: report.expiringSoon30dPoints },
                { label: "Đã hết hạn", val: report.totalExpiredPoints },
                {
                  label: "Nợ điểm âm",
                  val: report.totalNegativeDebtPoints,
                  accent: report.totalNegativeDebtPoints > 0,
                },
              ].map((stat) => (
                <div
                  key={stat.label}
                  style={{
                    padding: 14,
                    border: "1px solid #e4e4e7",
                    borderRadius: 4,
                    background: "#ffffff",
                  }}
                >
                  <div style={{ fontSize: 12.5, color: "#71717a" }}>
                    {stat.label}
                  </div>
                  <div
                    style={{
                      fontSize: 22,
                      fontWeight: 600,
                      marginTop: 4,
                      fontVariantNumeric: "tabular-nums",
                      color: stat.accent ? "#e5482d" : "#18181b",
                    }}
                  >
                    {stat.val} điểm
                  </div>
                </div>
              ))}
            </section>
          )}

          {config && (
            <form
              onSubmit={handleSaveConfig}
              style={{
                padding: 18,
                border: "1px solid #e4e4e7",
                borderRadius: 4,
                background: "#ffffff",
                display: "flex",
                flexDirection: "column",
                gap: 16,
              }}
            >
              <h2 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>
                Cấu hình chính sách điểm và đồng tài trợ
              </h2>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))",
                  gap: 12,
                }}
              >
                <label style={{ fontSize: 13 }}>
                  Giá trị 1 điểm (VND)
                  <input
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        pointValueVnd: Number(e.target.value),
                      })
                    }
                    style={INPUT_STYLE}
                    type="number"
                    value={config.pointValueVnd}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Tỷ lệ tích cơ bản (bps, 100 = 1%)
                  <input
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        earnRateBps: Number(e.target.value),
                      })
                    }
                    style={INPUT_STYLE}
                    type="number"
                    value={config.earnRateBps}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Thời gian giữ Pending (ngày)
                  <input
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        pendingHoldDays: Number(e.target.value),
                      })
                    }
                    style={INPUT_STYLE}
                    type="number"
                    value={config.pendingHoldDays}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Hạn sử dụng điểm (ngày)
                  <input
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        pointExpiryDays: Number(e.target.value),
                      })
                    }
                    style={INPUT_STYLE}
                    type="number"
                    value={config.pointExpiryDays}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Tối thiểu mỗi lần tiêu (điểm)
                  <input
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        minRedeemPoints: Number(e.target.value),
                      })
                    }
                    style={INPUT_STYLE}
                    type="number"
                    value={config.minRedeemPoints}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Trần % tối đa mỗi đơn
                  <input
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        maxRedeemPercent: Number(e.target.value),
                      })
                    }
                    style={INPUT_STYLE}
                    type="number"
                    value={config.maxRedeemPercent}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Sàn tài trợ mặc định (%)
                  <input
                    onChange={(e) => {
                      const p = Math.min(
                        100,
                        Math.max(0, Number(e.target.value)),
                      );
                      setConfig({
                        ...config,
                        defaultPlatformSharePct: p,
                        defaultShopSharePct: 100 - p,
                      });
                    }}
                    style={INPUT_STYLE}
                    type="number"
                    value={config.defaultPlatformSharePct}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Shop tài trợ mặc định (%)
                  <input
                    disabled
                    style={{ ...INPUT_STYLE, background: "#f6f6f7", color: "#71717a" }}
                    type="number"
                    value={config.defaultShopSharePct}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Mã ưu đãi hàng tháng theo hạng
                  <select
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        tierMonthlyVoucherId: e.target.value || null,
                      })
                    }
                    style={INPUT_STYLE}
                    value={config.tierMonthlyVoucherId ?? ""}
                  >
                    <option value="">-- Không chọn --</option>
                    {vouchers.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.code} · {v.title?.vi || v.id.slice(0, 8)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Tier Thresholds & Multipliers */}
              <div
                style={{
                  paddingTop: 14,
                  borderTop: "1px solid #e4e4e7",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div>
                  <h3 style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>
                    Ngưỡng hạng thành viên và hệ số tích điểm
                  </h3>
                  <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "#71717a" }}>
                    Mốc chi tiêu 12 tháng gần nhất (VND) và hệ số nhân điểm thưởng cho từng hạng.
                  </p>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                    gap: 12,
                  }}
                >
                  {TIER_DEFINITIONS.map((tier) => {
                    const thresholdVal =
                      config.tierThresholdsJson?.[tier.code] ??
                      tier.defaultThreshold;
                    const multiplierVal =
                      config.tierMultipliersJson?.[tier.code] ??
                      tier.defaultMultiplier;
                    return (
                      <div
                        key={tier.code}
                        style={{
                          padding: 12,
                          border: "1px solid #e4e4e7",
                          borderRadius: 4,
                          background: "#f6f6f7",
                          display: "flex",
                          flexDirection: "column",
                          gap: 8,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <strong style={{ fontSize: 14 }}>{tier.label}</strong>
                          <span
                            style={{
                              fontSize: 12,
                              color: "#71717a",
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            {formatVnd(thresholdVal)}
                          </span>
                        </div>
                        <label style={{ fontSize: 12.5, color: "#71717a" }}>
                          Mốc chi tiêu 12 tháng (VND)
                          <input
                            disabled={tier.code === "NEW"}
                            min={0}
                            onChange={(e) =>
                              updateTierThreshold(
                                tier.code,
                                Number(e.target.value),
                              )
                            }
                            step={100000}
                            style={{
                              ...INPUT_STYLE,
                              background:
                                tier.code === "NEW" ? "#f6f6f7" : "#ffffff",
                              fontVariantNumeric: "tabular-nums",
                            }}
                            type="number"
                            value={thresholdVal}
                          />
                        </label>
                        <label style={{ fontSize: 12.5, color: "#71717a" }}>
                          Hệ số nhân điểm (×)
                          <input
                            min={0.5}
                            onChange={(e) =>
                              updateTierMultiplier(
                                tier.code,
                                Number(e.target.value),
                              )
                            }
                            step={0.1}
                            style={{
                              ...INPUT_STYLE,
                              fontVariantNumeric: "tabular-nums",
                            }}
                            type="number"
                            value={multiplierVal}
                          />
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <button
                  disabled={savingConfig}
                  style={{
                    minHeight: 44,
                    padding: "0 18px",
                    borderRadius: 4,
                    border: "none",
                    background: "#e5482d",
                    color: "#ffffff",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: savingConfig ? "wait" : "pointer",
                  }}
                  type="submit"
                >
                  {savingConfig ? "Đang lưu..." : "Lưu cấu hình điểm"}
                </button>
              </div>
            </form>
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))",
              gap: 16,
            }}
          >
            {/* Manual Points Adjustment with User Autocomplete */}
            <form
              onSubmit={handleAdjustPoints}
              style={{
                padding: 18,
                border: "1px solid #e4e4e7",
                borderRadius: 4,
                background: "#ffffff",
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <h2 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>
                Cộng / trừ điểm thủ công
              </h2>

              <div style={{ position: "relative" }}>
                <label
                  htmlFor="admin-loyalty-user-search"
                  style={{ fontSize: 13, color: "#18181b" }}
                >
                  Tìm người dùng (email, SĐT hoặc tên)
                </label>
                {selectedUser ? (
                  <div
                    style={{
                      marginTop: 4,
                      padding: "10px 12px",
                      border: "1px solid #18181b",
                      borderRadius: 4,
                      background: "#f6f6f7",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 10,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                        {selectedUser.fullName || selectedUser.email}
                      </div>
                      <div style={{ fontSize: 12, color: "#71717a" }}>
                        {selectedUser.email}
                        {selectedUser.phoneNumber
                          ? ` · ${selectedUser.phoneNumber}`
                          : ""}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedUser(null);
                        setAdjustUserId("");
                        setUserSearchQuery("");
                      }}
                      style={{
                        minHeight: 36,
                        padding: "0 10px",
                        borderRadius: 4,
                        border: "1px solid #e4e4e7",
                        background: "#ffffff",
                        color: "#18181b",
                        fontSize: 12.5,
                        cursor: "pointer",
                        flexShrink: 0,
                      }}
                      type="button"
                    >
                      Đổi người
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      id="admin-loyalty-user-search"
                      onChange={(e) => {
                        setUserSearchQuery(e.target.value);
                        setAdjustUserId(e.target.value);
                      }}
                      placeholder="Nhập email, số điện thoại, họ tên hoặc dán UUID..."
                      style={INPUT_STYLE}
                      type="text"
                      value={userSearchQuery}
                    />
                    {isSearchingUsers && (
                      <div
                        style={{
                          fontSize: 12,
                          color: "#71717a",
                          marginTop: 4,
                        }}
                      >
                        Đang tìm người dùng...
                      </div>
                    )}
                    {userSearchResults.length > 0 && (
                      <div
                        style={{
                          position: "absolute",
                          top: "100%",
                          left: 0,
                          right: 0,
                          marginTop: 4,
                          background: "#ffffff",
                          border: "1px solid #e4e4e7",
                          borderRadius: 4,
                          boxShadow: "0 4px 12px rgba(24, 24, 27, 0.08)",
                          zIndex: 40,
                          maxHeight: 240,
                          overflowY: "auto",
                        }}
                      >
                        {userSearchResults.map((u) => (
                          <button
                            key={u.id}
                            onClick={() => {
                              setSelectedUser(u);
                              setAdjustUserId(u.id);
                              setUserSearchQuery(u.email);
                              setUserSearchResults([]);
                            }}
                            style={{
                              width: "100%",
                              padding: "10px 12px",
                              border: "none",
                              borderBottom: "1px solid #f6f6f7",
                              background: "#ffffff",
                              textAlign: "left",
                              cursor: "pointer",
                              display: "flex",
                              flexDirection: "column",
                              gap: 2,
                            }}
                            type="button"
                          >
                            <span
                              style={{
                                fontSize: 13.5,
                                fontWeight: 600,
                                color: "#18181b",
                              }}
                            >
                              {u.fullName || u.email}
                            </span>
                            <span style={{ fontSize: 12, color: "#71717a" }}>
                              {u.email}
                              {u.phoneNumber ? ` · ${u.phoneNumber}` : ""} ·{" "}
                              {u.id.slice(0, 8)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>

              <label style={{ fontSize: 13 }}>
                Số điểm (+ để cộng, - để trừ)
                <input
                  onChange={(e) => setAdjustDelta(e.target.value)}
                  placeholder="Ví dụ: 50 hoặc -20"
                  required
                  style={{ ...INPUT_STYLE, fontVariantNumeric: "tabular-nums" }}
                  type="number"
                  value={adjustDelta}
                />
              </label>

              <label style={{ fontSize: 13 }}>
                Lý do điều chỉnh (bắt buộc lưu log)
                <input
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Ví dụ: Bồi thường sự cố giao hàng đơn #..."
                  required
                  style={INPUT_STYLE}
                  type="text"
                  value={adjustReason}
                />
              </label>

              <button
                disabled={savingAdjust}
                style={{
                  minHeight: 44,
                  borderRadius: 4,
                  border: "1px solid #18181b",
                  background: "#ffffff",
                  color: "#18181b",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: savingAdjust ? "wait" : "pointer",
                }}
                type="submit"
              >
                {savingAdjust ? "Đang cập nhật..." : "Thực hiện điều chỉnh"}
              </button>
            </form>

            {/* Reward Create / Edit Form */}
            <form
              onSubmit={handleSaveReward}
              style={{
                padding: 18,
                border: "1px solid #e4e4e7",
                borderRadius: 4,
                background: "#ffffff",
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
                  gap: 8,
                }}
              >
                <h2 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>
                  {editingRewardId
                    ? "Chỉnh sửa ưu đãi đổi điểm"
                    : "Thêm ưu đãi đổi điểm lấy voucher"}
                </h2>
                {editingRewardId && (
                  <button
                    onClick={resetRewardForm}
                    style={{
                      minHeight: 36,
                      padding: "0 10px",
                      borderRadius: 4,
                      border: "1px solid #e4e4e7",
                      background: "#ffffff",
                      color: "#71717a",
                      fontSize: 12.5,
                      cursor: "pointer",
                    }}
                    type="button"
                  >
                    Hủy sửa
                  </button>
                )}
              </div>

              <label style={{ fontSize: 13 }}>
                Chọn voucher
                <select
                  disabled={Boolean(editingRewardId)}
                  onChange={(e) => {
                    const v = vouchers.find((x) => x.id === e.target.value);
                    setRewardVoucherId(e.target.value);
                    if (v) setRewardTitle(v.title?.vi || v.code);
                  }}
                  style={{
                    ...INPUT_STYLE,
                    background: editingRewardId ? "#f6f6f7" : "#ffffff",
                  }}
                  value={rewardVoucherId}
                >
                  <option value="">-- Chọn voucher --</option>
                  {vouchers.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.code} · {v.title?.vi || v.id.slice(0, 8)}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ fontSize: 13 }}>
                Tên ưu đãi hiển thị cho khách
                <input
                  onChange={(e) => setRewardTitle(e.target.value)}
                  placeholder="Ví dụ: Voucher giảm 30.000₫ toàn sàn"
                  required
                  style={INPUT_STYLE}
                  type="text"
                  value={rewardTitle}
                />
              </label>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
                  gap: 8,
                }}
              >
                <label style={{ fontSize: 12.5 }}>
                  Điểm cần đổi
                  <input
                    min={1}
                    onChange={(e) => setRewardPointsCost(e.target.value)}
                    required
                    style={{
                      ...INPUT_STYLE,
                      fontVariantNumeric: "tabular-nums",
                    }}
                    type="number"
                    value={rewardPointsCost}
                  />
                </label>
                <label style={{ fontSize: 12.5 }}>
                  Tồn kho (trống = ∞)
                  <input
                    min={0}
                    onChange={(e) => setRewardStock(e.target.value)}
                    placeholder="Không giới hạn"
                    style={{
                      ...INPUT_STYLE,
                      fontVariantNumeric: "tabular-nums",
                    }}
                    type="number"
                    value={rewardStock}
                  />
                </label>
                <label style={{ fontSize: 12.5 }}>
                  Giới hạn / khách
                  <input
                    min={1}
                    onChange={(e) => setRewardPerUserLimit(e.target.value)}
                    required
                    style={{
                      ...INPUT_STYLE,
                      fontVariantNumeric: "tabular-nums",
                    }}
                    type="number"
                    value={rewardPerUserLimit}
                  />
                </label>
              </div>

              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13.5,
                  cursor: "pointer",
                }}
              >
                <input
                  checked={rewardActive}
                  onChange={(e) => setRewardActive(e.target.checked)}
                  type="checkbox"
                />
                <span>Đang hoạt động (hiển thị cho khách đổi điểm)</span>
              </label>

              <button
                disabled={savingReward}
                style={{
                  minHeight: 44,
                  borderRadius: 4,
                  border: "none",
                  background: "#e5482d",
                  color: "#ffffff",
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: savingReward ? "wait" : "pointer",
                }}
                type="submit"
              >
                {savingReward
                  ? "Đang lưu..."
                  : editingRewardId
                    ? "Cập nhật ưu đãi"
                    : "Lưu ưu đãi đổi điểm"}
              </button>
            </form>
          </div>

          {report && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 16,
              }}
            >
              {/* Rewards Management Table */}
              <section
                style={{
                  padding: 18,
                  border: "1px solid #e4e4e7",
                  borderRadius: 4,
                  background: "#ffffff",
                }}
              >
                <h2 style={{ fontSize: 18, fontWeight: 600, marginTop: 0 }}>
                  Danh mục ưu đãi đổi điểm ({report.rewards?.length ?? 0})
                </h2>
                {!report.rewards || report.rewards.length === 0 ? (
                  <p style={{ fontSize: 13.5, color: "#71717a", margin: 0 }}>
                    Chưa có ưu đãi đổi điểm nào. Thêm ưu đãi mới ở biểu mẫu phía trên.
                  </p>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Mã voucher</th>
                          <th>Tên ưu đãi</th>
                          <th>Điểm đổi</th>
                          <th>Giới hạn / khách</th>
                          <th>Tồn kho</th>
                          <th>Trạng thái</th>
                          <th>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.rewards.map((rw) => (
                          <tr key={rw.id}>
                            <td>
                              <strong>{rw.voucherCode}</strong>
                            </td>
                            <td>{rw.title}</td>
                            <td style={{ fontVariantNumeric: "tabular-nums" }}>
                              {rw.pointsCost} điểm
                            </td>
                            <td style={{ fontVariantNumeric: "tabular-nums" }}>
                              {rw.perUserLimit ?? 3} lần
                            </td>
                            <td style={{ fontVariantNumeric: "tabular-nums" }}>
                              {rw.stock ?? "Không giới hạn"}
                            </td>
                            <td>
                              <span
                                style={{
                                  display: "inline-block",
                                  padding: "3px 8px",
                                  borderRadius: 999,
                                  fontSize: 12,
                                  fontWeight: 600,
                                  background: "#f6f6f7",
                                  color: rw.active ? "#18181b" : "#71717a",
                                  border: "1px solid #e4e4e7",
                                }}
                              >
                                {rw.active ? "Đang hoạt động" : "Tạm dừng"}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: "flex", gap: 6 }}>
                                <button
                                  onClick={() => handleStartEditReward(rw)}
                                  style={{
                                    minHeight: 34,
                                    padding: "0 10px",
                                    borderRadius: 4,
                                    border: "1px solid #18181b",
                                    background: "#ffffff",
                                    color: "#18181b",
                                    fontSize: 12.5,
                                    fontWeight: 600,
                                    cursor: "pointer",
                                  }}
                                  type="button"
                                >
                                  Sửa
                                </button>
                                <button
                                  disabled={togglingRewardId === rw.id}
                                  onClick={() =>
                                    void handleToggleRewardActive(rw)
                                  }
                                  style={{
                                    minHeight: 34,
                                    padding: "0 10px",
                                    borderRadius: 4,
                                    border: "1px solid #e4e4e7",
                                    background: "#ffffff",
                                    color: rw.active ? "#e5482d" : "#18181b",
                                    fontSize: 12.5,
                                    fontWeight: 600,
                                    cursor:
                                      togglingRewardId === rw.id
                                        ? "wait"
                                        : "pointer",
                                  }}
                                  type="button"
                                >
                                  {togglingRewardId === rw.id
                                    ? "..."
                                    : rw.active
                                      ? "Tạm dừng"
                                      : "Kích hoạt"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Filterable Adjustment Audit History */}
              <section
                style={{
                  padding: 18,
                  border: "1px solid #e4e4e7",
                  borderRadius: 4,
                  background: "#ffffff",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 12,
                    marginBottom: 12,
                  }}
                >
                  <h2 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>
                    Lịch sử điều chỉnh điểm gần đây ({filteredAdjustments.length})
                  </h2>
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      flexWrap: "wrap",
                      alignItems: "center",
                    }}
                  >
                    <input
                      aria-label="Tìm theo ghi chú điều chỉnh"
                      onChange={(e) => setAdjSearch(e.target.value)}
                      placeholder="Lọc theo ghi chú..."
                      style={{
                        minHeight: 38,
                        padding: "0 10px",
                        border: "1px solid #e4e4e7",
                        borderRadius: 4,
                        fontSize: 13,
                        minWidth: 200,
                      }}
                      type="text"
                      value={adjSearch}
                    />
                    <select
                      aria-label="Lọc loại biến động"
                      onChange={(e) =>
                        setAdjDirection(
                          e.target.value as "ALL" | "PLUS" | "MINUS",
                        )
                      }
                      style={{
                        minHeight: 38,
                        padding: "0 10px",
                        border: "1px solid #e4e4e7",
                        borderRadius: 4,
                        fontSize: 13,
                        background: "#ffffff",
                      }}
                      value={adjDirection}
                    >
                      <option value="ALL">Tất cả biến động</option>
                      <option value="PLUS">Chỉ cộng điểm (+)</option>
                      <option value="MINUS">Chỉ trừ điểm (-)</option>
                    </select>
                  </div>
                </div>

                {filteredAdjustments.length === 0 ? (
                  <p style={{ fontSize: 13.5, color: "#71717a", margin: 0 }}>
                    Không có bản ghi điều chỉnh điểm phù hợp.
                  </p>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Biến động</th>
                          <th>Số dư sau</th>
                          <th>Ghi chú</th>
                          <th>Thời gian</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredAdjustments.map((adj) => (
                          <tr key={adj.id}>
                            <td
                              style={{
                                fontWeight: 600,
                                fontVariantNumeric: "tabular-nums",
                                color:
                                  adj.deltaPoints >= 0 ? "#18181b" : "#e5482d",
                              }}
                            >
                              {adj.deltaPoints >= 0
                                ? `+${adj.deltaPoints}`
                                : adj.deltaPoints}{" "}
                              điểm
                            </td>
                            <td style={{ fontVariantNumeric: "tabular-nums" }}>
                              {adj.balanceAfter}
                            </td>
                            <td>{adj.note}</td>
                            <td
                              style={{
                                fontSize: 12.5,
                                color: "#71717a",
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              {new Date(adj.createdAt).toLocaleString("vi-VN")}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
