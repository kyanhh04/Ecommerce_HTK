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

import React, { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  adminCreateVoucher,
  adminGetPlatformVouchers,
  adminGetShopVouchers,
  adminSuspendShopVoucher,
  adminTransitionVoucher,
} from "@/features/admin/admin-api";
import type {
  AdminVoucher,
  CreateAdminVoucherInput,
} from "@/features/admin/types";
import { formatVnd } from "@/lib/format";

type VoucherTab = "PLATFORM" | "SHOP";

function formatBenefit(v: AdminVoucher): string {
  if (v.type === "FIXED") return `Giảm ${formatVnd(v.amountVnd ?? 0)}`;
  if (v.type === "PERCENT") {
    return `Giảm ${v.percentage ?? 0}%${v.maxDiscountVnd ? ` (tối đa ${formatVnd(v.maxDiscountVnd)})` : ""}`;
  }
  const sb = v.shippingBenefit;
  if (!sb) return "Miễn phí vận chuyển";
  return sb.type === "FIXED"
    ? `Freeship ${formatVnd(sb.amountVnd ?? 0)}`
    : `Freeship ${sb.percentage ?? 0}% (tối đa ${formatVnd(sb.maxDiscountVnd ?? 0)})`;
}

function defaultDates() {
  const now = new Date();
  const nextMonth = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const toLocalInput = (d: Date) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  return { startsAt: toLocalInput(now), endsAt: toLocalInput(nextMonth) };
}

