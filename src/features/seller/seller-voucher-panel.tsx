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
import { formatVND } from "@/lib/format";
import { useI18n, type SupportedLocale } from "@/lib/i18n/client";
import { useDialogA11y } from "@/lib/use-dialog-a11y";
import {
  formatVoucherExpiry,
  formatVoucherHeadline,
  formatVoucherSubtitle,
  type VoucherDistributionScope,
  type VoucherRecord,
  type VoucherStatus,
} from "@/features/promotion/voucher-client";
import {
  createSellerVoucher,
  getSellerVouchers,
  grantSellerVoucher,
  searchVoucherRecipients,
  transitionSellerVoucher,
  updateSellerVoucher,
  type SellerVoucherPayload,
  type VoucherRecipientCandidate,
} from "./seller-voucher-api";

interface SellerVoucherPanelProps {
  shopName: string;
  showToast: (msg: string) => void;
}

function getScopeLabel(
  scope: VoucherDistributionScope,
  locale: SupportedLocale,
): string {
  const isEn = locale === "en";
  switch (scope) {
    case "PUBLIC":
      return isEn ? "Public on Shop" : "Công khai trên Shop";
    case "TARGETED":
      return isEn ? "Targeted recipients" : "Chỉ người được phát";
    case "CODE_ONLY":
      return isEn ? "Code only" : "Chỉ nhập mã";
  }
}

function getStatusLabel(status: VoucherStatus, locale: SupportedLocale): string {
  const isEn = locale === "en";
  switch (status) {
    case "DRAFT":
      return isEn ? "Draft" : "Nháp";
    case "ACTIVE":
      return isEn ? "Active" : "Đang phát hành";
    case "PAUSED":
      return isEn ? "Paused" : "Tạm dừng";
    default:
      return isEn ? "Paused" : "Tạm dừng";
  }
}

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toIsoUtcString(localInput: string): string {
  const parsed = new Date(localInput);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Invalid datetime");
  }
  return parsed.toISOString();
}

