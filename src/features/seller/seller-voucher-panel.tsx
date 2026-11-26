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
import { formatVND } from "@/lib/format";
import { useI18n, type SupportedLocale } from "@/lib/i18n/client";
import {
  formatVoucherExpiry,
  formatVoucherHeadline,
  formatVoucherSubtitle,
  type VoucherDistributionScope,
  type VoucherRecord,
  type VoucherStatus,
  type VoucherType,
} from "@/features/promotion/voucher-client";
import {
  createSellerVoucher,
  getSellerVouchers,
  grantSellerVoucher,
  transitionSellerVoucher,
  updateSellerVoucher,
  type SellerVoucherPayload,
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
    case "ARCHIVED":
      return isEn ? "Archived" : "Đã lưu trữ";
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

  const [editingVoucher, setEditingVoucher] = useState<VoucherRecord | null>(
    null,
  );
  const [code, setCode] = useState("");
  const [titleVi, setTitleVi] = useState("");
  const [descriptionVi, setDescriptionVi] = useState("");
  const [type, setType] = useState<VoucherType>("FIXED");
  const [amountVnd, setAmountVnd] = useState("20000");
  const [percentage, setPercentage] = useState("10");
  const [maxDiscountVnd, setMaxDiscountVnd] = useState("50000");
  const [enableShipBenefit, setEnableShipBenefit] = useState(false);
  const [shipBenefitType, setShipBenefitType] = useState<"FIXED" | "PERCENT">(
    "FIXED",
  );
  const [shipAmountVnd, setShipAmountVnd] = useState("15000");
  const [shipPercentage, setShipPercentage] = useState("100");
  const [shipMaxDiscountVnd, setShipMaxDiscountVnd] = useState("25000");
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

  // Grant modal/inline panel state
  const [grantTarget, setGrantTarget] = useState<VoucherRecord | null>(null);
  const [grantRecipientsRaw, setGrantRecipientsRaw] = useState("");
  const [grantNote, setGrantNote] = useState("");
  const [granting, setGranting] = useState(false);

  const loadVouchers = useCallback(async () => {
    setLoading(true);
    try {
      const page = await getSellerVouchers(1, 50);
      setVouchers(page.items ?? []);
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
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadVouchers();
  }, [loadVouchers]);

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
    setEnableShipBenefit(false);
    setShipBenefitType("FIXED");
    setShipAmountVnd("15000");
    setShipPercentage("100");
    setShipMaxDiscountVnd("25000");
    setMinSpendVnd("100000");
    setDistributionScope("PUBLIC");
    setTotalLimit("100");
    setPerUserLimit("1");
    setStartsAt(toLocalDateTimeInput(new Date()));
    setEndsAt(
      toLocalDateTimeInput(new Date(Date.now() + 7 * 24 * 3600 * 1000)),
    );
  };

  const handleEditDraft = (v: VoucherRecord) => {
    setEditingVoucher(v);
    setCode(v.code);
    setTitleVi(v.title?.vi || v.title?.en || v.code);
    setDescriptionVi(v.description?.vi || v.description?.en || "");
    setType(v.type);
    setAmountVnd(v.amountVnd ? String(v.amountVnd) : "20000");
    setPercentage(v.percentage ? String(v.percentage) : "10");
    setMaxDiscountVnd(v.maxDiscountVnd ? String(v.maxDiscountVnd) : "50000");
    if (v.shippingBenefit) {
      setEnableShipBenefit(true);
      setShipBenefitType(v.shippingBenefit.type);
      setShipAmountVnd(
        v.shippingBenefit.amountVnd ? String(v.shippingBenefit.amountVnd) : "15000",
      );
      setShipPercentage(
        v.shippingBenefit.percentage ? String(v.shippingBenefit.percentage) : "100",
      );
      setShipMaxDiscountVnd(
        v.shippingBenefit.maxDiscountVnd
          ? String(v.shippingBenefit.maxDiscountVnd)
          : "25000",
      );
    } else {
      setEnableShipBenefit(false);
    }
    setMinSpendVnd(String(v.minSpendVnd ?? 0));
    setDistributionScope(v.distributionScope ?? "PUBLIC");
    setTotalLimit(String(v.totalLimit));
    setPerUserLimit(String(v.perUserLimit));
    setStartsAt(toLocalDateTimeInput(new Date(v.startsAt)));
    setEndsAt(toLocalDateTimeInput(new Date(v.endsAt)));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmitVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code.trim().toUpperCase();
    const cleanTitle = titleVi.trim();
    if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(cleanCode)) {
      showToast(
        tx(
          "Mã voucher phải dài 3–32 ký tự, chỉ gồm chữ in hoa, số, '-' hoặc '_'.",
          "Voucher code must be 3–32 characters using uppercase letters, digits, '-' or '_'.",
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

    const includeShippingBenefit = type === "SHIPPING" || enableShipBenefit;
    const shippingBenefitPayload = includeShippingBenefit
      ? shipBenefitType === "FIXED"
        ? {
            type: "FIXED" as const,
            amountVnd: Math.max(1000, Math.round(Number(shipAmountVnd) || 0)),
            percentage: null,
            maxDiscountVnd: null,
          }
        : {
            type: "PERCENT" as const,
            amountVnd: null,
            percentage: Math.min(
              100,
              Math.max(1, Math.round(Number(shipPercentage) || 1)),
            ),
            maxDiscountVnd: Math.max(
              1000,
              Math.round(Number(shipMaxDiscountVnd) || 0),
            ),
          }
      : undefined;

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
        : type === "PERCENT"
          ? {
              percentage: Math.min(
                100,
                Math.max(1, Math.round(Number(percentage) || 1)),
              ),
              maxDiscountVnd: Math.max(
                1000,
                Math.round(Number(maxDiscountVnd) || 0),
              ),
            }
          : {}),
      ...(shippingBenefitPayload
        ? { shippingBenefit: shippingBenefitPayload }
        : {}),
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
    status: "ACTIVE" | "PAUSED" | "ARCHIVED",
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

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantTarget) return;
    const tokens = grantRecipientsRaw
      .split(/[\s,;]+/)
      .map((item) => item.trim())
      .filter(Boolean);
    if (!tokens.length) {
      showToast(
        tx(
          "Vui lòng nhập ít nhất 1 Email hoặc User ID khách hàng.",
          "Please enter at least 1 customer Email or User ID.",
        ),
      );
      return;
    }

    const uuidRegex = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
    const userIds: string[] = [];
    const emails: string[] = [];
    for (const token of tokens) {
      if (uuidRegex.test(token)) userIds.push(token.toLowerCase());
      else if (token.includes("@")) emails.push(token.toLowerCase());
      else {
        showToast(
          tx(
            `Giá trị không hợp lệ (không phải email hay UUID): ${token}`,
            `Invalid entry (not an email or UUID): ${token}`,
          ),
        );
        return;
      }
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
        setGrantTarget(null);
        setGrantRecipientsRaw("");
        setGrantNote("");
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
          <div className="sc-kpi-foot">
            {tx(
              "Bao gồm nháp, đang chạy và đã lưu trữ",
              "Includes drafts, active, and archived vouchers",
            )}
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

      {/* Form tạo / sửa Shop Voucher */}
      <form className="sc-card" onSubmit={(e) => void handleSubmitVoucher(e)}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 12,
          }}
        >
          <div style={{ fontSize: 15, fontWeight: 600 }}>
            {editingVoucher
              ? tx(
                  `Chỉnh sửa Voucher Nháp: ${editingVoucher.code}`,
                  `Edit Draft Voucher: ${editingVoucher.code}`,
                )
              : tx("Tạo Mã Giảm Giá Mới Của Shop", "Create New Shop Voucher")}
          </div>
          {editingVoucher && (
            <button
              className="sc-btn-outline"
              onClick={resetForm}
              style={{ fontSize: 12, padding: "4px 10px" }}
              type="button"
            >
              {tx("Hủy sửa", "Cancel edit")}
            </button>
          )}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
            gap: 12,
          }}
        >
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
                "VD: Giảm 20.000₫ đơn từ 100K",
                "e.g. 20,000₫ off orders from 100K",
              )}
              required
              value={titleVi}
            />
          </div>

          <div>
            <label className="sc-field-label" htmlFor="sv-scope">
              {tx("Hình thức phát *", "Distribution scope *")}
            </label>
            <select
              className="sc-input"
              id="sv-scope"
              onChange={(e) =>
                setDistributionScope(e.target.value as VoucherDistributionScope)
              }
              value={distributionScope}
            >
              <option value="PUBLIC">
                {tx("Công khai (Hiện trên trang Shop)", "Public (Shown on Shop page)")}
              </option>
              <option value="TARGETED">
                {tx(
                  "Phát đích danh (Chỉ khách được Shop tặng)",
                  "Targeted (Shop-granted customers only)",
                )}
              </option>
              <option value="CODE_ONLY">
                {tx("Ẩn trên Shop (Khách tự nhập mã)", "Hidden on Shop (Code entry only)")}
              </option>
            </select>
          </div>

          <div>
            <label className="sc-field-label" htmlFor="sv-type">
              {tx("Loại giảm giá *", "Discount type *")}
            </label>
            <select
              className="sc-input"
              id="sv-type"
              onChange={(e) => setType(e.target.value as VoucherType)}
              value={type}
            >
              <option value="FIXED">
                {tx("Giảm tiền trực tiếp (₫)", "Fixed amount (₫)")}
              </option>
              <option value="PERCENT">
                {tx("Giảm theo phần trăm (%)", "Percentage (%)")}
              </option>
              <option value="SHIPPING">
                {tx(
                  "Mã Freeship (Chỉ trợ giá vận chuyển)",
                  "Freeship only (Shipping subsidy)",
                )}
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
          ) : type === "PERCENT" ? (
            <>
              <div>
                <label className="sc-field-label" htmlFor="sv-pct">
                  {tx("Phần trăm giảm (1–100%) *", "Discount percent (1–100%) *")}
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
                  {tx("Giảm tối đa (₫) *", "Max discount cap (₫) *")}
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
          ) : null}

          {type !== "SHIPPING" && (
            <div style={{ display: "flex", alignItems: "flex-end", paddingBottom: 8 }}>
              <label
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                <input
                  checked={enableShipBenefit}
                  onChange={(e) => setEnableShipBenefit(e.target.checked)}
                  type="checkbox"
                />
                <span>
                  {tx(
                    "Kèm ưu đãi phí vận chuyển",
                    "Include shipping fee subsidy",
                  )}
                </span>
              </label>
            </div>
          )}

          {(type === "SHIPPING" || enableShipBenefit) && (
            <>
              <div>
                <label className="sc-field-label" htmlFor="sv-ship-type">
                  {tx("Kiểu trợ giá ship *", "Shipping benefit type *")}
                </label>
                <select
                  className="sc-input"
                  id="sv-ship-type"
                  onChange={(e) =>
                    setShipBenefitType(e.target.value as "FIXED" | "PERCENT")
                  }
                  value={shipBenefitType}
                >
                  <option value="FIXED">
                    {tx("Giảm ship cố định (₫)", "Fixed shipping off (₫)")}
                  </option>
                  <option value="PERCENT">
                    {tx("Giảm ship theo %", "Percent shipping off (%)")}
                  </option>
                </select>
              </div>
              {shipBenefitType === "FIXED" ? (
                <div>
                  <label className="sc-field-label" htmlFor="sv-ship-amt">
                    {tx("Mức giảm phí ship (₫) *", "Shipping discount (₫) *")}
                  </label>
                  <input
                    className="sc-input"
                    id="sv-ship-amt"
                    min={1000}
                    onChange={(e) => setShipAmountVnd(e.target.value)}
                    required
                    step={1000}
                    type="number"
                    value={shipAmountVnd}
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="sc-field-label" htmlFor="sv-ship-pct">
                      {tx("% giảm phí ship *", "Shipping % off *")}
                    </label>
                    <input
                      className="sc-input"
                      id="sv-ship-pct"
                      max={100}
                      min={1}
                      onChange={(e) => setShipPercentage(e.target.value)}
                      required
                      type="number"
                      value={shipPercentage}
                    />
                  </div>
                  <div>
                    <label className="sc-field-label" htmlFor="sv-ship-cap">
                      {tx("Giảm ship tối đa (₫) *", "Max shipping cap (₫) *")}
                    </label>
                    <input
                      className="sc-input"
                      id="sv-ship-cap"
                      min={1000}
                      onChange={(e) => setShipMaxDiscountVnd(e.target.value)}
                      required
                      step={1000}
                      type="number"
                      value={shipMaxDiscountVnd}
                    />
                  </div>
                </>
              )}
            </>
          )}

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

        <div
          style={{
            marginTop: 12,
            display: "flex",
            gap: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <input
            aria-label={tx("Mô tả điều kiện", "Condition description")}
            className="sc-input"
            maxLength={500}
            onChange={(e) => setDescriptionVi(e.target.value)}
            placeholder={tx(
              "Mô tả thêm về điều kiện áp dụng (tùy chọn)",
              "Optional notes about voucher eligibility conditions",
            )}
            style={{ flex: 1, minWidth: 240 }}
            value={descriptionVi}
          />
          <button
            className="sc-btn-primary"
            disabled={saving}
            style={{ height: 38, padding: "0 18px" }}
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

      {/* Form phát đích danh cho khách hàng */}
      {grantTarget && (
        <form
          className="sc-card"
          onSubmit={(e) => void handleGrantSubmit(e)}
          style={{
            borderColor: "#0f766e",
            background: "#f0fdfa",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 8,
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 14.5, color: "#0f766e" }}>
              {tx(
                `Phát Voucher "${grantTarget.code}" cho Khách Hàng Cụ Thể`,
                `Grant Voucher "${grantTarget.code}" to Specific Customers`,
              )}
            </div>
            <button
              className="sc-btn-outline"
              onClick={() => setGrantTarget(null)}
              style={{ fontSize: 12, padding: "4px 10px" }}
              type="button"
            >
              {tx("Đóng", "Close")}
            </button>
          </div>
          <p style={{ margin: "0 0 10px", fontSize: 12.5, color: "#475569" }}>
            {tx(
              'Nhập danh sách Email (hoặc User ID UUID), phân tách bằng dấu phẩy hoặc xuống dòng. Voucher sẽ được thêm thẳng vào "Kho Voucher" của khách hàng đó.',
              'Enter customer Emails (or User UUIDs), separated by commas or newlines. The voucher will be added straight to their "Voucher Wallet".',
            )}
          </p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "2fr 1.2fr auto",
              gap: 10,
              alignItems: "end",
            }}
          >
            <div>
              <label className="sc-field-label" htmlFor="grant-emails">
                {tx("Email / User ID khách hàng *", "Customer Emails / User IDs *")}
              </label>
              <textarea
                className="sc-input"
                id="grant-emails"
                onChange={(e) => setGrantRecipientsRaw(e.target.value)}
                placeholder={tx(
                  "vd: buyer@example.com, khachvip@gmail.com",
                  "e.g. buyer@example.com, vip@gmail.com",
                )}
                required
                rows={2}
                style={{ paddingTop: 8 }}
                value={grantRecipientsRaw}
              />
            </div>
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
                value={grantNote}
              />
            </div>
            <button
              className="sc-btn-primary"
              disabled={granting}
              style={{ height: 38 }}
              type="submit"
            >
              {granting
                ? tx("Đang phát...", "Granting...")
                : tx("Gửi vào Kho Voucher", "Send to Wallets")}
            </button>
          </div>
        </form>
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
          <button
            className="sc-btn-outline"
            disabled={loading}
            onClick={() => void loadVouchers()}
            style={{ fontSize: 12, padding: "5px 12px" }}
            type="button"
          >
            {loading ? tx("Đang tải...", "Loading...") : tx("Làm mới", "Refresh")}
          </button>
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
                          "Shop chưa tạo mã giảm giá nào. Hãy tạo mã ở biểu mẫu phía trên.",
                          "No vouchers created yet. Create one using the form above.",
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
                        {!v.adminSuspended && v.status !== "ARCHIVED" && (
                          <button
                            className="sc-btn-outline"
                            onClick={() => setGrantTarget(v)}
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
                        {v.status !== "ARCHIVED" && (
                          <button
                            className="sc-btn-outline"
                            disabled={saving}
                            onClick={() => void handleTransition(v, "ARCHIVED")}
                            style={{
                              padding: "4px 8px",
                              fontSize: 12,
                              color: "#dc2626",
                            }}
                            type="button"
                          >
                            {tx("Lưu trữ", "Archive")}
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
    </div>
  );
}