export default function AdminVouchersPage() {
  const [tab, setTab] = useState<VoucherTab>("PLATFORM");
  const [platformVouchers, setPlatformVouchers] = useState<AdminVoucher[]>([]);
  const [shopVouchers, setShopVouchers] = useState<AdminVoucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const dates = defaultDates();
  const [code, setCode] = useState("");
  const [titleVi, setTitleVi] = useState("");
  const [titleEn, setTitleEn] = useState("");
  const [type, setType] = useState<"FIXED" | "PERCENT" | "SHIPPING">("FIXED");
  const [amountVnd, setAmountVnd] = useState("50000");
  const [percentage, setPercentage] = useState("15");
  const [maxDiscountVnd, setMaxDiscountVnd] = useState("100000");
  const [minSpendVnd, setMinSpendVnd] = useState("200000");
  const [scope, setScope] = useState<"PUBLIC" | "TARGETED" | "CODE_ONLY">("PUBLIC");
  const [totalLimit, setTotalLimit] = useState("500");
  const [perUserLimit, setPerUserLimit] = useState("1");
  const [startsAt, setStartsAt] = useState(dates.startsAt);
  const [endsAt, setEndsAt] = useState(dates.endsAt);

  const [suspendReasons, setSuspendReasons] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [plat, shop] = await Promise.all([
        adminGetPlatformVouchers(1, 50),
        adminGetShopVouchers(1, 50),
      ]);
      setPlatformVouchers(plat.items ?? []);
      setShopVouchers(shop.items ?? []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể tải danh sách voucher.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAll]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusyId("create");
    try {
      const safeTotalLimit = Math.min(
        1_000_000,
        Math.max(1, Math.round(Number(totalLimit) || 1)),
      );
      const safePerUserLimit = Math.min(
        safeTotalLimit,
        Math.max(1, Math.round(Number(perUserLimit) || 1)),
      );
      const payload: CreateAdminVoucherInput = {
        code: code.trim().toUpperCase(),
        title: {
          vi: titleVi.trim(),
          en: titleEn.trim() || titleVi.trim(),
        },
        description: {
          vi: titleVi.trim(),
          en: titleEn.trim() || titleVi.trim(),
        },
        type,
        minSpendVnd: Math.max(0, Math.round(Number(minSpendVnd) || 0)),
        distributionScope: scope,
        totalLimit: safeTotalLimit,
        perUserLimit: safePerUserLimit,
        startsAt: new Date(startsAt).toISOString(),
        endsAt: new Date(endsAt).toISOString(),
      };
      if (type === "FIXED") {
        payload.amountVnd = Math.max(1, Math.round(Number(amountVnd) || 1000));
      } else if (type === "PERCENT") {
        payload.percentage = Math.min(
          100,
          Math.max(1, Math.round(Number(percentage) || 10)),
        );
        payload.maxDiscountVnd = Math.max(
          1,
          Math.round(Number(maxDiscountVnd) || 50000),
        );
      } else {
        payload.shippingBenefit = {
          type: "FIXED",
          amountVnd: Math.max(1, Math.round(Number(amountVnd) || 30000)),
        };
      }
      const created = await adminCreateVoucher(payload);
      setMessage(
        `Đã tạo voucher ${created.code} (trạng thái ${created.status}). Nhấn "Kích hoạt" trong danh sách để mở áp dụng.`,
      );
      setCode("");
      setTitleVi("");
      setTitleEn("");
      setShowCreate(false);
      setTab("PLATFORM");
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tạo voucher thất bại.");
    } finally {
      setBusyId(null);
    }
  };

  const handleTransition = async (
    voucher: AdminVoucher,
    nextStatus: "ACTIVE" | "PAUSED" | "ARCHIVED",
  ) => {
    setError(null);
    setMessage(null);
    setBusyId(voucher.id);
    try {
      const updated = await adminTransitionVoucher(
        voucher.id,
        voucher.version,
        nextStatus,
      );
      setMessage(`Voucher ${updated.code} đã chuyển sang ${updated.status}.`);
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể cập nhật trạng thái.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSuspendShopVoucher = async (voucher: AdminVoucher) => {
    const blocked = !voucher.adminSuspended;
    const reason =
      suspendReasons[voucher.id]?.trim() ||
      (blocked ? "Vi phạm chính sách khuyến mãi" : "Gỡ tạm khóa bởi quản trị");
    setError(null);
    setMessage(null);
    setBusyId(voucher.id);
    try {
      const updated = await adminSuspendShopVoucher(
        voucher.id,
        voucher.version,
        blocked,
        reason,
      );
      setMessage(
        `${updated.code}: ${updated.adminSuspended ? "Đã tạm khóa" : "Đã mở khóa"}.`,
      );
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể cập nhật kiểm soát.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const rows = tab === "PLATFORM" ? platformVouchers : shopVouchers;

  return (
    <main className="admin-users-page">
      <header className="admin-page-header">
        <div>
          <h1>Voucher &amp; Khuyến mãi</h1>
          <p>
            Quản lý mã giảm giá toàn sàn và kiểm soát mã khuyến mãi của gian hàng.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="admin-btn admin-btn-secondary"
            disabled={loading}
            onClick={() => void loadAll()}
            type="button"
          >
            Làm mới
          </button>
          <button
            className="admin-btn admin-btn-primary"
            onClick={() => setShowCreate((v) => !v)}
            type="button"
          >
            {showCreate ? "Đóng form" : "+ Tạo voucher sàn"}
          </button>
        </div>
      </header>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
        </div>
      )}
      {message && (
        <div
          style={{
            padding: "10px 14px",
            marginBottom: 14,
            borderRadius: 6,
            background: "#dcfce7",
            color: "#166534",
            fontSize: 14,
          }}
          role="status"
        >
          {message}
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreate}
          style={{
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: 8,
            padding: 18,
            marginBottom: 18,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 12,
          }}
        >
          <label style={{ fontSize: 13 }}>
            Mã voucher (3-32 ký tự A-Z/0-9)
            <input
              onChange={(e) => setCode(e.target.value)}
              placeholder="VD: HTK100K"
              required
              style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              type="text"
              value={code}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            Tiêu đề (Tiếng Việt)
            <input
              onChange={(e) => setTitleVi(e.target.value)}
              placeholder="Giảm 100.000đ cho đơn từ 500k"
              required
              style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              type="text"
              value={titleVi}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            Tiêu đề (Tiếng Anh)
            <input
              onChange={(e) => setTitleEn(e.target.value)}
              placeholder="100k VND off"
              style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              type="text"
              value={titleEn}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            Loại ưu đãi
            <select
              onChange={(e) =>
                setType(e.target.value as "FIXED" | "PERCENT" | "SHIPPING")
              }
              style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              value={type}
            >
              <option value="FIXED">Giảm trực tiếp (FIXED)</option>
              <option value="PERCENT">Giảm theo % (PERCENT)</option>
              <option value="SHIPPING">Miễn phí ship (SHIPPING)</option>
            </select>
          </label>
          {type !== "PERCENT" ? (
            <label style={{ fontSize: 13 }}>
              {type === "SHIPPING" ? "Hỗ trợ ship tối đa (VNĐ)" : "Số tiền giảm (VNĐ)"}
              <input
                min={1}
                onChange={(e) => setAmountVnd(e.target.value)}
                required
                style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
                type="number"
                value={amountVnd}
              />
            </label>
          ) : (
            <>
              <label style={{ fontSize: 13 }}>
                Phần trăm giảm (1-100%)
                <input
                  max={100}
                  min={1}
                  onChange={(e) => setPercentage(e.target.value)}
                  required
                  style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
                  type="number"
                  value={percentage}
                />
              </label>
              <label style={{ fontSize: 13 }}>
                Giảm tối đa (VNĐ)
                <input
                  min={1}
                  onChange={(e) => setMaxDiscountVnd(e.target.value)}
                  required
                  style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
                  type="number"
                  value={maxDiscountVnd}
                />
              </label>
            </>
          )}
          <label style={{ fontSize: 13 }}>
            Đơn tối thiểu (VNĐ)
            <input
              min={0}
              onChange={(e) => setMinSpendVnd(e.target.value)}
              required
              style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              type="number"
              value={minSpendVnd}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            Phạm vi phân phối
            <select
              onChange={(e) =>
                setScope(e.target.value as "PUBLIC" | "TARGETED" | "CODE_ONLY")
              }
              style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              value={scope}
            >
              <option value="PUBLIC">PUBLIC (Công khai)</option>
              <option value="CODE_ONLY">CODE_ONLY (Nhập mã)</option>
              <option value="TARGETED">TARGETED (Chỉ định)</option>
            </select>
          </label>
          <label style={{ fontSize: 13 }}>
            Tổng lượt dùng
            <input
              min={1}
              onChange={(e) => setTotalLimit(e.target.value)}
              required
              style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              type="number"
              value={totalLimit}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            Giới hạn / người
            <input
              min={1}
              onChange={(e) => setPerUserLimit(e.target.value)}
              required
              style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              type="number"
              value={perUserLimit}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            Bắt đầu
            <input
              onChange={(e) => setStartsAt(e.target.value)}
              required
              style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              type="datetime-local"
              value={startsAt}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            Kết thúc
            <input
              onChange={(e) => setEndsAt(e.target.value)}
              required
              style={{ width: "100%", minHeight: 38, marginTop: 4, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              type="datetime-local"
              value={endsAt}
            />
          </label>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button
              className="admin-btn admin-btn-primary"
              disabled={busyId === "create"}
              type="submit"
            >
              {busyId === "create" ? "Đang tạo..." : "Lưu voucher (DRAFT)"}
            </button>
          </div>
        </form>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        <button
          className={`admin-btn ${tab === "PLATFORM" ? "admin-btn-primary" : "admin-btn-secondary"}`}
          onClick={() => setTab("PLATFORM")}
          type="button"
        >
          Voucher Sàn ({platformVouchers.length})
        </button>
        <button
          className={`admin-btn ${tab === "SHOP" ? "admin-btn-primary" : "admin-btn-secondary"}`}
          onClick={() => setTab("SHOP")}
          type="button"
        >
          Voucher Gian Hàng ({shopVouchers.length})
        </button>
      </div>

      {loading ? (
        <p>Đang tải danh sách voucher...</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Tiêu đề &amp; Ưu đãi</th>
                <th>Đơn tối thiểu</th>
                <th>Lượt dùng</th>
                <th>Hiệu lực</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7}>Chưa có voucher nào.</td>
                </tr>
              ) : (
                rows.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <strong>{v.code}</strong>
                      <div style={{ fontSize: 12, color: "#64748b" }}>
                        {v.distributionScope} · v{v.version}
                      </div>
                    </td>
                    <td>
                      <div>{v.title?.vi || v.title?.en || v.code}</div>
                      <div style={{ fontSize: 12, color: "#0f766e" }}>
                        {formatBenefit(v)}
                      </div>
                    </td>
                    <td>{formatVnd(v.minSpendVnd)}</td>
                    <td>
                      {v.usedTotalCount ?? 0} / {v.totalLimit}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {new Date(v.startsAt).toLocaleDateString("vi-VN")} →{" "}
                      {new Date(v.endsAt).toLocaleDateString("vi-VN")}
                    </td>
                    <td>
                      <span
                        className={`admin-badge ${v.adminSuspended || v.status === "ARCHIVED"
                            ? "admin-badge-suspended"
                            : v.status === "ACTIVE"
                              ? "admin-badge-active"
                              : "admin-badge-pending"
                          }`}
                      >
                        {v.adminSuspended ? "SUSPENDED" : v.status}
                      </span>
                    </td>
                    <td>
                      {tab === "PLATFORM" ? (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          {(v.status === "DRAFT" || v.status === "PAUSED") && (
                            <button
                              className="admin-btn admin-btn-primary"
                              disabled={busyId === v.id}
                              onClick={() => void handleTransition(v, "ACTIVE")}
                              type="button"
                            >
                              Kích hoạt
                            </button>
                          )}
                          {v.status === "ACTIVE" && (
                            <button
                              className="admin-btn admin-btn-secondary"
                              disabled={busyId === v.id}
                              onClick={() => void handleTransition(v, "PAUSED")}
                              type="button"
                            >
                              Tạm dừng
                            </button>
                          )}
                          {v.status !== "ARCHIVED" && (
                            <button
                              className="admin-btn admin-btn-secondary"
                              disabled={busyId === v.id}
                              onClick={() => void handleTransition(v, "ARCHIVED")}
                              type="button"
                            >
                              Lưu trữ
                            </button>
                          )}
                        </div>
                      ) : (
                        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                          <input
                            onChange={(e) =>
                              setSuspendReasons((prev) => ({
                                ...prev,
                                [v.id]: e.target.value,
                              }))
                            }
                            placeholder="Lý do..."
                            style={{ minHeight: 32, padding: "0 8px", border: "1px solid #cbd5e1", borderRadius: 4, fontSize: 12, width: 130 }}
                            type="text"
                            value={suspendReasons[v.id] ?? ""}
                          />
                          <button
                            className={`admin-btn ${v.adminSuspended ? "admin-btn-primary" : "admin-btn-secondary"}`}
                            disabled={busyId === v.id}
                            onClick={() => void handleSuspendShopVoucher(v)}
                            type="button"
                          >
                            {v.adminSuspended ? "Mở khóa" : "Khóa"}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
