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

import React, { useCallback, useEffect, useState } from "react";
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

export default function AdminLoyaltyPage() {
  const [config, setConfig] = useState<AdminLoyaltyConfig | null>(null);
  const [report, setReport] = useState<AdminLoyaltyReport | null>(null);
  const [vouchers, setVouchers] = useState<
    Array<{ id: string; code: string; title?: Record<string, string> }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [adjustUserId, setAdjustUserId] = useState("");
  const [adjustDelta, setAdjustDelta] = useState("10");
  const [adjustReason, setAdjustReason] = useState("");

  const [rewardVoucherId, setRewardVoucherId] = useState("");
  const [rewardTitle, setRewardTitle] = useState("");
  const [rewardPointsCost, setRewardPointsCost] = useState("20");
  const [rewardStock, setRewardStock] = useState("100");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cfg, rep, vRes] = await Promise.all([
        getAdminLoyaltyConfig(),
        getAdminLoyaltyReport(),
        listAdminLoyaltyVouchers().catch(() => ({ items: [] })),
      ]);
      setConfig(cfg);
      setReport(rep);
      setVouchers(vRes.items ?? []);
      if (vRes.items?.[0]) {
        setRewardVoucherId((cur) => cur || vRes.items[0].id);
        setRewardTitle(
          (cur) =>
            cur ||
            vRes.items[0].title?.vi ||
            vRes.items[0].code,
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

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config) return;
    setError(null);
    setMessage(null);
    try {
      const updated = await updateAdminLoyaltyConfig(config);
      setConfig(updated);
      setMessage("Đã lưu cấu hình chính sách điểm tích lũy.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lưu cấu hình thất bại.");
    }
  };

  const handleAdjustPoints = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await adjustAdminUserPoints({
        userId: adjustUserId.trim(),
        deltaPoints: Number(adjustDelta),
        reason: adjustReason.trim(),
      });
      setAdjustReason("");
      setMessage("Đã cập nhật điểm người dùng và ghi log.");
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể điều chỉnh điểm.",
      );
    }
  };

  const handleSaveReward = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = vouchers.find((v) => v.id === rewardVoucherId);
    if (!chosen) {
      setError("Vui lòng chọn mã voucher hợp lệ.");
      return;
    }
    setError(null);
    setMessage(null);
    try {
      await upsertAdminLoyaltyReward({
        voucherId: chosen.id,
        voucherCode: chosen.code,
        title: rewardTitle.trim() || chosen.code,
        pointsCost: Number(rewardPointsCost),
        stock: rewardStock ? Number(rewardStock) : null,
        perUserLimit: 3,
        active: true,
      });
      setMessage("Đã thêm/cập nhật ưu đãi đổi điểm lấy voucher.");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể lưu ưu đãi.");
    }
  };

  return (
    <main style={{ padding: 24, maxWidth: 1120, color: "#18181b" }}>
      <h1 style={{ fontSize: 24, fontWeight: 600, margin: "0 0 4px" }}>
        Quản lý Điểm tích lũy & Hạng thành viên
      </h1>
      <p style={{ margin: "0 0 20px", fontSize: 13.5, color: "#71717a" }}>
        Cấu hình quy đổi, giới hạn tiêu 30%, thời gian giữ Pending, hạn dùng điểm, đồng tài trợ và báo cáo công nợ điểm.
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
          }}
        >
          {error}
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
        <div style={{ padding: 24, background: "#f6f6f7", borderRadius: 4 }}>
          Đang tải...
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
                { label: "Nợ điểm âm", val: report.totalNegativeDebtPoints, accent: true },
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
                  <div style={{ fontSize: 12, color: "#71717a" }}>{stat.label}</div>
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
                gap: 14,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>
                Cấu hình chính sách điểm & Đồng tài trợ
              </h2>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                  gap: 12,
                }}
              >
                <label style={{ fontSize: 13 }}>
                  Giá trị 1 điểm (VND)
                  <input
                    onChange={(e) =>
                      setConfig({ ...config, pointValueVnd: Number(e.target.value) })
                    }
                    style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 8px", border: "1px solid #e4e4e7", borderRadius: 4 }}
                    type="number"
                    value={config.pointValueVnd}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Tỷ lệ tích cơ bản (bps, 100 = 1%)
                  <input
                    onChange={(e) =>
                      setConfig({ ...config, earnRateBps: Number(e.target.value) })
                    }
                    style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 8px", border: "1px solid #e4e4e7", borderRadius: 4 }}
                    type="number"
                    value={config.earnRateBps}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Thời gian giữ Pending (ngày)
                  <input
                    onChange={(e) =>
                      setConfig({ ...config, pendingHoldDays: Number(e.target.value) })
                    }
                    style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 8px", border: "1px solid #e4e4e7", borderRadius: 4 }}
                    type="number"
                    value={config.pendingHoldDays}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Hạn sử dụng điểm (ngày)
                  <input
                    onChange={(e) =>
                      setConfig({ ...config, pointExpiryDays: Number(e.target.value) })
                    }
                    style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 8px", border: "1px solid #e4e4e7", borderRadius: 4 }}
                    type="number"
                    value={config.pointExpiryDays}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Tối thiểu mỗi lần tiêu (điểm)
                  <input
                    onChange={(e) =>
                      setConfig({ ...config, minRedeemPoints: Number(e.target.value) })
                    }
                    style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 8px", border: "1px solid #e4e4e7", borderRadius: 4 }}
                    type="number"
                    value={config.minRedeemPoints}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Trần % tối đa mỗi đơn
                  <input
                    onChange={(e) =>
                      setConfig({ ...config, maxRedeemPercent: Number(e.target.value) })
                    }
                    style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 8px", border: "1px solid #e4e4e7", borderRadius: 4 }}
                    type="number"
                    value={config.maxRedeemPercent}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Sàn tài trợ mặc định (%)
                  <input
                    onChange={(e) => {
                      const p = Math.min(100, Math.max(0, Number(e.target.value)));
                      setConfig({
                        ...config,
                        defaultPlatformSharePct: p,
                        defaultShopSharePct: 100 - p,
                      });
                    }}
                    style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 8px", border: "1px solid #e4e4e7", borderRadius: 4 }}
                    type="number"
                    value={config.defaultPlatformSharePct}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Shop tài trợ mặc định (%)
                  <input
                    disabled
                    style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 8px", border: "1px solid #e4e4e7", borderRadius: 4, background: "#f6f6f7" }}
                    type="number"
                    value={config.defaultShopSharePct}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  Mã freeship hàng tháng theo hạng
                  <select
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        tierMonthlyVoucherId: e.target.value || null,
                      })
                    }
                    style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 8px", border: "1px solid #e4e4e7", borderRadius: 4 }}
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
              <div>
                <button
                  style={{
                    minHeight: 40,
                    padding: "0 16px",
                    borderRadius: 4,
                    border: "none",
                    background: "#e5482d",
                    color: "#ffffff",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                  type="submit"
                >
                  Lưu cấu hình điểm
                </button>
              </div>
            </form>
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
              gap: 16,
            }}
          >
            <form
              onSubmit={handleAdjustPoints}
              style={{
                padding: 18,
                border: "1px solid #e4e4e7",
                borderRadius: 4,
                background: "#ffffff",
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>
                Cộng / Trừ điểm thủ công
              </h2>
              <input
                onChange={(e) => setAdjustUserId(e.target.value)}
                placeholder="UUID người dùng (buyerId)"
                required
                style={{ minHeight: 38, padding: "0 10px", border: "1px solid #e4e4e7", borderRadius: 4 }}
                type="text"
                value={adjustUserId}
              />
              <input
                onChange={(e) => setAdjustDelta(e.target.value)}
                placeholder="Số điểm (+ để cộng, - để trừ)"
                required
                style={{ minHeight: 38, padding: "0 10px", border: "1px solid #e4e4e7", borderRadius: 4 }}
                type="number"
                value={adjustDelta}
              />
              <input
                onChange={(e) => setAdjustReason(e.target.value)}
                placeholder="Lý do điều chỉnh (bắt buộc lưu log)"
                required
                style={{ minHeight: 38, padding: "0 10px", border: "1px solid #e4e4e7", borderRadius: 4 }}
                type="text"
                value={adjustReason}
              />
              <button
                style={{
                  minHeight: 40,
                  borderRadius: 4,
                  border: "1px solid #18181b",
                  background: "#ffffff",
                  color: "#18181b",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
                type="submit"
              >
                Thực hiện điều chỉnh
              </button>
            </form>

            <form
              onSubmit={handleSaveReward}
              style={{
                padding: 18,
                border: "1px solid #e4e4e7",
                borderRadius: 4,
                background: "#ffffff",
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>
                Thêm ưu đãi đổi điểm lấy Voucher
              </h2>
              <select
                onChange={(e) => {
                  const v = vouchers.find((x) => x.id === e.target.value);
                  setRewardVoucherId(e.target.value);
                  if (v) setRewardTitle(v.title?.vi || v.code);
                }}
                style={{ minHeight: 38, padding: "0 10px", border: "1px solid #e4e4e7", borderRadius: 4 }}
                value={rewardVoucherId}
              >
                <option value="">-- Chọn Voucher --</option>
                {vouchers.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.code} · {v.title?.vi || v.id.slice(0, 8)}
                  </option>
                ))}
              </select>
              <input
                onChange={(e) => setRewardTitle(e.target.value)}
                placeholder="Tên ưu đãi hiển thị cho khách"
                required
                style={{ minHeight: 38, padding: "0 10px", border: "1px solid #e4e4e7", borderRadius: 4 }}
                type="text"
                value={rewardTitle}
              />
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <input
                  onChange={(e) => setRewardPointsCost(e.target.value)}
                  placeholder="Số điểm cần đổi"
                  required
                  style={{ minHeight: 38, padding: "0 10px", border: "1px solid #e4e4e7", borderRadius: 4 }}
                  type="number"
                  value={rewardPointsCost}
                />
                <input
                  onChange={(e) => setRewardStock(e.target.value)}
                  placeholder="Số lượng (để trống = không giới hạn)"
                  style={{ minHeight: 38, padding: "0 10px", border: "1px solid #e4e4e7", borderRadius: 4 }}
                  type="number"
                  value={rewardStock}
                />
              </div>
              <button
                style={{
                  minHeight: 40,
                  borderRadius: 4,
                  border: "none",
                  background: "#e5482d",
                  color: "#ffffff",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
                type="submit"
              >
                Lưu ưu đãi đổi điểm
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

