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

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";
import { useDialogA11y } from "@/lib/use-dialog-a11y";

const TIER_DEFINITIONS = [
  { code: "NEW", labelVi: "Thành viên mới", labelEn: "New Member", defaultThreshold: 0 },
  { code: "SILVER", labelVi: "Hạng Bạc", labelEn: "Silver Tier", defaultThreshold: 3_000_000 },
  { code: "GOLD", labelVi: "Hạng Vàng", labelEn: "Gold Tier", defaultThreshold: 10_000_000 },
  { code: "DIAMOND", labelVi: "Hạng Kim Cương", labelEn: "Diamond Tier", defaultThreshold: 30_000_000 },
] as const;

function isSelectableActiveVoucher(v: {
  status?: string;
  adminSuspended?: boolean;
  endsAt?: string;
}): boolean {
  if (v.adminSuspended) return false;
  if (v.status && v.status !== "ACTIVE") return false;
  if (v.endsAt) {
    const endMs = Date.parse(v.endsAt);
    if (Number.isFinite(endMs) && endMs <= Date.now()) return false;
  }
  return true;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRewardVoucherUnavailable(
  rw: AdminLoyaltyReport["rewards"][number],
): boolean {
  if (rw.voucherAdminSuspended) return true;
  if (rw.voucherStatus && rw.voucherStatus !== "ACTIVE") return true;
  if (rw.voucherEndsAt) {
    const endMs = Date.parse(rw.voucherEndsAt);
    if (Number.isFinite(endMs) && endMs <= Date.now()) return true;
  }
  return false;
}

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
  const { locale, tx } = useI18n();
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
  const [error, setError] = useState<string | null>(null);

  // Manual adjustment state + user autocomplete search
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [userSearchResults, setUserSearchResults] = useState<AdminUser[]>([]);
  const [isSearchingUsers, setIsSearchingUsers] = useState(false);
  const [hasSearchedUsers, setHasSearchedUsers] = useState(false);
  const [userSearchError, setUserSearchError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [adjustUserId, setAdjustUserId] = useState("");
  const [adjustDelta, setAdjustDelta] = useState("10");
  const [adjustReason, setAdjustReason] = useState("");

  // Reward create state
  const [rewardVoucherId, setRewardVoucherId] = useState("");
  const [rewardTitle, setRewardTitle] = useState("");
  const [rewardPointsCost, setRewardPointsCost] = useState("20");
  const [rewardStock, setRewardStock] = useState("100");
  const [rewardPerUserLimit, setRewardPerUserLimit] = useState("3");
  const [rewardActive, setRewardActive] = useState(true);

  // Reward edit popup state
  const editDialogRef = useRef<HTMLDivElement>(null);
  const editTitleInputRef = useRef<HTMLInputElement>(null);
  const [editingReward, setEditingReward] = useState<
    AdminLoyaltyReport["rewards"][number] | null
  >(null);
  const [editTitle, setEditTitle] = useState("");
  const [editPointsCost, setEditPointsCost] = useState("20");
  const [editStock, setEditStock] = useState("");
  const [editPerUserLimit, setEditPerUserLimit] = useState("3");
  const [editActive, setEditActive] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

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
      const rawVouchers = (vRes.items ?? []) as Array<{
        id: string;
        code: string;
        title?: Record<string, string>;
        status?: string;
        adminSuspended?: boolean;
        endsAt?: string;
      }>;
      const activeVouchers = rawVouchers.filter(isSelectableActiveVoucher);
      setConfig(cfg);
      setReport(rep);
      setVouchers(activeVouchers);
      if (activeVouchers[0]) {
        setRewardVoucherId((cur) =>
          activeVouchers.some((v) => v.id === cur) ? cur : activeVouchers[0].id,
        );
        setRewardTitle(
          (cur) => cur || activeVouchers[0].title?.vi || activeVouchers[0].code,
        );
      } else {
        setRewardVoucherId("");
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : tx(
              "Không thể tải dữ liệu cấu hình điểm.",
              "Unable to load loyalty configuration.",
            );
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [tx]);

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
        setHasSearchedUsers(false);
        setUserSearchError(null);
      }, 0);
      return () => clearTimeout(clearTimer);
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearchingUsers(true);
      setHasSearchedUsers(false);
      setUserSearchError(null);
      try {
        const res = await adminGetUsers({ search: q, limit: 8, page: 1 });
        if (!cancelled) {
          setUserSearchResults(res.items ?? []);
          setHasSearchedUsers(true);
        }
      } catch (err) {
        if (!cancelled) {
          setUserSearchResults([]);
          setHasSearchedUsers(true);
          setUserSearchError(
            err instanceof Error
              ? err.message
              : tx(
                  "Không thể tìm kiếm danh sách người dùng.",
                  "Unable to search users.",
                ),
          );
        }
      } finally {
        if (!cancelled) setIsSearchingUsers(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userSearchQuery, selectedUser, tx]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setSavingConfig(true);
    try {
      const updated = await updateAdminLoyaltyConfig({
        pointValueVnd: config.pointValueVnd,
        minRedeemPoints: config.minRedeemPoints,
        maxRedeemPercent: config.maxRedeemPercent,
        defaultPlatformSharePct: config.defaultPlatformSharePct,
        defaultShopSharePct: config.defaultShopSharePct,
        tierThresholdsJson: config.tierThresholdsJson,
      });
      setConfig(updated);
      toast.success(
        tx(
          "Đã lưu cấu hình chính sách điểm tích lũy và ngưỡng hạng.",
          "Saved loyalty policy and tier thresholds.",
        ),
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Lưu cấu hình thất bại.", "Failed to save configuration."),
      );
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAdjustPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedUser?.id || adjustUserId.trim();
    if (!targetId) {
      toast.error(
        tx(
          "Vui lòng tìm và chọn người dùng (hoặc nhập UUID hợp lệ).",
          "Please search and select a user (or enter a valid UUID).",
        ),
      );
      return;
    }
    if (!selectedUser && !UUID_PATTERN.test(targetId)) {
      toast.error(
        tx(
          "Vui lòng bấm chọn người dùng từ danh sách gợi ý hoặc dán đúng UUID.",
          "Please select a user from the search suggestions or paste a valid UUID.",
        ),
      );
      return;
    }
    const delta = Number(adjustDelta);
    if (!Number.isSafeInteger(delta) || delta === 0) {
      toast.error(
        tx(
          "Số điểm điều chỉnh phải là số nguyên khác 0.",
          "Adjustment points must be a non-zero integer.",
        ),
      );
      return;
    }
    const reason = adjustReason.trim();
    if (!reason) {
      toast.error(
        tx("Vui lòng nhập lý do điều chỉnh.", "Please enter an adjustment reason."),
      );
      return;
    }
    setSavingAdjust(true);
    try {
      await adjustAdminUserPoints({
        userId: targetId,
        deltaPoints: delta,
        reason,
      });
      setAdjustReason("");
      toast.success(
        tx(
          `Đã ${delta > 0 ? `cộng +${delta}` : `trừ ${delta}`} điểm cho ${selectedUser?.email || targetId}.`,
          `Adjusted ${delta > 0 ? `+${delta}` : delta} points for ${selectedUser?.email || targetId}.`,
        ),
      );
      await loadAll();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Không thể điều chỉnh điểm.", "Unable to adjust points."),
      );
    } finally {
      setSavingAdjust(false);
    }
  };

  const resetRewardForm = () => {
    const first = vouchers[0];
    setRewardVoucherId(first?.id ?? "");
    setRewardTitle(
      first
        ? (locale === "en" ? first.title?.en || first.title?.vi : first.title?.vi || first.title?.en) ||
            first.code
        : "",
    );
    setRewardPointsCost("20");
    setRewardStock("100");
    setRewardPerUserLimit("3");
    setRewardActive(true);
  };

  useDialogA11y({
    open: Boolean(editingReward),
    busy: savingEdit,
    onClose: () => setEditingReward(null),
    dialogRef: editDialogRef,
    initialFocusRef: editTitleInputRef,
  });

  useEffect(() => {
    if (!editingReward) return;
    editTitleInputRef.current?.focus();
  }, [editingReward]);

  const handleStartEditReward = (
    rw: AdminLoyaltyReport["rewards"][number],
  ) => {
    setEditingReward(rw);
    setEditTitle(rw.title);
    setEditPointsCost(String(rw.pointsCost));
    setEditStock(
      rw.stock !== null && rw.stock !== undefined ? String(rw.stock) : "",
    );
    setEditPerUserLimit(String(rw.perUserLimit ?? 3));
    setEditActive(Boolean(rw.active));
  };

  const updateRewardRow = (
    id: string,
    changes: Partial<AdminLoyaltyReport["rewards"][number]>,
  ) => {
    setReport(
      (current) =>
        current && {
          ...current,
          rewards: current.rewards.map((reward) =>
            reward.id === id ? { ...reward, ...changes } : reward,
          ),
        },
    );
  };

  const handleToggleRewardActive = async (
    rw: AdminLoyaltyReport["rewards"][number],
  ) => {
    setTogglingRewardId(rw.id);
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
      updateRewardRow(rw.id, { active: !rw.active });
      if (editingReward?.id === rw.id) setEditActive(!rw.active);
      toast.success(
        !rw.active
          ? tx(
              `Đã kích hoạt ưu đãi đổi điểm ${rw.voucherCode}.`,
              `Activated reward ${rw.voucherCode}.`,
            )
          : tx(
              `Đã tạm dừng ưu đãi đổi điểm ${rw.voucherCode}.`,
              `Paused reward ${rw.voucherCode}.`,
            ),
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx(
              "Không thể cập nhật trạng thái ưu đãi.",
              "Unable to update reward status.",
            ),
      );
    } finally {
      setTogglingRewardId(null);
    }
  };

  const handleSaveReward = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenVoucher = vouchers.find((v) => v.id === rewardVoucherId);
    const existingReward = report?.rewards?.find(
      (r) => r.voucherId === rewardVoucherId,
    );
    const voucherId = chosenVoucher?.id || existingReward?.voucherId;
    const voucherCode = chosenVoucher?.code || existingReward?.voucherCode;
    if (!voucherId || !voucherCode) {
      toast.error(
        tx("Vui lòng chọn mã voucher hợp lệ.", "Please select a valid voucher."),
      );
      return;
    }

    const pointsCost = Number(rewardPointsCost);
    const perUserLimit = Math.max(1, Number(rewardPerUserLimit) || 1);
    if (!Number.isFinite(pointsCost) || pointsCost <= 0) {
      toast.error(
        tx("Số điểm cần đổi phải lớn hơn 0.", "Points cost must be greater than 0."),
      );
      return;
    }

    setSavingReward(true);
    try {
      const reward = {
        voucherId,
        voucherCode,
        title: rewardTitle.trim() || voucherCode,
        pointsCost,
        stock: rewardStock.trim() !== "" ? Number(rewardStock) : null,
        perUserLimit,
        active: rewardActive,
      };
      await upsertAdminLoyaltyReward(reward);
      toast.success(
        tx(
          `Đã thêm ưu đãi đổi điểm ${voucherCode}.`,
          `Added reward ${voucherCode}.`,
        ),
      );
      resetRewardForm();
      if (existingReward) {
        updateRewardRow(existingReward.id, reward);
      } else {
        await loadAll();
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Không thể lưu ưu đãi.", "Unable to save reward."),
      );
    } finally {
      setSavingReward(false);
    }
  };

  const handleUpdateEditingReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReward) return;
    const pointsCost = Number(editPointsCost);
    const perUserLimit = Math.max(1, Number(editPerUserLimit) || 1);
    if (!Number.isFinite(pointsCost) || pointsCost <= 0) {
      toast.error(
        tx("Số điểm cần đổi phải lớn hơn 0.", "Points cost must be greater than 0."),
      );
      return;
    }
    setSavingEdit(true);
    try {
      const patch = {
        voucherId: editingReward.voucherId,
        voucherCode: editingReward.voucherCode,
        title: editTitle.trim() || editingReward.voucherCode,
        pointsCost,
        stock: editStock.trim() !== "" ? Number(editStock) : null,
        perUserLimit,
        active: editActive,
      };
      await upsertAdminLoyaltyReward(patch);
      updateRewardRow(editingReward.id, patch);
      toast.success(
        tx(
          `Đã cập nhật ưu đãi đổi điểm ${editingReward.voucherCode}.`,
          `Updated reward ${editingReward.voucherCode}.`,
        ),
      );
      setEditingReward(null);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Không thể cập nhật ưu đãi.", "Unable to update reward."),
      );
    } finally {
      setSavingEdit(false);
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

  const dateLocale = locale === "en" ? "en-US" : "vi-VN";

  return (
    <main style={{ padding: "clamp(16px, 3vw, 24px)", maxWidth: 1160, color: "#18181b" }}>
      <h1 style={{ fontSize: 24, fontWeight: 600, margin: "0 0 4px" }}>
        {tx(
          "Quản lý điểm tích lũy và hạng thành viên",
          "Loyalty Points & Membership Tiers",
        )}
      </h1>
      <p style={{ margin: "0 0 20px", fontSize: 14, color: "#71717a" }}>
        {tx(
          "Cấu hình quy đổi, giới hạn tiêu điểm, ngưỡng hạng thành viên, đồng tài trợ và ưu đãi đổi điểm.",
          "Configure point conversion, redemption limits, membership tier thresholds, co-funding, and reward vouchers.",
        )}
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
              {tx("Thử lại", "Retry")}
            </button>
          )}
        </div>
      )}

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div style={{ height: 220, background: "#f6f6f7", borderRadius: 4 }} />
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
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
                {tx(
                  "Cấu hình chính sách điểm và đồng tài trợ",
                  "Points Policy & Co-Funding",
                )}
              </h2>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(195px, 1fr))",
                  gap: 12,
                }}
              >
                <label style={{ fontSize: 13 }}>
                  {tx("Giá trị 1 điểm (VND)", "Value per point (VND)")}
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
                  {tx("Tối thiểu mỗi lần tiêu (điểm)", "Min points per redemption")}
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
                  {tx("Trần % tối đa mỗi đơn", "Max % discount per order")}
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
                  {tx("Sàn tài trợ mặc định (%)", "Default platform share (%)")}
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
                  {tx("Shop tài trợ mặc định (%)", "Default shop share (%)")}
                  <input
                    disabled
                    style={{ ...INPUT_STYLE, background: "#f6f6f7", color: "#71717a" }}
                    type="number"
                    value={config.defaultShopSharePct}
                  />
                </label>
              </div>

              {/* Tier Thresholds */}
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
                    {tx("Ngưỡng hạng thành viên", "Membership Tier Thresholds")}
                  </h3>
                  <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "#71717a" }}>
                    {tx(
                      "Mốc chi tiêu 12 tháng gần nhất (VND) để xét nâng hạng thành viên.",
                      "Rolling 12-month spend (VND) required to qualify for each tier.",
                    )}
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
                          <strong style={{ fontSize: 14 }}>
                            {tx(tier.labelVi, tier.labelEn)}
                          </strong>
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
                          {tx("Mốc chi tiêu 12 tháng (VND)", "12-month spend (VND)")}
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
                  {savingConfig
                    ? tx("Đang lưu...", "Saving...")
                    : tx("Lưu cấu hình điểm", "Save loyalty config")}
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
                {tx("Cộng / trừ điểm thủ công", "Manual Point Adjustment")}
              </h2>

              <div style={{ position: "relative" }}>
                <label
                  htmlFor="admin-loyalty-user-search"
                  style={{ fontSize: 13, color: "#18181b" }}
                >
                  {tx(
                    "Tìm người dùng (email, SĐT hoặc tên)",
                    "Find user (email, phone, or name)",
                  )}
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
                      {tx("Đổi người", "Change user")}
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
                      placeholder={tx(
                        "Nhập email, số điện thoại, họ tên hoặc dán UUID...",
                        "Enter email, phone, full name, or paste UUID...",
                      )}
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
                        {tx("Đang tìm người dùng...", "Searching users...")}
                      </div>
                    )}
                    {userSearchError && !isSearchingUsers && (
                      <div
                        style={{
                          fontSize: 12,
                          color: "#e5482d",
                          marginTop: 4,
                        }}
                      >
                        {userSearchError}
                      </div>
                    )}
                    {hasSearchedUsers &&
                      !isSearchingUsers &&
                      !userSearchError &&
                      userSearchResults.length === 0 &&
                      !UUID_PATTERN.test(userSearchQuery.trim()) && (
                        <div
                          style={{
                            fontSize: 12,
                            color: "#71717a",
                            marginTop: 4,
                          }}
                        >
                          {tx(
                            "Không tìm thấy người dùng phù hợp.",
                            "No matching users found.",
                          )}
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
                {tx(
                  "Số điểm (+ để cộng, - để trừ)",
                  "Points (+ to add, - to deduct)",
                )}
                <input
                  onChange={(e) => setAdjustDelta(e.target.value)}
                  placeholder={tx("Ví dụ: 50 hoặc -20", "e.g. 50 or -20")}
                  required
                  style={{ ...INPUT_STYLE, fontVariantNumeric: "tabular-nums" }}
                  type="number"
                  value={adjustDelta}
                />
              </label>

              <label style={{ fontSize: 13 }}>
                {tx(
                  "Lý do điều chỉnh (bắt buộc lưu log)",
                  "Adjustment reason (required for audit log)",
                )}
                <input
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder={tx(
                    "Ví dụ: Bồi thường sự cố giao hàng đơn #...",
                    "e.g. Compensation for delivery issue on order #...",
                  )}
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
                {savingAdjust
                  ? tx("Đang cập nhật...", "Updating...")
                  : tx("Thực hiện điều chỉnh", "Apply adjustment")}
              </button>
            </form>

            {/* Reward Create Form */}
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
              <h2 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>
                {tx(
                  "Thêm ưu đãi đổi điểm lấy voucher",
                  "Add Point-to-Voucher Reward",
                )}
              </h2>

              <label style={{ fontSize: 13 }}>
                {tx("Chọn voucher", "Select voucher")}
                <select
                  onChange={(e) => {
                    const v = vouchers.find((x) => x.id === e.target.value);
                    setRewardVoucherId(e.target.value);
                    if (v) {
                      setRewardTitle(
                        (locale === "en"
                          ? v.title?.en || v.title?.vi
                          : v.title?.vi || v.title?.en) || v.code,
                      );
                    }
                  }}
                  style={INPUT_STYLE}
                  value={rewardVoucherId}
                >
                  <option value="">
                    {vouchers.length === 0
                      ? tx(
                          "-- Không có voucher đang hoạt động --",
                          "-- No active vouchers available --",
                        )
                      : tx("-- Chọn voucher --", "-- Select voucher --")}
                  </option>
                  {vouchers.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.code} ·{" "}
                      {(locale === "en"
                        ? v.title?.en || v.title?.vi
                        : v.title?.vi || v.title?.en) || v.id.slice(0, 8)}
                    </option>
                  ))}
                </select>
                {vouchers.length === 0 && (
                  <span
                    style={{
                      display: "block",
                      marginTop: 4,
                      fontSize: 12,
                      color: "#71717a",
                    }}
                  >
                    {tx(
                      "Chỉ voucher đang hoạt động (ACTIVE) mới được thêm vào danh mục đổi điểm.",
                      "Only ACTIVE vouchers can be added to the point reward catalog.",
                    )}
                  </span>
                )}
              </label>

              <label style={{ fontSize: 13 }}>
                {tx("Tên ưu đãi hiển thị cho khách", "Customer-facing reward title")}
                <input
                  onChange={(e) => setRewardTitle(e.target.value)}
                  placeholder={tx(
                    "Ví dụ: Voucher giảm 30.000₫ toàn sàn",
                    "e.g. 30,000₫ platform-wide voucher",
                  )}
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
                  {tx("Điểm cần đổi", "Points cost")}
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
                  {tx("Tồn kho (trống = ∞)", "Stock (blank = ∞)")}
                  <input
                    min={0}
                    onChange={(e) => setRewardStock(e.target.value)}
                    placeholder={tx("Không giới hạn", "Unlimited")}
                    style={{
                      ...INPUT_STYLE,
                      fontVariantNumeric: "tabular-nums",
                    }}
                    type="number"
                    value={rewardStock}
                  />
                </label>
                <label style={{ fontSize: 12.5 }}>
                  {tx("Giới hạn / khách", "Limit / user")}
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
                <span>
                  {tx(
                    "Đang hoạt động (hiển thị cho khách đổi điểm)",
                    "Active (visible for customers to redeem)",
                  )}
                </span>
              </label>

              <button
                disabled={savingReward || togglingRewardId !== null}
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
                  ? tx("Đang lưu...", "Saving...")
                  : tx("Lưu ưu đãi đổi điểm", "Save reward")}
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
                  {tx("Danh mục ưu đãi đổi điểm", "Reward Catalog")} (
                  {report.rewards?.length ?? 0})
                </h2>
                {!report.rewards || report.rewards.length === 0 ? (
                  <p style={{ fontSize: 13.5, color: "#71717a", margin: 0 }}>
                    {tx(
                      "Chưa có ưu đãi đổi điểm nào. Thêm ưu đãi mới ở biểu mẫu phía trên.",
                      "No rewards configured yet. Add one using the form above.",
                    )}
                  </p>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>{tx("Mã voucher", "Voucher code")}</th>
                          <th>{tx("Tên ưu đãi", "Reward title")}</th>
                          <th>{tx("Điểm đổi", "Points")}</th>
                          <th>{tx("Giới hạn / khách", "Limit / user")}</th>
                          <th>{tx("Tồn kho", "Stock")}</th>
                          <th>{tx("Trạng thái", "Status")}</th>
                          <th>{tx("Thao tác", "Actions")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.rewards.map((rw) => {
                          const voucherUnavailable = isRewardVoucherUnavailable(rw);
                          return (
                          <tr key={rw.id}>
                            <td>
                              <strong>{rw.voucherCode}</strong>
                            </td>
                            <td>{rw.title}</td>
                            <td style={{ fontVariantNumeric: "tabular-nums" }}>
                              {rw.pointsCost} {tx("điểm", "pts")}
                            </td>
                            <td style={{ fontVariantNumeric: "tabular-nums" }}>
                              {rw.perUserLimit ?? 3} {tx("lần", "times")}
                            </td>
                            <td style={{ fontVariantNumeric: "tabular-nums" }}>
                              {rw.stock ?? tx("Không giới hạn", "Unlimited")}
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
                                  color: voucherUnavailable
                                    ? "#e5482d"
                                    : rw.active
                                      ? "#18181b"
                                      : "#71717a",
                                  border: "1px solid #e4e4e7",
                                }}
                              >
                                {voucherUnavailable
                                  ? tx(
                                      "Voucher tạm dừng (đã ẩn)",
                                      "Voucher unavailable (hidden)",
                                    )
                                  : rw.active
                                    ? tx("Đang hoạt động", "Active")
                                    : tx("Tạm dừng", "Paused")}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: "flex", gap: 6 }}>
                                <button
                                  disabled={savingReward || togglingRewardId !== null}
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
                                  {tx("Sửa", "Edit")}
                                </button>
                                <button
                                  disabled={savingReward || togglingRewardId !== null}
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
                                      ? tx("Tạm dừng", "Pause")
                                      : tx("Kích hoạt", "Activate")}
                                </button>
                              </div>
                            </td>
                          </tr>
                          );
                        })}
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
                    {tx(
                      "Lịch sử điều chỉnh điểm gần đây",
                      "Recent Point Adjustments",
                    )}{" "}
                    ({filteredAdjustments.length})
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
                      aria-label={tx(
                        "Tìm theo ghi chú điều chỉnh",
                        "Filter by adjustment note",
                      )}
                      onChange={(e) => setAdjSearch(e.target.value)}
                      placeholder={tx("Lọc theo ghi chú...", "Filter by note...")}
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
                      aria-label={tx("Lọc loại biến động", "Filter adjustment type")}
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
                      <option value="ALL">
                        {tx("Tất cả biến động", "All adjustments")}
                      </option>
                      <option value="PLUS">
                        {tx("Chỉ cộng điểm (+)", "Additions only (+)")}
                      </option>
                      <option value="MINUS">
                        {tx("Chỉ trừ điểm (-)", "Deductions only (-)")}
                      </option>
                    </select>
                  </div>
                </div>

                {filteredAdjustments.length === 0 ? (
                  <p style={{ fontSize: 13.5, color: "#71717a", margin: 0 }}>
                    {tx(
                      "Không có bản ghi điều chỉnh điểm phù hợp.",
                      "No matching point adjustment records.",
                    )}
                  </p>
                ) : (
                  <div className="admin-table-wrap">
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>{tx("Biến động", "Change")}</th>
                          <th>{tx("Số dư sau", "Balance after")}</th>
                          <th>{tx("Ghi chú", "Note")}</th>
                          <th>{tx("Thời gian", "Timestamp")}</th>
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
                              {tx("điểm", "pts")}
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
                              {new Date(adj.createdAt).toLocaleString(dateLocale)}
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

      {editingReward && (
        <div
          aria-labelledby="edit-loyalty-reward-title"
          aria-modal="true"
          onClick={() => {
            if (!savingEdit) setEditingReward(null);
          }}
          role="dialog"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
            background: "rgba(15, 23, 42, 0.45)",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            ref={editDialogRef}
            style={{
              width: "100%",
              maxWidth: 480,
              background: "#ffffff",
              borderRadius: 4,
              border: "1px solid #e4e4e7",
              padding: 20,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <h2
                id="edit-loyalty-reward-title"
                style={{ margin: 0, fontSize: 18, fontWeight: 600 }}
              >
                {tx("Chỉnh sửa ưu đãi đổi điểm", "Edit Point Reward")}
              </h2>
              <button
                aria-label={tx("Đóng", "Close")}
                disabled={savingEdit}
                onClick={() => setEditingReward(null)}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: 4,
                  border: "1px solid #e4e4e7",
                  background: "#ffffff",
                  color: "#18181b",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.5"
                  viewBox="0 0 24 24"
                  width="18"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <form
              onSubmit={handleUpdateEditingReward}
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
            >
              <div style={{ fontSize: 13, color: "#475569" }}>
                {tx("Mã voucher:", "Voucher code:")}{" "}
                <strong style={{ color: "#18181b" }}>
                  {editingReward.voucherCode}
                </strong>
              </div>

              <label style={{ fontSize: 13 }}>
                {tx(
                  "Tên ưu đãi hiển thị cho khách",
                  "Customer-facing reward title",
                )}
                <input
                  onChange={(e) => setEditTitle(e.target.value)}
                  ref={editTitleInputRef}
                  required
                  style={INPUT_STYLE}
                  type="text"
                  value={editTitle}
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
                  {tx("Điểm cần đổi", "Points cost")}
                  <input
                    min={1}
                    onChange={(e) => setEditPointsCost(e.target.value)}
                    required
                    style={{
                      ...INPUT_STYLE,
                      fontVariantNumeric: "tabular-nums",
                    }}
                    type="number"
                    value={editPointsCost}
                  />
                </label>
                <label style={{ fontSize: 12.5 }}>
                  {tx("Tồn kho (trống = ∞)", "Stock (blank = ∞)")}
                  <input
                    min={0}
                    onChange={(e) => setEditStock(e.target.value)}
                    placeholder={tx("Không giới hạn", "Unlimited")}
                    style={{
                      ...INPUT_STYLE,
                      fontVariantNumeric: "tabular-nums",
                    }}
                    type="number"
                    value={editStock}
                  />
                </label>
                <label style={{ fontSize: 12.5 }}>
                  {tx("Giới hạn / khách", "Limit / user")}
                  <input
                    min={1}
                    onChange={(e) => setEditPerUserLimit(e.target.value)}
                    required
                    style={{
                      ...INPUT_STYLE,
                      fontVariantNumeric: "tabular-nums",
                    }}
                    type="number"
                    value={editPerUserLimit}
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
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  type="checkbox"
                />
                <span>
                  {tx(
                    "Đang hoạt động (hiển thị cho khách đổi điểm)",
                    "Active (visible for customers to redeem)",
                  )}
                </span>
              </label>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 8,
                  marginTop: 4,
                }}
              >
                <button
                  disabled={savingEdit}
                  onClick={() => setEditingReward(null)}
                  style={{
                    minHeight: 44,
                    padding: "0 14px",
                    borderRadius: 4,
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#0f172a",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                  type="button"
                >
                  {tx("Hủy", "Cancel")}
                </button>
                <button
                  disabled={savingEdit}
                  style={{
                    minHeight: 44,
                    padding: "0 16px",
                    borderRadius: 4,
                    border: "none",
                    background: "var(--buy, #c2410c)",
                    color: "#ffffff",
                    fontSize: 14,
                    fontWeight: 600,
                    cursor: savingEdit ? "wait" : "pointer",
                  }}
                  type="submit"
                >
                  {savingEdit
                    ? tx("Đang lưu...", "Saving...")
                    : tx("Cập nhật ưu đãi", "Update reward")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
