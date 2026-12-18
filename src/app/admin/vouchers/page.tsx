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

import React, { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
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
import { useDialogA11y } from "@/lib/use-dialog-a11y";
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

function VoucherModerationHistory({ voucher }: { voucher: AdminVoucher }) {
  const { tx, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<
    Awaited<ReturnType<typeof adminGetShopVoucherModeration>>["moderationHistory"] | null
  >(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const dialogRef = useRef<HTMLDivElement>(null);
  const onClose = useCallback(() => setOpen(false), []);
  useDialogA11y({ open, onClose, dialogRef });

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await adminGetShopVoucherModeration(voucher.id);
      if (!Array.isArray(data.moderationHistory)) throw new Error();
      setEntries(data.moderationHistory);
    } catch {
      setError(
        tx("Không tải được lịch sử khóa/mở khóa.", "Could not load the moderation history."),
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="voucher-history-button"
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
          if (!loading) void load();
        }}
      >
        {tx("Lịch sử", "History")}
      </button>
      {open && (
        <div className="admin-modal-backdrop" onClick={onClose}>
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="voucher-history-title"
            className="admin-modal-card voucher-history"
            onClick={(event) => event.stopPropagation()}
            tabIndex={-1}
          >
            <header className="admin-modal-head">
              <h2 id="voucher-history-title">
                {tx("Lịch sử khóa/mở khóa", "Lock history")} · {voucher.code}
              </h2>
              <button className="admin-button secondary" type="button" onClick={onClose}>
                {tx("Đóng", "Close")}
              </button>
            </header>
            <div aria-live="polite">
              {loading ? (
                tx("Đang tải lịch sử…", "Loading history…")
              ) : error ? (
                <div>
                  {error}{" "}
                  <button
                    className="admin-btn admin-btn-secondary"
                    type="button"
                    onClick={() => void load()}
                  >
                    {tx("Thử lại", "Retry")}
                  </button>
                </div>
              ) : entries?.length ? (
                <>
                  <p>
                    {tx(
                      "Tối đa 20 lần gần nhất, mới nhất ở trên.",
                      "Up to 20 recent changes, newest first.",
                    )}
                  </p>
                  <ol>
                    {entries.map((entry) => (
                      <li key={entry.id}>
                        <strong>
                          {entry.action === "ADMIN_SUSPENDED"
                            ? tx("Khóa", "Locked")
                            : tx("Mở khóa", "Unlocked")}
                        </strong>
                        {" · "}
                        <time dateTime={entry.createdAt}>
                          {new Date(entry.createdAt).toLocaleString(
                            locale === "en" ? "en-US" : "vi-VN",
                          )}
                        </time>
                        <div style={{ overflowWrap: "anywhere" }}>
                          {entry.reason ||
                            tx("Không có lý do được ghi lại.", "No reason was recorded.")}
                        </div>
                      </li>
                    ))}
                  </ol>
                </>
              ) : (
                tx("Chưa có lần khóa hoặc mở khóa nào.", "No lock or unlock actions yet.")
              )}
            </div>
          </div>
        </div>
      )}
    </>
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

  const [query, setQuery] = useState("");
  const [suspendTarget, setSuspendTarget] = useState<AdminVoucher | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [suspendError, setSuspendError] = useState("");
  const closeSuspend = useCallback(() => {
    setSuspendTarget(null);
    setSuspendReason("");
    setSuspendError("");
  }, []);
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
      setQuery("");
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
    const reason = suspendReason.trim();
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
      setSuspendError(msg);
      toast.error(msg);
      return;
    }
    setSuspendError("");
    setBusyId(voucher.id);
    try {
      const updated = await adminSuspendShopVoucher(
        voucher.id,
        voucher.version,
        blocked,
        reason,
      );
      closeSuspend();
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

  const vouchers = tab === "PLATFORM" ? platformVouchers : shopVouchers;
  const term = query.trim().toLowerCase();
  const rows = vouchers.filter((v) =>
    [v.code, v.title?.vi, v.title?.en].some((value) => value?.toLowerCase().includes(term)),
  );
  const statusLabels = {
    ACTIVE: tx("Hoạt động", "Active"),
    PAUSED: tx("Tạm dừng", "Paused"),
    DRAFT: tx("Bản nháp", "Draft"),
    ARCHIVED: tx("Đã lưu trữ", "Archived"),
  };
  const scopeLabels = {
    PUBLIC: tx("Công khai", "Public"),
    TARGETED: tx("Chỉ định", "Targeted"),
    CODE_ONLY: tx("Nhập mã", "Code only"),
  };
  const dateLocale = locale === "en" ? "en-US" : "vi-VN";

  return (
    <section className="admin-vouchers">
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
              ? tx("Đóng biểu mẫu", "Close form")
              : tx("Tạo voucher sàn", "Create platform voucher")}
          </button>
        </div>
      </header>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
          <button type="button" className="admin-btn admin-btn-secondary" onClick={() => void loadAll()}>
            {tx("Thử lại", "Retry")}
          </button>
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

      <div className="voucher-list">
        <div className="voucher-toolbar">
          <div className="voucher-tabs">
            {(["PLATFORM", "SHOP"] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                aria-pressed={tab === kind}
                onClick={() => {
                  if (tab !== kind) setQuery("");
                  setTab(kind);
                }}
              >
                {kind === "PLATFORM"
                  ? tx("Voucher sàn", "Platform vouchers")
                  : tx("Voucher gian hàng", "Shop vouchers")}
                <span>{kind === "PLATFORM" ? platformVouchers.length : shopVouchers.length}</span>
              </button>
            ))}
          </div>
          <input
            type="search"
            className="admin-input"
            aria-label={tx("Tìm theo mã hoặc tiêu đề", "Search by code or title")}
            placeholder={tx("Tìm theo mã hoặc tiêu đề", "Search by code or title")}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        {loading ? (
          <div
            className="voucher-loading"
            role="status"
            aria-label={tx("Đang tải voucher", "Loading vouchers")}
          >
            <div />
            <div />
            <div />
          </div>
        ) : error ? null : rows.length === 0 ? (
          <div className="voucher-empty" role="status">
            {term ? (
              <>
                {tx("Không tìm thấy voucher phù hợp.", "No matching vouchers.")}
                <button
                  type="button"
                  className="admin-btn admin-btn-secondary"
                  onClick={() => setQuery("")}
                >
                  {tx("Xóa tìm kiếm", "Clear search")}
                </button>
              </>
            ) : (
              tx("Chưa có voucher nào.", "No vouchers yet.")
            )}
          </div>
        ) : (
          <table className="admin-table voucher-table">
            <thead>
              <tr>
                <th>{tx("Mã voucher", "Voucher code")}</th>
                <th>{tx("Tiêu đề và ưu đãi", "Title and benefit")}</th>
                <th>{tx("Đơn tối thiểu", "Min spend")}</th>
                <th>{tx("Lượt dùng", "Usage")}</th>
                <th>{tx("Hiệu lực", "Validity")}</th>
                <th>{tx("Trạng thái", "Status")}</th>
                <th>{tx("Thao tác", "Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((v) => (
                <tr key={v.id}>
                  <td className="voucher-code">
                    <strong>{v.code}</strong>
                    <small>
                      {scopeLabels[v.distributionScope]} · v{v.version}
                    </small>
                  </td>
                  <td className="voucher-title">
                    {locale === "en"
                      ? v.title?.en || v.title?.vi || v.code
                      : v.title?.vi || v.title?.en || v.code}
                    <small>{formatBenefit(v, tx)}</small>
                  </td>
                  <td className="voucher-min">
                    <span className="voucher-label">{tx("Đơn tối thiểu", "Min spend")}</span>
                    {formatVnd(v.minSpendVnd)}
                  </td>
                  <td className="voucher-usage">
                    <span className="voucher-label">{tx("Lượt dùng", "Usage")}</span>
                    {(v.usedTotalCount ?? 0).toLocaleString(dateLocale)} /{" "}
                    {v.totalLimit.toLocaleString(dateLocale)}
                    {v.totalLimit > 0 && (
                      <progress
                        aria-hidden="true"
                        value={v.usedTotalCount ?? 0}
                        max={v.totalLimit}
                      />
                    )}
                  </td>
                  <td className="voucher-dates">
                    <span className="voucher-label">{tx("Hiệu lực", "Validity")}</span>
                    <time dateTime={v.startsAt}>
                      {new Date(v.startsAt).toLocaleDateString(dateLocale)}
                    </time>
                    {" – "}
                    <time dateTime={v.endsAt}>
                      {new Date(v.endsAt).toLocaleDateString(dateLocale)}
                    </time>
                  </td>
                  <td className="voucher-status">
                    <span
                      className={`admin-badge ${
                        v.adminSuspended
                          ? "admin-badge-suspended"
                          : v.status === "ACTIVE"
                            ? "admin-badge-active"
                            : "admin-badge-pending"
                      }`}
                    >
                      {v.adminSuspended ? tx("Đã khóa", "Locked") : statusLabels[v.status]}
                    </span>
                  </td>
                  <td className="voucher-controls">
                    <div className="voucher-actions">
                      {tab === "PLATFORM" ? (
                        <>
                          {v.distributionScope === "TARGETED" && (
                            <button
                              className="admin-btn admin-btn-secondary"
                              type="button"
                              onClick={() => {
                                setGrantTarget(v);
                                requestAnimationFrame(() =>
                                  document.getElementById("voucher-recipient")?.focus(),
                                );
                              }}
                            >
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
                        </>
                      ) : (
                        <>
                          {(v.status === "ACTIVE" || v.status === "PAUSED") && (
                            <button
                              className="admin-btn admin-btn-secondary"
                              disabled={busyId !== null}
                              type="button"
                              aria-haspopup="dialog"
                              onClick={() => setSuspendTarget(v)}
                            >
                              {v.adminSuspended ? tx("Mở khóa", "Unlock") : tx("Khóa", "Lock")}
                            </button>
                          )}
                          <VoucherModerationHistory voucher={v} />
                        </>
                      )}
                      <button
                        className="voucher-delete"
                        disabled={busyId !== null}
                        onClick={() => setDeleteTarget({ voucher: v, kind: tab })}
                        type="button"
                      >
                        {tx("Xóa", "Delete")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {suspendTarget && (
        <AdminConfirmModal
          open
          title={
            suspendTarget.adminSuspended
              ? tx(`Mở khóa voucher ${suspendTarget.code}`, `Unlock voucher ${suspendTarget.code}`)
              : tx(`Khóa voucher ${suspendTarget.code}`, `Lock voucher ${suspendTarget.code}`)
          }
          description={
            <label className="voucher-reason">
              {suspendTarget.adminSuspended
                ? tx("Lý do mở khóa", "Reason for unlocking")
                : tx("Lý do khóa", "Reason for locking")}
              <textarea
                className="admin-input"
                aria-invalid={Boolean(suspendError)}
                aria-describedby={suspendError ? "voucher-reason-error" : undefined}
                maxLength={500}
                rows={4}
                required
                disabled={busyId !== null}
                value={suspendReason}
                onChange={(event) => {
                  setSuspendReason(event.target.value);
                  setSuspendError("");
                }}
              />
              {suspendError && (
                <span id="voucher-reason-error" role="alert">
                  {suspendError}
                </span>
              )}
            </label>
          }
          busy={busyId !== null}
          busyLabel={tx("Đang lưu…", "Saving…")}
          cancelLabel={tx("Hủy", "Cancel")}
          closeLabel={tx("Đóng", "Close")}
          confirmLabel={
            suspendTarget.adminSuspended
              ? tx("Xác nhận mở khóa", "Confirm unlock")
              : tx("Xác nhận khóa", "Confirm lock")
          }
          onCancel={closeSuspend}
          onConfirm={() => void handleSuspendShopVoucher(suspendTarget)}
        />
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
    </section>
  );
}
