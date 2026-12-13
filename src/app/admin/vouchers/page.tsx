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
  adminDeleteShopVoucher,
  adminDeleteVoucher,
  adminGrantVoucher,
  adminGetPlatformVouchers,
  adminGetShopVouchers,
  adminGetShopVoucherModeration,
  adminSuspendShopVoucher,
  adminTransitionVoucher,
} from "@/features/admin/admin-api";
import { AdminConfirmModal } from "@/components/admin-confirm-modal";
import type {
  AdminVoucher,
  CreateAdminVoucherInput,
} from "@/features/admin/types";
import { formatVnd } from "@/lib/format";
import { GatewayError } from "@/lib/api/client";
import { translateVoucherTitle } from "@/features/admin/translate-voucher-title";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

type VoucherTab = "PLATFORM" | "SHOP";
type TxFn = (vi: string, en: string) => string;

function formatBenefit(v: AdminVoucher, tx: TxFn): string {
  if (v.type === "FIXED") {
    return `${tx("Giảm", "Off")} ${formatVnd(v.amountVnd ?? 0)}`;
  }
  if (v.type === "PERCENT") {
    return `${tx("Giảm", "Off")} ${v.percentage ?? 0}%${
      v.maxDiscountVnd
        ? ` (${tx("tối đa", "max")} ${formatVnd(v.maxDiscountVnd)})`
        : ""
    }`;
  }
  const sb = v.shippingBenefit;
  if (!sb) return tx("Miễn phí vận chuyển", "Free shipping");
  return sb.type === "FIXED"
    ? `Freeship ${formatVnd(sb.amountVnd ?? 0)}`
    : `Freeship ${sb.percentage ?? 0}% (${tx("tối đa", "max")} ${formatVnd(sb.maxDiscountVnd ?? 0)})`;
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

function VoucherModerationHistory({ voucherId }: { voucherId: string }) {
  const { tx, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<Awaited<ReturnType<typeof adminGetShopVoucherModeration>>["moderationHistory"] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await adminGetShopVoucherModeration(voucherId);
      if (!Array.isArray(data.moderationHistory)) throw new Error();
      setEntries(data.moderationHistory);
    } catch {
      setError(tx("Không tải được lịch sử khóa/mở khóa.", "Could not load the moderation history."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <button type="button" className="admin-btn admin-btn-secondary" aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          if (!open && !loading) void load();
        }}>
        {open ? tx("Ẩn lịch sử", "Hide history") : tx("Lịch sử khóa/mở khóa", "Lock history")}
      </button>
      {open && (
        <div aria-live="polite">
          {loading ? tx("Đang tải lịch sử…", "Loading history…") : error ? (
            <div>{error} <button className="admin-btn admin-btn-secondary" type="button" onClick={() => void load()}>{tx("Thử lại", "Retry")}</button></div>
          ) : entries?.length ? (
            <>
              <p>{tx("Tối đa 20 lần gần nhất, mới nhất ở trên.", "Up to 20 recent changes, newest first.")}</p>
              <ol>
                {entries.map((entry) => (
                  <li key={entry.id}>
                    <strong>{entry.action === "ADMIN_SUSPENDED" ? tx("Khóa", "Locked") : tx("Mở khóa", "Unlocked")}</strong>
                    {" · "}<time dateTime={entry.createdAt}>{new Date(entry.createdAt).toLocaleString(locale === "en" ? "en-US" : "vi-VN")}</time>
                    <div style={{ overflowWrap: "anywhere" }}>{entry.reason || tx("Không có lý do được ghi lại.", "No reason was recorded.")}</div>
                  </li>
                ))}
              </ol>
            </>
          ) : tx("Chưa có lần khóa hoặc mở khóa nào.", "No lock or unlock actions yet.")}
        </div>
      )}
    </div>
  );
}

function GrantVoucherForm({ voucher, onClose }: { voucher: AdminVoucher; onClose: () => void }) {
  const { tx } = useI18n();
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const grant = async (event: FormEvent) => {
    event.preventDefault();
    if (sending) return;
    const recipient = email.trim().toLowerCase();
    setSending(true);
    setError("");
    setNotice("");
    try {
      const result = await adminGrantVoucher(voucher.id, recipient);
      if (result.grantedCount > 0) {
        setNotice(tx(`Đã thêm mã ${voucher.code} vào ví voucher của ${recipient}.`, `Added ${voucher.code} to the voucher wallet of ${recipient}.`));
        setEmail("");
      } else if (result.skippedCount > 0) {
        setNotice(tx(`${recipient} đã có mã này trong ví voucher.`, `${recipient} already has this voucher.`));
      } else {
        setError(tx(`Không tìm thấy tài khoản cho ${recipient}. Kiểm tra lại email.`, `No account found for ${recipient}. Check the email address.`));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : tx("Không thể cấp voucher. Hãy thử lại.", "Could not grant the voucher. Try again."));
    } finally {
      setSending(false);
    }
  };

  return (
    <form className="admin-card" style={{ padding: 16, marginBlock: 16 }} onSubmit={grant}>
      <h2>{tx(`Cấp voucher ${voucher.code}`, `Grant voucher ${voucher.code}`)}</h2>
      <label htmlFor="voucher-recipient">{tx("Email tài khoản người nhận", "Recipient account email")}</label>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
        <input id="voucher-recipient" className="admin-input" type="email" required maxLength={254}
          disabled={sending} value={email} onChange={(e) => {
            setEmail(e.target.value);
            setError("");
            setNotice("");
          }} />
        <button className="admin-btn admin-btn-primary" disabled={sending} type="submit">
          {sending ? tx("Đang cấp…", "Granting…") : tx("Cấp vào ví voucher", "Add to voucher wallet")}
        </button>
        <button className="admin-btn admin-btn-secondary" disabled={sending} onClick={onClose} type="button">
          {tx("Đóng", "Close")}
        </button>
      </div>
      {error && <p role="alert" style={{ color: "var(--error)" }}>{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </form>
  );
}

export default function AdminVouchersPage() {
  const { locale, tx } = useI18n();
  const [tab, setTab] = useState<VoucherTab>("PLATFORM");
  const [platformVouchers, setPlatformVouchers] = useState<AdminVoucher[]>([]);
  const [shopVouchers, setShopVouchers] = useState<AdminVoucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [grantTarget, setGrantTarget] = useState<AdminVoucher | null>(null);
  const [code, setCode] = useState("");
  const [duplicateCode, setDuplicateCode] = useState<string | null>(null);
  const normalizedCode = code.trim().toUpperCase();
  const hasDuplicateCode = duplicateCode === normalizedCode;
  const [titleVi, setTitleVi] = useState("");
  const [titleError, setTitleError] = useState("");
  const [creating, setCreating] = useState(false);
  const [type, setType] = useState<"FIXED" | "PERCENT" | "SHIPPING">("FIXED");
  const [amountVnd, setAmountVnd] = useState("50000");
  const [percentage, setPercentage] = useState("15");
  const [maxDiscountVnd, setMaxDiscountVnd] = useState("100000");
  const [minSpendVnd, setMinSpendVnd] = useState("200000");
  const [scope, setScope] = useState<"PUBLIC" | "TARGETED" | "CODE_ONLY">("PUBLIC");
  const [totalLimit, setTotalLimit] = useState("500");
  const [perUserLimit, setPerUserLimit] = useState("1");
  const [startsAt, setStartsAt] = useState(() => defaultDates().startsAt);
  const [endsAt, setEndsAt] = useState(() => defaultDates().endsAt);

  const [suspendReasons, setSuspendReasons] = useState<Record<string, string>>({});
  const [suspendErrors, setSuspendErrors] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<{
    voucher: AdminVoucher;
    kind: VoucherTab;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [plat, shop] = await Promise.all([
        adminGetPlatformVouchers(1, 50),
        adminGetShopVouchers(1, 50),
      ]);
      setPlatformVouchers(
        (plat.items ?? []).filter((v) => v.status !== "ARCHIVED"),
      );
      setShopVouchers(
        (shop.items ?? []).filter((v) => v.status !== "ARCHIVED"),
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : tx("Không thể tải danh sách voucher.", "Unable to load vouchers.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [tx]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadAll();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadAll]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (creating) return;
    const vi = titleVi.trim();
    if (!vi) {
      setTitleError(tx("Nhập tiêu đề tiếng Việt.", "Enter a Vietnamese title."));
      return;
    }
    setTitleError("");
    setCreating(true);
    try {
      let en: string;
      try {
        en = await translateVoucherTitle(vi);
      } catch {
        setTitleError(tx(
          "Chưa dịch được tiêu đề. Kiểm tra kết nối mạng rồi bấm lưu lại.",
          "Could not translate the title. Check your connection and try saving again.",
        ));
        return;
      }
      if (en.length > 200) {
        setTitleError(tx(
          "Bản dịch vượt quá 200 ký tự. Hãy rút ngắn tiêu đề tiếng Việt.",
          "The translation exceeds 200 characters. Shorten the Vietnamese title.",
        ));
        return;
      }
      const safeTotalLimit = Math.min(
        1_000_000,
        Math.max(1, Math.round(Number(totalLimit) || 1)),
      );
      const safePerUserLimit = Math.min(
        safeTotalLimit,
        Math.max(1, Math.round(Number(perUserLimit) || 1)),
      );
      const payload: CreateAdminVoucherInput = {
        code: normalizedCode,
        title: { vi, en },
        description: { vi, en },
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
      toast.success(
        tx(
          `Đã tạo voucher ${created.code} (trạng thái ${created.status}). Nhấn "Kích hoạt" trong danh sách để mở áp dụng.`,
          `Created voucher ${created.code} (${created.status}). Click "Activate" in the list to publish it.`,
        ),
      );
      setCode("");
      setTitleVi("");
      setShowCreate(false);
      setTab("PLATFORM");
      setGrantTarget(scope === "TARGETED" ? created : null);
      await loadAll();
    } catch (err) {
      if (err instanceof GatewayError && err.status === 409 && err.code === "STATE_CONFLICT") {
        setDuplicateCode(normalizedCode);
        return;
      }
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Tạo voucher thất bại.", "Failed to create voucher."),
      );
    } finally {
      setCreating(false);
    }
  };

  const handleTransition = async (
    voucher: AdminVoucher,
    nextStatus: "ACTIVE" | "PAUSED",
  ) => {
    setBusyId(voucher.id);
    try {
      const updated = await adminTransitionVoucher(
        voucher.id,
        voucher.version,
        nextStatus,
      );
      toast.success(
        tx(
          `Voucher ${updated.code} đã chuyển sang ${updated.status}.`,
          `Voucher ${updated.code} transitioned to ${updated.status}.`,
        ),
      );
      await loadAll();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Không thể cập nhật trạng thái.", "Unable to update status."),
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleSuspendShopVoucher = async (voucher: AdminVoucher) => {
    if (busyId !== null) return;
    const blocked = !voucher.adminSuspended;
    const reason = suspendReasons[voucher.id]?.trim();
    if (!reason) {
      const msg = blocked
        ? tx(
            "Vui lòng nhập lý do trước khi khóa voucher.",
            "Please enter a reason before locking this voucher.",
          )
        : tx(
            "Vui lòng nhập lý do trước khi mở khóa voucher.",
            "Please enter a reason before unlocking this voucher.",
          );
      setSuspendErrors((prev) => ({ ...prev, [voucher.id]: msg }));
      toast.error(msg);
      return;
    }
    setSuspendErrors((prev) => {
      if (!prev[voucher.id]) return prev;
      const next = { ...prev };
      delete next[voucher.id];
      return next;
    });
    setBusyId(voucher.id);
    try {
      const updated = await adminSuspendShopVoucher(
        voucher.id,
        voucher.version,
        blocked,
        reason,
      );
      setSuspendReasons((prev) => ({ ...prev, [voucher.id]: "" }));
      toast.success(
        `${updated.code}: ${
          updated.adminSuspended
            ? tx("Đã tạm khóa", "Suspended")
            : tx("Đã mở khóa", "Unsuspended")
        }.`,
      );
      await loadAll();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Không thể cập nhật kiểm soát.", "Unable to update moderation state."),
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || busyId !== null) return;
    const { voucher, kind } = deleteTarget;
    setBusyId(voucher.id);
    try {
      if (kind === "PLATFORM") {
        await adminDeleteVoucher(voucher.id);
      } else {
        await adminDeleteShopVoucher(voucher.id);
      }
      if (grantTarget?.id === voucher.id) {
        setGrantTarget(null);
      }
      setDeleteTarget(null);
      toast.success(
        tx(
          `Đã xóa voucher ${voucher.code}.`,
          `Deleted voucher ${voucher.code}.`,
        ),
      );
      await loadAll();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Không thể xóa voucher.", "Unable to delete voucher."),
      );
    } finally {
      setBusyId(null);
    }
  };

  const rows = tab === "PLATFORM" ? platformVouchers : shopVouchers;
  const dateLocale = locale === "en" ? "en-US" : "vi-VN";

  return (
    <main className="admin-users-page">
      <header className="admin-page-header">
        <div>
          <h1>{tx("Voucher & Khuyến mãi", "Vouchers & Promotions")}</h1>
          <p>
            {tx(
              "Quản lý mã giảm giá toàn sàn và kiểm soát mã khuyến mãi của gian hàng.",
              "Manage platform-wide discount codes and moderate shop promotions.",
            )}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button
            className="admin-btn admin-btn-primary"
            disabled={creating}
            onClick={() => setShowCreate((v) => !v)}
            type="button"
          >
            {showCreate
              ? tx("Đóng form", "Close form")
              : tx("+ Tạo voucher sàn", "+ Create platform voucher")}
          </button>
        </div>
      </header>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreate}
          aria-busy={creating}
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
          <fieldset disabled={creating} style={{ display: "contents" }}>
          <label style={{ fontSize: 13 }}>
            {tx("Mã voucher (3-32 ký tự A-Z/0-9)", "Voucher code (3-32 chars A-Z/0-9)")}
            <input
              aria-invalid={hasDuplicateCode}
              aria-describedby={hasDuplicateCode ? "voucher-code-error" : undefined}
              onChange={(e) => {
                setCode(e.target.value);
                setDuplicateCode(null);
              }}
              placeholder={tx("VD: HTK100K", "e.g. HTK100K")}
              required
              style={{
                width: "100%",
                minHeight: 38,
                marginTop: 4,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              type="text"
              value={code}
            />
            {hasDuplicateCode && (
              <span id="voucher-code-error" role="alert" style={{ display: "block", color: "var(--error)", marginTop: 4 }}>
                {tx(
                  `Mã voucher “${duplicateCode}” đã tồn tại. Hãy nhập mã khác.`,
                  `Voucher code “${duplicateCode}” already exists. Enter a different code.`,
                )}
              </span>
            )}
          </label>
          <label style={{ fontSize: 13 }}>
            {tx("Tiêu đề voucher (tiếng Việt)", "Voucher title (Vietnamese)")}
            <input
              aria-describedby="voucher-title-help"
              aria-invalid={Boolean(titleError)}
              maxLength={200}
              onChange={(e) => {
                setTitleVi(e.target.value);
                setTitleError("");
              }}
              placeholder="Giảm 100.000đ cho đơn từ 500k"
              required
              style={{
                width: "100%",
                minHeight: 38,
                marginTop: 4,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              type="text"
              value={titleVi}
            />
            <span id="voucher-title-help" style={{ display: "block", marginTop: 4 }}>
              {titleError ? (
                <span role="alert" style={{ color: "var(--error)" }}>{titleError}</span>
              ) : tx("Tự dịch sang tiếng Anh khi lưu.", "Automatically translated into English when saved.")}
            </span>
          </label>
          <label style={{ fontSize: 13 }}>
            {tx("Loại ưu đãi", "Discount type")}
            <select
              onChange={(e) =>
                setType(e.target.value as "FIXED" | "PERCENT" | "SHIPPING")
              }
              style={{
                width: "100%",
                minHeight: 38,
                marginTop: 4,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              value={type}
            >
              <option value="FIXED">
                {tx("Giảm trực tiếp (FIXED)", "Fixed amount (FIXED)")}
              </option>
              <option value="PERCENT">
                {tx("Giảm theo % (PERCENT)", "Percentage (PERCENT)")}
              </option>
              <option value="SHIPPING">
                {tx("Miễn phí ship (SHIPPING)", "Free shipping (SHIPPING)")}
              </option>
            </select>
          </label>
          {type !== "PERCENT" ? (
            <label style={{ fontSize: 13 }}>
              {type === "SHIPPING"
                ? tx("Hỗ trợ ship tối đa (VNĐ)", "Max shipping subsidy (VND)")
                : tx("Số tiền giảm (VNĐ)", "Discount amount (VND)")}
              <input
                min={1}
                onChange={(e) => setAmountVnd(e.target.value)}
                required
                style={{
                  width: "100%",
                  minHeight: 38,
                  marginTop: 4,
                  padding: "0 10px",
                  border: "1px solid #cbd5e1",
                  borderRadius: 6,
                }}
                type="number"
                value={amountVnd}
              />
            </label>
          ) : (
            <>
              <label style={{ fontSize: 13 }}>
                {tx("Phần trăm giảm (1-100%)", "Discount percentage (1-100%)")}
                <input
                  max={100}
                  min={1}
                  onChange={(e) => setPercentage(e.target.value)}
                  required
                  style={{
                    width: "100%",
                    minHeight: 38,
                    marginTop: 4,
                    padding: "0 10px",
                    border: "1px solid #cbd5e1",
                    borderRadius: 6,
                  }}
                  type="number"
                  value={percentage}
                />
              </label>
              <label style={{ fontSize: 13 }}>
                {tx("Giảm tối đa (VNĐ)", "Max discount (VND)")}
                <input
                  min={1}
                  onChange={(e) => setMaxDiscountVnd(e.target.value)}
                  required
                  style={{
                    width: "100%",
                    minHeight: 38,
                    marginTop: 4,
                    padding: "0 10px",
                    border: "1px solid #cbd5e1",
                    borderRadius: 6,
                  }}
                  type="number"
                  value={maxDiscountVnd}
                />
              </label>
            </>
          )}
          <label style={{ fontSize: 13 }}>
            {tx("Đơn tối thiểu (VNĐ)", "Min spend (VND)")}
            <input
              min={0}
              onChange={(e) => setMinSpendVnd(e.target.value)}
              required
              style={{
                width: "100%",
                minHeight: 38,
                marginTop: 4,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              type="number"
              value={minSpendVnd}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            {tx("Phạm vi phân phối", "Distribution scope")}
            <select
              onChange={(e) =>
                setScope(e.target.value as "PUBLIC" | "TARGETED" | "CODE_ONLY")
              }
              style={{
                width: "100%",
                minHeight: 38,
                marginTop: 4,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              value={scope}
            >
              <option value="PUBLIC">
                {tx("PUBLIC (Công khai)", "PUBLIC (Public)")}
              </option>
              <option value="CODE_ONLY">
                {tx("CODE_ONLY (Nhập mã)", "CODE_ONLY (Code entry)")}
              </option>
              <option value="TARGETED">
                {tx("TARGETED (Chỉ định)", "TARGETED (Targeted)")}
              </option>
            </select>
            {scope === "TARGETED" && (
              <small style={{ display: "block", marginTop: 4 }}>
                {tx("Sau khi lưu bản nháp, nhập email để cấp mã vào ví voucher của người nhận.",
                  "After saving the draft, enter an email to add the voucher to the recipient’s wallet.")}
              </small>
            )}
          </label>
          <label style={{ fontSize: 13 }}>
            {tx("Tổng lượt dùng", "Total usage limit")}
            <input
              min={1}
              onChange={(e) => setTotalLimit(e.target.value)}
              required
              style={{
                width: "100%",
                minHeight: 38,
                marginTop: 4,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              type="number"
              value={totalLimit}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            {tx("Giới hạn / người", "Limit per user")}
            <input
              min={1}
              onChange={(e) => setPerUserLimit(e.target.value)}
              required
              style={{
                width: "100%",
                minHeight: 38,
                marginTop: 4,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              type="number"
              value={perUserLimit}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            {tx("Bắt đầu", "Starts at")}
            <input
              onChange={(e) => setStartsAt(e.target.value)}
              required
              style={{
                width: "100%",
                minHeight: 38,
                marginTop: 4,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              type="datetime-local"
              value={startsAt}
            />
          </label>
          <label style={{ fontSize: 13 }}>
            {tx("Kết thúc", "Ends at")}
            <input
              onChange={(e) => setEndsAt(e.target.value)}
              required
              style={{
                width: "100%",
                minHeight: 38,
                marginTop: 4,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              type="datetime-local"
              value={endsAt}
            />
          </label>
          <div style={{ display: "flex", alignItems: "flex-end" }}>
            <button
              className="admin-btn admin-btn-primary"
              disabled={creating}
              type="submit"
            >
              {creating
                ? tx("Đang dịch và lưu…", "Translating and saving…")
                : tx("Lưu voucher", "Save voucher")}
            </button>
          </div>
          </fieldset>
        </form>
      )}

      {tab === "PLATFORM" && grantTarget && (
        <GrantVoucherForm key={grantTarget.id} voucher={grantTarget} onClose={() => setGrantTarget(null)} />
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        <button
          className={`admin-btn ${tab === "PLATFORM" ? "admin-btn-primary" : "admin-btn-secondary"}`}
          onClick={() => setTab("PLATFORM")}
          type="button"
        >
          {tx("Voucher Sàn", "Platform Vouchers")} ({platformVouchers.length})
        </button>
        <button
          className={`admin-btn ${tab === "SHOP" ? "admin-btn-primary" : "admin-btn-secondary"}`}
          onClick={() => setTab("SHOP")}
          type="button"
        >
          {tx("Voucher Gian Hàng", "Shop Vouchers")} ({shopVouchers.length})
        </button>
      </div>

      {loading ? (
        <p>{tx("Đang tải danh sách voucher...", "Loading vouchers...")}</p>
      ) : (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{tx("Mã", "Code")}</th>
                <th>{tx("Tiêu đề & Ưu đãi", "Title & Benefit")}</th>
                <th>{tx("Đơn tối thiểu", "Min spend")}</th>
                <th>{tx("Lượt dùng", "Usage")}</th>
                <th>{tx("Hiệu lực", "Validity")}</th>
                <th>{tx("Trạng thái", "Status")}</th>
                <th>{tx("Thao tác", "Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    {tx("Chưa có voucher nào.", "No vouchers yet.")}
                  </td>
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
                      <div>
                        {locale === "en"
                          ? v.title?.en || v.title?.vi || v.code
                          : v.title?.vi || v.title?.en || v.code}
                      </div>
                      <div style={{ fontSize: 12, color: "#0f766e" }}>
                        {formatBenefit(v, tx)}
                      </div>
                    </td>
                    <td>{formatVnd(v.minSpendVnd)}</td>
                    <td>
                      {v.usedTotalCount ?? 0} / {v.totalLimit}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      {new Date(v.startsAt).toLocaleDateString(dateLocale)} →{" "}
                      {new Date(v.endsAt).toLocaleDateString(dateLocale)}
                    </td>
                    <td>
                      <span
                        className={`admin-badge ${
                          v.adminSuspended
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
                          {v.distributionScope === "TARGETED" && (
                            <button className="admin-btn admin-btn-secondary" type="button"
                              onClick={() => {
                                setGrantTarget(v);
                                requestAnimationFrame(() => document.getElementById("voucher-recipient")?.focus());
                              }}>
                              {tx("Chỉ định người nhận", "Assign recipient")}
                            </button>
                          )}
                          {(v.status === "DRAFT" || v.status === "PAUSED") && (
                            <button
                              className="admin-btn admin-btn-primary"
                              disabled={busyId === v.id}
                              onClick={() => void handleTransition(v, "ACTIVE")}
                              type="button"
                            >
                              {tx("Kích hoạt", "Activate")}
                            </button>
                          )}
                          {v.status === "ACTIVE" && (
                            <button
                              className="admin-btn admin-btn-secondary"
                              disabled={busyId === v.id}
                              onClick={() => void handleTransition(v, "PAUSED")}
                              type="button"
                            >
                              {tx("Tạm dừng", "Pause")}
                            </button>
                          )}
                          <button
                            className="admin-btn admin-btn-secondary"
                            disabled={busyId !== null}
                            onClick={() =>
                              setDeleteTarget({ voucher: v, kind: "PLATFORM" })
                            }
                            style={{
                              color: "var(--error, #b91c1c)",
                              borderColor: "rgba(185, 28, 28, 0.35)",
                            }}
                            type="button"
                          >
                            {tx("Xóa", "Delete")}
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: "grid", gap: 8, minWidth: 180 }}>
                          {(v.status === "ACTIVE" || v.status === "PAUSED") && (
                          <form
                            noValidate
                            onSubmit={(event) => {
                              event.preventDefault();
                              void handleSuspendShopVoucher(v);
                            }}
                          >
                          <label>
                            {v.adminSuspended ? tx("Lý do mở khóa", "Reason for unlocking") : tx("Lý do khóa", "Reason for locking")}
                          <textarea
                            aria-invalid={Boolean(suspendErrors[v.id])}
                            className="admin-input"
                            maxLength={500}
                            rows={2}
                            disabled={busyId === v.id}
                            onChange={(e) => {
                              const nextValue = e.target.value;
                              setSuspendReasons((prev) => ({
                                ...prev,
                                [v.id]: nextValue,
                              }));
                              if (suspendErrors[v.id]) {
                                setSuspendErrors((prev) => {
                                  const next = { ...prev };
                                  delete next[v.id];
                                  return next;
                                });
                              }
                            }}
                            style={{
                              display: "block", width: "100%", minHeight: 44, marginBlock: 4,
                              borderColor: suspendErrors[v.id] ? "var(--error, #b91c1c)" : undefined,
                            }}
                            value={suspendReasons[v.id] ?? ""}
                          />
                          </label>
                          {suspendErrors[v.id] && (
                            <p
                              role="alert"
                              style={{
                                margin: "0 0 6px",
                                fontSize: 12.5,
                                color: "var(--error, #b91c1c)",
                              }}
                            >
                              {suspendErrors[v.id]}
                            </p>
                          )}
                          <button
                            className={`admin-btn ${
                              v.adminSuspended ? "admin-btn-primary" : "admin-btn-secondary"
                            }`}
                            disabled={busyId !== null}
                            type="submit"
                          >
                            {v.adminSuspended
                              ? tx("Mở khóa", "Unsuspend")
                              : tx("Khóa", "Suspend")}
                          </button>
                          </form>
                          )}
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "flex-start" }}>
                            <VoucherModerationHistory voucherId={v.id} />
                            <button
                              className="admin-btn admin-btn-secondary"
                              disabled={busyId !== null}
                              onClick={() =>
                                setDeleteTarget({ voucher: v, kind: "SHOP" })
                              }
                              style={{
                                color: "var(--error, #b91c1c)",
                                borderColor: "rgba(185, 28, 28, 0.35)",
                              }}
                              type="button"
                            >
                              {tx("Xóa", "Delete")}
                            </button>
                          </div>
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

      <AdminConfirmModal
        busy={Boolean(deleteTarget && busyId === deleteTarget.voucher.id)}
        busyLabel={tx("Đang xóa...", "Deleting...")}
        cancelLabel={tx("Hủy", "Cancel")}
        closeLabel={tx("Đóng", "Close")}
        confirmLabel={tx("Xác nhận xóa", "Confirm delete")}
        description={
          deleteTarget
            ? tx(
                `Bạn có chắc chắn muốn xóa voucher "${deleteTarget.voucher.code}" không? Voucher sẽ bị xóa khỏi danh sách và không thể khôi phục.`,
                `Are you sure you want to delete voucher "${deleteTarget.voucher.code}"? It will be removed from the list and cannot be restored.`,
              )
            : ""
        }
        onCancel={() => {
          if (busyId === null) setDeleteTarget(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === "SHOP"
            ? tx("Xóa voucher gian hàng", "Delete shop voucher")
            : tx("Xóa voucher sàn", "Delete platform voucher")
        }
        tone="danger"
      />
    </main>
  );
}