export function SellerVoucherPanel({
  shopName,
  showToast,
}: SellerVoucherPanelProps) {
  const { locale, tx } = useI18n();
  const [vouchers, setVouchers] = useState<VoucherRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState<VoucherRecord | null>(
    null,
  );
  const [code, setCode] = useState("");
  const [titleVi, setTitleVi] = useState("");
  const [descriptionVi, setDescriptionVi] = useState("");
  const [type, setType] = useState<"FIXED" | "PERCENT">("FIXED");
  const [amountVnd, setAmountVnd] = useState("20000");
  const [percentage, setPercentage] = useState("10");
  const [maxDiscountVnd, setMaxDiscountVnd] = useState("50000");
  const [minSpendVnd, setMinSpendVnd] = useState("100000");
  const [distributionScope, setDistributionScope] =
    useState<VoucherDistributionScope>("PUBLIC");
  const [totalLimit, setTotalLimit] = useState("100");
  const [perUserLimit, setPerUserLimit] = useState("1");
  const [startsAt, setStartsAt] = useState(() =>
    toLocalDateTimeInput(new Date()),
  );
  const [endsAt, setEndsAt] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + 7 * 24 * 3600 * 1000)),
  );

  // Grant popup modal state
  const grantDialogRef = useRef<HTMLDivElement>(null);
  const grantSearchInputRef = useRef<HTMLInputElement>(null);
  const [grantTarget, setGrantTarget] = useState<VoucherRecord | null>(null);
  const [grantSearchQuery, setGrantSearchQuery] = useState("");
  const [grantSearchResults, setGrantSearchResults] = useState<
    VoucherRecipientCandidate[]
  >([]);
  const [searchingRecipients, setSearchingRecipients] = useState(false);
  const [hasSearchedRecipients, setHasSearchedRecipients] = useState(false);
  const [recipientSearchError, setRecipientSearchError] = useState<string | null>(
    null,
  );
  const [selectedRecipients, setSelectedRecipients] = useState<
    Array<{ key: string; label: string; userId?: string; email?: string }>
  >([]);
  const [grantNote, setGrantNote] = useState("");
  const [granting, setGranting] = useState(false);

  const loadVouchers = useCallback(async () => {
    setLoading(true);
    try {
      const page = await getSellerVouchers(1, 50);
      setVouchers((page.items ?? []).filter((v) => v.status !== "ARCHIVED"));
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx(
              "Không thể tải danh sách voucher của Shop.",
              "Could not load shop vouchers.",
            ),
      );
    } finally {
      setLoading(false);
    }
  }, [showToast, tx]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadVouchers();
    });
    return () => {
      active = false;
    };
  }, [loadVouchers]);

  useEffect(() => {
    if (!voucherModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) {
        setVoucherModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [voucherModalOpen, saving]);

  const activeCount = useMemo(
    () =>
      vouchers.filter((v) => v.status === "ACTIVE" && !v.adminSuspended).length,
    [vouchers],
  );
  const totalUsedCount = useMemo(
    () => vouchers.reduce((sum, v) => sum + (v.usedTotalCount ?? 0), 0),
    [vouchers],
  );

  const resetForm = () => {
    setEditingVoucher(null);
    setCode("");
    setTitleVi("");
    setDescriptionVi("");
    setType("FIXED");
    setAmountVnd("20000");
    setPercentage("10");
    setMaxDiscountVnd("50000");
    setMinSpendVnd("100000");
    setDistributionScope("PUBLIC");
    setTotalLimit("100");
    setPerUserLimit("1");
    setStartsAt(toLocalDateTimeInput(new Date()));
    setEndsAt(
      toLocalDateTimeInput(new Date(Date.now() + 7 * 24 * 3600 * 1000)),
    );
  };

  const openCreateModal = () => {
    resetForm();
    setVoucherModalOpen(true);
  };

  const closeVoucherModal = () => {
    if (saving) return;
    setVoucherModalOpen(false);
    resetForm();
  };

  const handleEditDraft = (v: VoucherRecord) => {
    setEditingVoucher(v);
    setCode(v.code);
    setTitleVi(v.title?.vi || v.title?.en || v.code);
    setDescriptionVi(v.description?.vi || v.description?.en || "");
    setType(v.type === "SHIPPING" ? "FIXED" : v.type);
    setAmountVnd(v.amountVnd ? String(v.amountVnd) : "20000");
    setPercentage(v.percentage ? String(v.percentage) : "10");
    setMaxDiscountVnd(v.maxDiscountVnd ? String(v.maxDiscountVnd) : "50000");
    setMinSpendVnd(String(v.minSpendVnd ?? 0));
    setDistributionScope(v.distributionScope ?? "PUBLIC");
    setTotalLimit(String(v.totalLimit));
    setPerUserLimit(String(v.perUserLimit));
    setStartsAt(toLocalDateTimeInput(new Date(v.startsAt)));
    setEndsAt(toLocalDateTimeInput(new Date(v.endsAt)));
    setVoucherModalOpen(true);
  };

  const handleSubmitVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const cleanTitle = titleVi.trim();
    if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(cleanCode)) {
      showToast(
        tx(
          "Mã voucher phải dài 3–32 ký tự, bắt đầu bằng chữ hoặc số, chỉ gồm chữ in hoa không dấu (A–Z), số (0–9), '-' hoặc '_'.",
          "Voucher code must be 3–32 characters, start with a letter or digit, and use only unaccented uppercase letters (A–Z), digits (0–9), '-' or '_'.",
        ),
      );
      return;
    }
    if (!cleanTitle) {
      showToast(
        tx("Vui lòng nhập tên hiển thị voucher.", "Please enter voucher display title."),
      );
      return;
    }
    let startsIso: string;
    let endsIso: string;
    try {
      startsIso = toIsoUtcString(startsAt);
      endsIso = toIsoUtcString(endsAt);
    } catch {
      showToast(
        tx(
          "Thời gian bắt đầu / kết thúc không hợp lệ.",
          "Invalid start or end date/time.",
        ),
      );
      return;
    }
    if (Date.parse(endsIso) <= Date.parse(startsIso)) {
      showToast(
        tx(
          "Thời điểm kết thúc phải sau thời điểm bắt đầu.",
          "End time must be after start time.",
        ),
      );
      return;
    }

    const parsedMin = Math.max(0, Math.round(Number(minSpendVnd) || 0));
    const parsedTotal = Math.max(1, Math.round(Number(totalLimit) || 1));
    const parsedPerUser = Math.min(
      parsedTotal,
      Math.max(1, Math.round(Number(perUserLimit) || 1)),
    );

    const payload: SellerVoucherPayload = {
      code: cleanCode,
      title: { vi: cleanTitle, en: cleanTitle },
      ...(descriptionVi.trim()
        ? {
            description: {
              vi: descriptionVi.trim(),
              en: descriptionVi.trim(),
            },
          }
        : {}),
      type,
      ...(type === "FIXED"
        ? { amountVnd: Math.max(1000, Math.round(Number(amountVnd) || 0)) }
        : {
            percentage: Math.min(
              100,
              Math.max(1, Math.round(Number(percentage) || 1)),
            ),
            maxDiscountVnd: Math.max(
              1000,
              Math.round(Number(maxDiscountVnd) || 0),
            ),
          }),
      minSpendVnd: parsedMin,
      distributionScope,
      totalLimit: parsedTotal,
      perUserLimit: parsedPerUser,
      startsAt: startsIso,
      endsAt: endsIso,
    };

    setSaving(true);
    try {
      if (editingVoucher) {
        await updateSellerVoucher(
          editingVoucher.id,
          editingVoucher.version,
          payload,
        );
        showToast(
          tx(`Đã cập nhật voucher ${cleanCode}.`, `Updated voucher ${cleanCode}.`),
        );
      } else {
        await createSellerVoucher(payload);
        showToast(
          tx(
            `Đã tạo voucher nháp ${cleanCode}. Hãy nhấn "Kích hoạt" để mở phát.`,
            `Created draft voucher ${cleanCode}. Click "Activate" to publish.`,
          ),
        );
      }
      resetForm();
      setVoucherModalOpen(false);
      await loadVouchers();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Không thể lưu voucher Shop.", "Could not save shop voucher."),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTransition = async (
    v: VoucherRecord,
    status: "ACTIVE" | "PAUSED",
  ) => {
    setSaving(true);
    try {
      await transitionSellerVoucher(v.id, v.version, status);
      showToast(
        tx(
          `Đã chuyển mã ${v.code} sang trạng thái ${getStatusLabel(status, locale)}.`,
          `Moved code ${v.code} to status ${getStatusLabel(status, locale)}.`,
        ),
      );
      await loadVouchers();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx(
              "Không thể đổi trạng thái voucher.",
              "Could not change voucher status.",
            ),
      );
    } finally {
      setSaving(false);
    }
  };

  const closeGrantModal = useCallback(() => {
    setGrantTarget(null);
    setGrantSearchQuery("");
    setGrantSearchResults([]);
    setHasSearchedRecipients(false);
    setRecipientSearchError(null);
    setSelectedRecipients([]);
    setGrantNote("");
  }, []);

  useDialogA11y({
    open: Boolean(grantTarget),
    busy: granting,
    onClose: closeGrantModal,
    dialogRef: grantDialogRef,
    initialFocusRef: grantSearchInputRef,
  });

  useEffect(() => {
    if (!grantTarget) return;
    const q = grantSearchQuery.trim();
    if (q.length < 2) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setSearchingRecipients(true);
      setRecipientSearchError(null);
      void searchVoucherRecipients(q)
        .then((res) => {
          if (!active) return;
          setGrantSearchResults(res.items ?? []);
          setHasSearchedRecipients(true);
        })
        .catch((err: unknown) => {
          if (!active) return;
          setGrantSearchResults([]);
          setHasSearchedRecipients(true);
          setRecipientSearchError(
            err instanceof Error
              ? err.message
              : tx(
                  "Không thể tìm khách hàng lúc này.",
                  "Could not search customers right now.",
                ),
          );
        })
        .finally(() => {
          if (active) setSearchingRecipients(false);
        });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [grantSearchQuery, grantTarget, tx]);

  const addCandidateRecipient = (candidate: VoucherRecipientCandidate) => {
    setSelectedRecipients((prev) => {
      if (prev.some((item) => item.key === candidate.id || item.userId === candidate.id)) {
        return prev;
      }
      return [
        ...prev,
        {
          key: candidate.id,
          label: candidate.fullName
            ? `${candidate.fullName} (${candidate.email})`
            : candidate.email,
          userId: candidate.id,
          email: candidate.email,
        },
      ];
    });
    setGrantSearchQuery("");
    setGrantSearchResults([]);
    setHasSearchedRecipients(false);
    setRecipientSearchError(null);
    grantSearchInputRef.current?.focus();
  };

  const addDirectRecipientToken = () => {
    const token = grantSearchQuery.trim();
    if (!token) return;
    const uuidRegex = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
    const lower = token.toLowerCase();
    if (!uuidRegex.test(token) && !token.includes("@")) {
      showToast(
        tx(
          "Vui lòng chọn khách hàng từ gợi ý hoặc nhập đúng Email / User ID UUID.",
          "Please select a customer from suggestions or enter a valid Email / UUID.",
        ),
      );
      return;
    }
    setSelectedRecipients((prev) => {
      if (prev.some((item) => item.key === lower)) return prev;
      return [
        ...prev,
        uuidRegex.test(token)
          ? { key: lower, label: lower, userId: lower }
          : { key: lower, label: lower, email: lower },
      ];
    });
    setGrantSearchQuery("");
    setGrantSearchResults([]);
    setHasSearchedRecipients(false);
    setRecipientSearchError(null);
  };

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantTarget) return;

    const userIds: string[] = [];
    const emails: string[] = [];
    for (const item of selectedRecipients) {
      if (item.userId) userIds.push(item.userId);
      else if (item.email) emails.push(item.email);
    }

    const pendingToken = grantSearchQuery.trim();
    if (pendingToken && selectedRecipients.length === 0) {
      const uuidRegex = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
      if (uuidRegex.test(pendingToken)) userIds.push(pendingToken.toLowerCase());
      else if (pendingToken.includes("@")) emails.push(pendingToken.toLowerCase());
    }

    if (!userIds.length && !emails.length) {
      showToast(
        tx(
          "Vui lòng tìm và chọn ít nhất 1 khách hàng để phát voucher.",
          "Please search and select at least 1 customer.",
        ),
      );
      return;
    }

    setGranting(true);
    try {
      const res = await grantSellerVoucher(grantTarget.id, {
        ...(userIds.length ? { userIds } : {}),
        ...(emails.length ? { emails } : {}),
        ...(grantNote.trim() ? { note: grantNote.trim() } : {}),
      });
      const notFoundMsg = res.notFoundEmails.length
        ? tx(
            ` Không tìm thấy: ${res.notFoundEmails.join(", ")}.`,
            ` Not found: ${res.notFoundEmails.join(", ")}.`,
          )
        : "";
      showToast(
        tx(
          `Đã phát mã ${grantTarget.code} cho ${res.grantedCount} khách hàng${res.skippedCount ? ` (${res.skippedCount} đã có sẵn)` : ""}.${notFoundMsg}`,
          `Granted ${grantTarget.code} to ${res.grantedCount} customers${res.skippedCount ? ` (${res.skippedCount} already owned)` : ""}.${notFoundMsg}`,
        ),
      );
      if (res.grantedCount > 0 || res.skippedCount > 0) {
        closeGrantModal();
      }
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx(
              "Không thể phát voucher cho khách hàng.",
              "Could not grant voucher to customers.",
            ),
      );
    } finally {
      setGranting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="sc-kpi-grid-3">
        <div className="sc-kpi-box">
          <span className="sc-kpi-title">
            {tx(`Tổng mã voucher của ${shopName}`, `Total vouchers for ${shopName}`)}
          </span>
          <div className="sc-kpi-value">
            {vouchers.length} {tx("mã", "codes")}
          </div>
        </div>
        <div className="sc-kpi-box">
          <span className="sc-kpi-title">
            {tx("Đang mở phát hành", "Currently active")}
          </span>
          <div className="sc-kpi-value" style={{ color: "#0f766e" }}>
            {activeCount} {tx("mã", "codes")}
          </div>
          <div className="sc-kpi-foot">
            {tx(
              "Khách hàng có thể lưu tại gian hàng hoặc dùng ở Checkout",
              "Buyers can claim on storefront or apply at Checkout",
            )}
          </div>
        </div>
        <div className="sc-kpi-box">
          <span className="sc-kpi-title">
            {tx("Tổng lượt khách đã dùng / giữ", "Total claimed / redeemed")}
          </span>
          <div className="sc-kpi-value">
            {totalUsedCount} {tx("lượt", "uses")}
          </div>
          <div className="sc-kpi-foot">
            {tx(
              "Tính cộng dồn các đơn đang giữ chỗ và đã thanh toán thành công",
              "Sum of reserved checkouts and completed paid orders",
            )}
          </div>
        </div>
      </div>

      {/* Popup tạo / sửa Shop Voucher */}
      {voucherModalOpen && (
        <div
          aria-modal="true"
          className="sc-voucher-modal-backdrop"
          onClick={closeVoucherModal}
          role="dialog"
        >
          <form
            className="sc-voucher-modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleSubmitVoucher(e)}
          >
            <div className="sc-voucher-modal-header">
              <div>
                <h2 className="sc-voucher-modal-title">
                  {editingVoucher
                    ? tx(
                        `Chỉnh sửa Voucher Nháp: ${editingVoucher.code}`,
                        `Edit Draft Voucher: ${editingVoucher.code}`,
                      )
                    : tx("Tạo Mã Giảm Giá Mới Của Shop", "Create New Shop Voucher")}
                </h2>
                <p className="sc-voucher-modal-subtitle">
                  {tx(
                    "Thiết lập mã ưu đãi, điều kiện đơn hàng và thời gian áp dụng.",
                    "Configure discount value, order conditions, and validity window.",
                  )}
                </p>
              </div>
              <button
                aria-label={tx("Đóng", "Close")}
                className="sc-voucher-modal-close"
                disabled={saving}
                onClick={closeVoucherModal}
                type="button"
              >
                ✕
              </button>
            </div>

            <div className="sc-voucher-modal-body">
              {/* Nhóm 1: Thông tin cơ bản */}
              <div className="sc-voucher-form-section">
                <div className="sc-voucher-section-title">
                  {tx("1. Thông tin cơ bản", "1. Basic Information")}
                </div>
                <div className="sc-voucher-grid-code-title">
                  <div>
                    <label className="sc-field-label" htmlFor="sv-code">
                      {tx("Mã Voucher *", "Voucher Code *")}
                    </label>
                    <input
                      className="sc-input"
                      disabled={Boolean(editingVoucher)}
                      id="sv-code"
                      maxLength={32}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      placeholder={tx("VD: SHOPGIAM20K", "e.g. SHOPOFF20K")}
                      required
                      style={{ fontFamily: "monospace", letterSpacing: "0.03em" }}
                      value={code}
                    />
                  </div>
                  <div>
                    <label className="sc-field-label" htmlFor="sv-title">
                      {tx("Tên chương trình *", "Campaign title *")}
                    </label>
                    <input
                      className="sc-input"
                      id="sv-title"
                      maxLength={200}
                      onChange={(e) => setTitleVi(e.target.value)}
                      placeholder={tx(
                        "VD: Giảm 20.000₫ cho đơn từ 100K",
                        "e.g. 20,000₫ off orders from 100K",
                      )}
                      required
                      value={titleVi}
                    />
                  </div>
                </div>

                <div>
                  <label className="sc-field-label" htmlFor="sv-scope">
                    {tx("Hình thức phát *", "Distribution scope *")}
                  </label>
                  <select
                    className="sc-input"
                    id="sv-scope"
                    onChange={(e) =>
                      setDistributionScope(
                        e.target.value as VoucherDistributionScope,
                      )
                    }
                    value={distributionScope}
                  >
                    <option value="PUBLIC">
                      {tx(
                        "Công khai (Hiện trực tiếp trên trang gian hàng Shop)",
                        "Public (Shown directly on Shop storefront)",
                      )}
                    </option>
                    <option value="TARGETED">
                      {tx(
                        "Phát đích danh (Chỉ khách được Shop tặng mới dùng được)",
                        "Targeted (Shop-granted customers only)",
                      )}
                    </option>
                    <option value="CODE_ONLY">
                      {tx(
                        "Ẩn trên Shop (Khách tự nhập mã khi thanh toán)",
                        "Hidden on Shop (Manual code entry at checkout)",
                      )}
                    </option>
                  </select>
                </div>
              </div>

              {/* Nhóm 2: Mức giảm giá & Giới hạn */}
              <div className="sc-voucher-form-section">
                <div className="sc-voucher-section-title">
                  {tx("2. Mức giảm giá & Điều kiện", "2. Discount & Limits")}
                </div>
                <div
                  className={
                    type === "FIXED" ? "sc-voucher-grid-2" : "sc-voucher-grid-3"
                  }
                >
                  <div>
                    <label className="sc-field-label" htmlFor="sv-type">
                      {tx("Loại giảm giá *", "Discount type *")}
                    </label>
                    <select
                      className="sc-input"
                      id="sv-type"
                      onChange={(e) =>
                        setType(e.target.value as "FIXED" | "PERCENT")
                      }
                      value={type}
                    >
                      <option value="FIXED">
                        {tx("Giảm tiền trực tiếp (₫)", "Fixed amount (₫)")}
                      </option>
                      <option value="PERCENT">
                        {tx("Giảm theo phần trăm (%)", "Percentage (%)")}
                      </option>
                    </select>
                  </div>

                  {type === "FIXED" ? (
                    <div>
                      <label className="sc-field-label" htmlFor="sv-amount">
                        {tx("Số tiền giảm (₫) *", "Discount amount (₫) *")}
                      </label>
                      <input
                        className="sc-input"
                        id="sv-amount"
                        min={1000}
                        onChange={(e) => setAmountVnd(e.target.value)}
                        required
                        step={1000}
                        type="number"
                        value={amountVnd}
                      />
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="sc-field-label" htmlFor="sv-pct">
                          {tx("Phần trăm giảm (%) *", "Discount (%) *")}
                        </label>
                        <input
                          className="sc-input"
                          id="sv-pct"
                          max={100}
                          min={1}
                          onChange={(e) => setPercentage(e.target.value)}
                          required
                          type="number"
                          value={percentage}
                        />
                      </div>
                      <div>
                        <label className="sc-field-label" htmlFor="sv-cap">
                          {tx("Giảm tối đa (₫) *", "Max discount (₫) *")}
                        </label>
                        <input
                          className="sc-input"
                          id="sv-cap"
                          min={1000}
                          onChange={(e) => setMaxDiscountVnd(e.target.value)}
                          required
                          step={1000}
                          type="number"
                          value={maxDiscountVnd}
                        />
                      </div>
                    </>
                  )}
                </div>

                <div className="sc-voucher-grid-3">
                  <div>
                    <label className="sc-field-label" htmlFor="sv-min">
                      {tx("Đơn tối thiểu (₫)", "Min. order spend (₫)")}
                    </label>
                    <input
                      className="sc-input"
                      id="sv-min"
                      min={0}
                      onChange={(e) => setMinSpendVnd(e.target.value)}
                      step={1000}
                      type="number"
                      value={minSpendVnd}
                    />
                  </div>

                  <div>
                    <label className="sc-field-label" htmlFor="sv-total">
                      {tx("Tổng số lượt dùng *", "Total usage limit *")}
                    </label>
                    <input
                      className="sc-input"
                      id="sv-total"
                      max={1000000}
                      min={1}
                      onChange={(e) => setTotalLimit(e.target.value)}
                      required
                      type="number"
                      value={totalLimit}
                    />
                  </div>

                  <div>
                    <label className="sc-field-label" htmlFor="sv-per-user">
                      {tx("Tối đa / khách hàng *", "Max per customer *")}
                    </label>
                    <input
                      className="sc-input"
                      id="sv-per-user"
                      max={1000}
                      min={1}
                      onChange={(e) => setPerUserLimit(e.target.value)}
                      required
                      type="number"
                      value={perUserLimit}
                    />
                  </div>
                </div>
              </div>

              {/* Nhóm 3: Thời gian hiệu lực & Ghi chú */}
              <div className="sc-voucher-form-section">
                <div className="sc-voucher-section-title">
                  {tx("3. Thời gian hiệu lực & Ghi chú", "3. Validity & Notes")}
                </div>
                <div className="sc-voucher-grid-2">
                  <div>
                    <label className="sc-field-label" htmlFor="sv-start">
                      {tx("Bắt đầu hiệu lực *", "Valid from *")}
                    </label>
                    <input
                      className="sc-input"
                      id="sv-start"
                      onChange={(e) => setStartsAt(e.target.value)}
                      required
                      type="datetime-local"
                      value={startsAt}
                    />
                  </div>

                  <div>
                    <label className="sc-field-label" htmlFor="sv-end">
                      {tx("Kết thúc hiệu lực *", "Valid until *")}
                    </label>
                    <input
                      className="sc-input"
                      id="sv-end"
                      onChange={(e) => setEndsAt(e.target.value)}
                      required
                      type="datetime-local"
                      value={endsAt}
                    />
                  </div>
                </div>

                <div>
                  <label className="sc-field-label" htmlFor="sv-desc">
                    {tx(
                      "Mô tả điều kiện áp dụng (tùy chọn)",
                      "Eligibility notes (optional)",
                    )}
                  </label>
                  <textarea
                    className="sc-input"
                    id="sv-desc"
                    maxLength={500}
                    onChange={(e) => setDescriptionVi(e.target.value)}
                    placeholder={tx(
                      "VD: Áp dụng cho toàn bộ sản phẩm trong gian hàng...",
                      "e.g. Applicable to all products in the shop...",
                    )}
                    rows={2}
                    style={{ height: "auto", paddingTop: 8, paddingBottom: 8 }}
                    value={descriptionVi}
                  />
                </div>
              </div>
            </div>

            <div className="sc-voucher-modal-footer">
              <button
                className="sc-btn-outline"
                disabled={saving}
                onClick={closeVoucherModal}
                type="button"
              >
                {tx("Hủy", "Cancel")}
              </button>
              <button
                className="sc-btn-primary"
                disabled={saving}
                type="submit"
              >
                {saving
                  ? tx("Đang lưu...", "Saving...")
                  : editingVoucher
                    ? tx("Cập nhật Nháp", "Update Draft")
                    : tx("Tạo Voucher", "Create Voucher")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Danh sách Shop Vouchers */}
      <div className="sc-card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 12,
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 600 }}>
            {tx(
              `Danh sách Mã Giảm Giá của Shop (${vouchers.length})`,
              `Shop Voucher List (${vouchers.length})`,
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              className="sc-btn-outline"
              disabled={loading}
              onClick={() => void loadVouchers()}
              style={{ fontSize: 12.5, padding: "6px 12px" }}
              type="button"
            >
              {loading ? tx("Đang tải...", "Loading...") : tx("Làm mới", "Refresh")}
            </button>
            <button
              className="sc-btn-primary"
              onClick={openCreateModal}
              style={{ fontSize: 13, padding: "7px 14px" }}
              type="button"
            >
              {tx("+ Tạo Voucher mới", "+ Create Voucher")}
            </button>
          </div>
        </div>

        <div className="sc-table-wrap">
          <table className="sc-table">
            <thead>
              <tr>
                <th>{tx("Mã & Tên", "Code & Title")}</th>
                <th>{tx("Mức giảm / Điều kiện", "Discount / Terms")}</th>
                <th>{tx("Kênh phát", "Scope")}</th>
                <th>{tx("Đã dùng / Tổng", "Used / Limit")}</th>
                <th>{tx("Hiệu lực", "Validity")}</th>
                <th>{tx("Trạng thái", "Status")}</th>
                <th>{tx("Thao tác", "Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {vouchers.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    style={{
                      textAlign: "center",
                      color: "#64748b",
                      padding: 24,
                    }}
                  >
                    {loading
                      ? tx("Đang tải dữ liệu voucher...", "Loading voucher data...")
                      : tx(
                          'Shop chưa tạo mã giảm giá nào. Nhấn "+ Tạo Voucher mới" để bắt đầu.',
                          'No vouchers created yet. Click "+ Create Voucher" to get started.',
                        )}
                  </td>
                </tr>
              ) : (
                vouchers.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <div style={{ fontWeight: 700, color: "#0f766e" }}>
                        {v.code}
                      </div>
                      <div style={{ fontSize: 12.5, color: "#334155" }}>
                        {locale === "en"
                          ? v.title?.en || v.title?.vi
                          : v.title?.vi || v.title?.en}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {formatVoucherHeadline(v, locale)}
                      </div>
                      <div style={{ fontSize: 12, color: "#64748b" }}>
                        {formatVoucherSubtitle(v, locale)} · {v.perUserLimit}{" "}
                        {tx("lượt/người", "uses/buyer")}
                      </div>
                      {v.minSpendVnd > 0 && (
                        <div style={{ fontSize: 11.5, color: "#94a3b8" }}>
                          {tx("Đơn tối thiểu", "Min. spend")}{" "}
                          {formatVND(v.minSpendVnd)}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className="sc-pill-badge">
                        {getScopeLabel(v.distributionScope ?? "PUBLIC", locale)}
                      </span>
                    </td>
                    <td style={{ fontVariantNumeric: "tabular-nums" }}>
                      <strong>{v.usedTotalCount ?? 0}</strong> / {v.totalLimit}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      <div>
                        {tx("Từ:", "From:")}{" "}
                        {formatVoucherExpiry(v.startsAt, locale)}
                      </div>
                      <div>
                        {tx("Đến:", "To:")}{" "}
                        {formatVoucherExpiry(v.endsAt, locale)}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`sc-pill-badge ${v.adminSuspended
                            ? ""
                            : v.status === "ACTIVE"
                              ? "is-mint"
                              : ""
                          }`}
                      >
                        {v.adminSuspended
                          ? tx("Admin đã tạm ngưng", "Suspended by Admin")
                          : getStatusLabel(v.status, locale)}
                      </span>
                    </td>
                    <td>
                      <div
                        style={{ display: "flex", gap: 6, flexWrap: "wrap" }}
                      >
                        {v.status === "DRAFT" && !v.adminSuspended && (
                          <button
                            className="sc-btn-outline"
                            onClick={() => handleEditDraft(v)}
                            style={{ padding: "4px 8px", fontSize: 12 }}
                            type="button"
                          >
                            {tx("Sửa", "Edit")}
                          </button>
                        )}
                        {(v.status === "DRAFT" || v.status === "PAUSED") &&
                          !v.adminSuspended && (
                            <button
                              className="sc-btn-primary"
                              disabled={saving}
                              onClick={() => void handleTransition(v, "ACTIVE")}
                              style={{ padding: "4px 10px", fontSize: 12 }}
                              type="button"
                            >
                              {tx("Kích hoạt", "Activate")}
                            </button>
                          )}
                        {v.status === "ACTIVE" && (
                          <button
                            className="sc-btn-outline"
                            disabled={saving}
                            onClick={() => void handleTransition(v, "PAUSED")}
                            style={{ padding: "4px 8px", fontSize: 12 }}
                            type="button"
                          >
                            {tx("Tạm dừng", "Pause")}
                          </button>
                        )}
                        {!v.adminSuspended && (
                          <button
                            className="sc-btn-outline"
                            onClick={() => {
                              setGrantSearchQuery("");
                              setGrantSearchResults([]);
                              setHasSearchedRecipients(false);
                              setRecipientSearchError(null);
                              setSelectedRecipients([]);
                              setGrantNote("");
                              setGrantTarget(v);
                            }}
                            style={{
                              padding: "4px 8px",
                              fontSize: 12,
                              borderColor: "#0f766e",
                              color: "#0f766e",
                            }}
                            type="button"
                          >
                            {tx("Phát cho khách", "Grant")}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {grantTarget && (
        <div
          aria-labelledby="seller-grant-voucher-title"
          aria-modal="true"
          onClick={() => {
            if (!granting) closeGrantModal();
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
            ref={grantDialogRef}
            style={{
              width: "100%",
              maxWidth: 560,
              maxHeight: "90vh",
              overflowY: "auto",
              background: "var(--surface, #ffffff)",
              border: "1px solid var(--border, #cbd5e1)",
              borderRadius: 4,
              padding: 20,
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
              }}
            >
              <h2
                id="seller-grant-voucher-title"
                style={{
                  margin: 0,
                  fontSize: 18,
                  fontWeight: 600,
                  color: "var(--text, #0f172a)",
                }}
              >
                {tx(
                  `Phát voucher "${grantTarget.code}" cho khách hàng`,
                  `Grant voucher "${grantTarget.code}" to customers`,
                )}
              </h2>
              <button
                aria-label={tx("Đóng", "Close")}
                disabled={granting}
                onClick={closeGrantModal}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: 4,
                  border: "1px solid var(--border, #cbd5e1)",
                  background: "var(--surface, #ffffff)",
                  color: "var(--text, #0f172a)",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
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

            <p style={{ margin: 0, fontSize: 13, color: "var(--muted, #475569)" }}>
              {tx(
                'Tìm theo tên hoặc email để chọn một hay nhiều khách hàng. Voucher sẽ được gửi thẳng vào "Kho Voucher" của khách.',
                'Search by name or email to pick one or more customers. The voucher will be added straight to their "Voucher Wallet".',
              )}
            </p>

            <form
              onSubmit={(e) => void handleGrantSubmit(e)}
              style={{ display: "flex", flexDirection: "column", gap: 12 }}
            >
              <div>
                <label className="sc-field-label" htmlFor="grant-customer-search">
                  {tx("Tìm khách hàng *", "Search customers *")}
                </label>
                <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                  <input
                    aria-label={tx("Tìm khách hàng theo tên hoặc email", "Search customer by name or email")}
                    className="sc-input"
                    id="grant-customer-search"
                    onChange={(e) => {
                      const val = e.target.value;
                      setGrantSearchQuery(val);
                      if (val.trim().length < 2) {
                        setGrantSearchResults([]);
                        setHasSearchedRecipients(false);
                        setRecipientSearchError(null);
                      }
                    }}
                    placeholder={tx(
                      "Nhập tên hoặc email khách hàng (ít nhất 2 ký tự)...",
                      "Type customer name or email (min 2 chars)...",
                    )}
                    ref={grantSearchInputRef}
                    style={{ flex: 1, minHeight: 44 }}
                    type="text"
                    value={grantSearchQuery}
                  />
                  {(grantSearchQuery.includes("@") ||
                    /^[a-f0-9-]{36}$/i.test(grantSearchQuery.trim())) && (
                    <button
                      className="sc-btn-outline"
                      onClick={addDirectRecipientToken}
                      style={{ minHeight: 44, padding: "0 12px" }}
                      type="button"
                    >
                      {tx("Thêm", "Add")}
                    </button>
                  )}
                </div>

                {searchingRecipients && (
                  <div
                    style={{
                      marginTop: 6,
                      fontSize: 12.5,
                      color: "var(--muted, #475569)",
                    }}
                  >
                    {tx("Đang tìm khách hàng...", "Searching customers...")}
                  </div>
                )}

                {recipientSearchError && (
                  <div
                    role="alert"
                    style={{
                      marginTop: 6,
                      fontSize: 12.5,
                      color: "var(--error, #b91c1c)",
                    }}
                  >
                    {recipientSearchError}
                  </div>
                )}

                {!searchingRecipients &&
                  grantSearchQuery.trim().length >= 2 &&
                  grantSearchResults.length > 0 && (
                    <div
                      style={{
                        marginTop: 6,
                        border: "1px solid var(--border, #cbd5e1)",
                        borderRadius: 4,
                        background: "var(--surface, #ffffff)",
                        maxHeight: 200,
                        overflowY: "auto",
                      }}
                    >
                      {grantSearchResults.map((user) => {
                        const alreadySelected = selectedRecipients.some(
                          (item) => item.key === user.id || item.userId === user.id,
                        );
                        return (
                          <button
                            disabled={alreadySelected}
                            key={user.id}
                            onClick={() => addCandidateRecipient(user)}
                            style={{
                              width: "100%",
                              minHeight: 44,
                              padding: "8px 12px",
                              border: "none",
                              borderBottom: "1px solid #f1f5f9",
                              background: alreadySelected ? "#f8fafc" : "#ffffff",
                              textAlign: "left",
                              cursor: alreadySelected ? "default" : "pointer",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 8,
                              fontSize: 13.5,
                              color: "var(--text, #0f172a)",
                            }}
                            type="button"
                          >
                            <span>
                              <strong>{user.fullName || user.email}</strong>
                              {user.fullName ? ` · ${user.email}` : ""}
                            </span>
                            <span
                              style={{
                                fontSize: 12,
                                color: alreadySelected
                                  ? "var(--muted, #475569)"
                                  : "var(--brand, #0f766e)",
                                fontWeight: 600,
                              }}
                            >
                              {alreadySelected
                                ? tx("Đã chọn", "Selected")
                                : tx("Chọn", "Select")}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                {!searchingRecipients &&
                  hasSearchedRecipients &&
                  grantSearchQuery.trim().length >= 2 &&
                  grantSearchResults.length === 0 &&
                  !recipientSearchError && (
                    <div
                      style={{
                        marginTop: 6,
                        fontSize: 12.5,
                        color: "var(--muted, #475569)",
                      }}
                    >
                      {tx(
                        "Không tìm thấy khách hàng phù hợp.",
                        "No matching customers found.",
                      )}
                    </div>
                  )}
              </div>

              {selectedRecipients.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {selectedRecipients.map((item) => (
                    <span
                      key={item.key}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        padding: "4px 10px",
                        borderRadius: 999,
                        border: "1px solid var(--brand, #0f766e)",
                        background: "var(--brand-soft, #ccfbf1)",
                        color: "var(--text, #0f172a)",
                        fontSize: 12.5,
                      }}
                    >
                      <span>{item.label}</span>
                      <button
                        aria-label={tx(`Bỏ chọn ${item.label}`, `Remove ${item.label}`)}
                        onClick={() =>
                          setSelectedRecipients((prev) =>
                            prev.filter((r) => r.key !== item.key),
                          )
                        }
                        style={{
                          border: "none",
                          background: "transparent",
                          color: "var(--text, #0f172a)",
                          cursor: "pointer",
                          padding: 0,
                          fontSize: 14,
                          lineHeight: 1,
                        }}
                        type="button"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <div>
                <label className="sc-field-label" htmlFor="grant-note">
                  {tx("Lời nhắn tặng voucher", "Gift note")}
                </label>
                <input
                  className="sc-input"
                  id="grant-note"
                  maxLength={300}
                  onChange={(e) => setGrantNote(e.target.value)}
                  placeholder={tx(
                    "VD: Tri ân khách hàng thân thiết",
                    "e.g. Thank you loyal customer",
                  )}
                  style={{ minHeight: 44, marginTop: 4 }}
                  value={grantNote}
                />
                <p
                  style={{
                    margin: "4px 0 0",
                    fontSize: 12,
                    color: "var(--muted, #475569)",
                  }}
                >
                  {tx(
                    'Lời nhắn này sẽ hiển thị trực tiếp trên thẻ voucher trong "Kho Voucher" của khách hàng.',
                    'This note will appear on the voucher card inside the customer\'s "Voucher Wallet".',
                  )}
                </p>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: 8,
                  marginTop: 4,
                }}
              >
                <button
                  className="sc-btn-outline"
                  disabled={granting}
                  onClick={closeGrantModal}
                  style={{ minHeight: 44 }}
                  type="button"
                >
                  {tx("Hủy", "Cancel")}
                </button>
                <button
                  className="sc-btn-primary"
                  disabled={granting}
                  style={{ minHeight: 44 }}
                  type="submit"
                >
                  {granting
                    ? tx("Đang phát...", "Granting...")
                    : tx(
                        `Gửi vào Kho Voucher${selectedRecipients.length ? ` (${selectedRecipients.length})` : ""}`,
                        `Send to Wallets${selectedRecipients.length ? ` (${selectedRecipients.length})` : ""}`,
                      )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

