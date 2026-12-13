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

import React, { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  createShopCategoryRequest,
  type SellerCategoryRequest,
  type SellerOrder,
  type SellerSku,
} from "@/features/seller/seller-api";
import {
  getProviderDisplayName,
  type ShipmentView,
  type ShippingLabelResult,
} from "@/features/shipping/shipping-client";
import { formatVND } from "@/lib/format";
import type { SupportedLocale } from "@/lib/i18n/client";
import { useDialogA11y } from "@/lib/use-dialog-a11y";

interface ShippingLabelModalProps {
  labelPreview: {
    shipment: ShipmentView;
    order: SellerOrder;
    label: ShippingLabelResult;
  } | null;
  locale: SupportedLocale;
  shopName: string;
  shopPhone: string;
  onClose: () => void;
  tx: (vi: string, en: string) => string;
}

export function SellerShippingLabelModal({
  labelPreview,
  locale,
  shopName,
  shopPhone,
  onClose,
  tx,
}: ShippingLabelModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [qrResult, setQrResult] = useState<{
    code: string;
    dataUrl: string;
  } | null>(null);
  useDialogA11y({ open: Boolean(labelPreview), onClose, dialogRef });

  const trackingCode = labelPreview?.label.trackingCode ?? "";

  useEffect(() => {
    if (!trackingCode) return;
    let active = true;
    void QRCode.toDataURL(trackingCode, {
      width: 168,
      margin: 1,
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (active) setQrResult({ code: trackingCode, dataUrl: url });
      })
      .catch(() => {
        if (active) setQrResult(null);
      });
    return () => {
      active = false;
    };
  }, [trackingCode]);

  const qrDataUrl =
    qrResult && qrResult.code === trackingCode ? qrResult.dataUrl : null;

  if (!labelPreview) return null;

  return (
    <div
      aria-modal="true"
      onClick={onClose}
      role="dialog"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.55)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        ref={dialogRef}
        style={{
          width: "100%",
          maxWidth: 460,
          background: "#ffffff",
          borderRadius: 12,
          padding: 20,
          border: "2px dashed var(--brand, #0f766e)",
          boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
        tabIndex={-1}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <strong style={{ fontSize: 16 }}>
            {tx("PHIẾU GỬI HÀNG", "SHIPPING LABEL")} ·{" "}
            {getProviderDisplayName(labelPreview.label.provider, locale)}
          </strong>
          <button
            aria-label={tx("Đóng", "Close")}
            onClick={onClose}
            style={{
              border: "1px solid #cbd5e1",
              background: "#fff",
              borderRadius: 6,
              padding: "2px 8px",
              cursor: "pointer",
            }}
            type="button"
          >
            ×
          </button>
        </div>
        <div
          style={{
            padding: "10px 14px",
            background: "#f0fdfa",
            borderRadius: 8,
            textAlign: "center",
            border: "1px solid #99f6e4",
          }}
        >
          <div style={{ fontSize: 11.5, color: "var(--brand, #0f766e)" }}>
            {tx("MÃ VẬN ĐƠN", "TRACKING CODE")}
          </div>
          <div
            style={{
              fontSize: 19,
              fontWeight: 800,
              letterSpacing: 1,
              color: "#0f172a",
            }}
          >
            {labelPreview.label.trackingCode}
          </div>
          {qrDataUrl && (
            <div style={{ marginTop: 10, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={`QR ${labelPreview.label.trackingCode}`}
                height={148}
                src={qrDataUrl}
                style={{
                  background: "#ffffff",
                  padding: 6,
                  borderRadius: 6,
                  border: "1px solid #cbd5e1",
                }}
                width={148}
              />
              <span style={{ fontSize: 11.5, color: "#475569" }}>
                {tx("Quét mã QR để đọc mã vận đơn", "Scan QR to read tracking code")}
              </span>
            </div>
          )}
        </div>
        <div style={{ fontSize: 13, lineHeight: 1.55, color: "#1e293b" }}>
          <div>
            <strong>{tx("Người gửi:", "From:")}</strong> {shopName} ({shopPhone})
          </div>
          <div>
            <strong>{tx("Người nhận:", "To:")}</strong>{" "}
            {labelPreview.order.address?.recipientName || "—"} (
            {labelPreview.order.address?.phone || "—"})
          </div>
          <div style={{ color: "#475569" }}>
            {[
              labelPreview.order.address?.streetAddress,
              labelPreview.order.address?.ward,
              labelPreview.order.address?.district,
              labelPreview.order.address?.province,
            ]
              .filter(Boolean)
              .join(", ")}
          </div>
          <div style={{ marginTop: 6 }}>
            <strong>{tx("Thu hộ COD:", "COD Amount:")}</strong>{" "}
            <span style={{ color: "#b91c1c", fontWeight: 700 }}>
              {formatVND(labelPreview.shipment.codAmountVnd)}
            </span>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          {(labelPreview.label.url || labelPreview.label.printUrl) && (
            <a
              className="sc-btn-outline"
              href={labelPreview.label.url || labelPreview.label.printUrl}
              rel="noreferrer"
              target="_blank"
            >
              {tx("Mở link hãng", "Open carrier label")}
            </a>
          )}
          <button
            className="sc-btn-primary"
            onClick={() => window.print()}
            type="button"
          >
            {tx("In phiếu", "Print")}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ParcelProfileModalProps {
  parcelModalProduct: {
    productName: string;
    skus: SellerSku[];
  } | null;
  parcelSkuId: string;
  parcelWeightGram: string;
  parcelLengthCm: string;
  parcelWidthCm: string;
  parcelHeightCm: string;
  loadingParcelProfile: boolean;
  savingParcelProfile: boolean;
  onChangeSku: (skuId: string) => void;
  onChangeWeight: (v: string) => void;
  onChangeLength: (v: string) => void;
  onChangeWidth: (v: string) => void;
  onChangeHeight: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
  tx: (vi: string, en: string) => string;
}

export function SellerParcelProfileModal({
  parcelModalProduct,
  parcelSkuId,
  parcelWeightGram,
  parcelLengthCm,
  parcelWidthCm,
  parcelHeightCm,
  loadingParcelProfile,
  savingParcelProfile,
  onChangeSku,
  onChangeWeight,
  onChangeLength,
  onChangeWidth,
  onChangeHeight,
  onSubmit,
  onClose,
  tx,
}: ParcelProfileModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y({
    open: Boolean(parcelModalProduct),
    busy: savingParcelProfile,
    onClose,
    dialogRef,
  });

  if (!parcelModalProduct) return null;

  return (
    <div
      aria-modal="true"
      onClick={onClose}
      role="dialog"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.5)",
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        ref={dialogRef}
        style={{
          width: "100%",
          maxWidth: 440,
          background: "#ffffff",
          borderRadius: 12,
          padding: 20,
          boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
        tabIndex={-1}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <strong style={{ fontSize: 15.5 }}>
            {tx("Cấu hình đóng gói sản phẩm", "Variant Shipping Profile")}
          </strong>
          <button
            aria-label={tx("Đóng", "Close")}
            onClick={onClose}
            style={{
              border: "1px solid #cbd5e1",
              background: "#fff",
              borderRadius: 6,
              padding: "2px 8px",
              cursor: "pointer",
            }}
            type="button"
          >
            ×
          </button>
        </div>
        <div style={{ fontSize: 13, color: "#52525b" }}>
          {parcelModalProduct.productName}
        </div>
        <form
          onSubmit={onSubmit}
          style={{ display: "flex", flexDirection: "column", gap: 10 }}
        >
          <div>
            <label className="sc-field-label" htmlFor="parcel-sku-select">
              {tx("Chọn phân loại", "Select Variant")}
            </label>
            <select
              className="sc-input"
              id="parcel-sku-select"
              onChange={(e) => onChangeSku(e.target.value)}
              value={parcelSkuId}
            >
              {parcelModalProduct.skus.map((s) => (
                <option key={s.skuId} value={s.skuId}>
                  {s.variantName}
                </option>
              ))}
            </select>
          </div>
          {loadingParcelProfile ? (
            <div style={{ fontSize: 13, color: "#71717a" }}>
              {tx("Đang tải thông số đóng gói...", "Loading parcel profile...")}
            </div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label className="sc-field-label" htmlFor="parcel-weight">
                  {tx("Cân nặng (gram)", "Weight (gram)")}
                </label>
                <input
                  className="sc-input"
                  id="parcel-weight"
                  max={50000}
                  min={1}
                  onChange={(e) => onChangeWeight(e.target.value)}
                  required
                  type="number"
                  value={parcelWeightGram}
                />
              </div>
              <div>
                <label className="sc-field-label" htmlFor="parcel-length">
                  {tx("Dài (cm)", "Length (cm)")}
                </label>
                <input
                  className="sc-input"
                  id="parcel-length"
                  max={200}
                  min={1}
                  onChange={(e) => onChangeLength(e.target.value)}
                  required
                  type="number"
                  value={parcelLengthCm}
                />
              </div>
              <div>
                <label className="sc-field-label" htmlFor="parcel-width">
                  {tx("Rộng (cm)", "Width (cm)")}
                </label>
                <input
                  className="sc-input"
                  id="parcel-width"
                  max={200}
                  min={1}
                  onChange={(e) => onChangeWidth(e.target.value)}
                  required
                  type="number"
                  value={parcelWidthCm}
                />
              </div>
              <div>
                <label className="sc-field-label" htmlFor="parcel-height">
                  {tx("Cao (cm)", "Height (cm)")}
                </label>
                <input
                  className="sc-input"
                  id="parcel-height"
                  max={200}
                  min={1}
                  onChange={(e) => onChangeHeight(e.target.value)}
                  required
                  type="number"
                  value={parcelHeightCm}
                />
              </div>
            </div>
          )}
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 8,
              marginTop: 6,
            }}
          >
            <button className="sc-btn-outline" onClick={onClose} type="button">
              {tx("Hủy", "Cancel")}
            </button>
            <button
              className="sc-btn-primary"
              disabled={savingParcelProfile || loadingParcelProfile}
              type="submit"
            >
              {savingParcelProfile
                ? tx("Đang lưu...", "Saving...")
                : tx("Lưu cấu hình", "Save profile")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface CategoryRequestModalProps {
  open: boolean;
  shopId: string | null;
  categoryRequests: SellerCategoryRequest[];
  proposedCategoryName: string;
  proposedCategoryReason: string;
  submittingCategoryRequest: boolean;
  onChangeName: (v: string) => void;
  onChangeReason: (v: string) => void;
  onSetSubmitting: (v: boolean) => void;
  onCreated: (created: SellerCategoryRequest) => void;
  onClose: () => void;
  showToast: (msg: string) => void;
  tx: (vi: string, en: string) => string;
}

export function SellerCategoryRequestModal({
  open,
  shopId,
  categoryRequests,
  proposedCategoryName,
  proposedCategoryReason,
  submittingCategoryRequest,
  onChangeName,
  onChangeReason,
  onSetSubmitting,
  onCreated,
  onClose,
  showToast,
  tx,
}: CategoryRequestModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y({
    open: Boolean(open && shopId),
    busy: submittingCategoryRequest,
    onClose,
    dialogRef,
  });

  if (!open || !shopId) return null;

  return (
    <div
      aria-modal="true"
      className="sc-modal-backdrop"
      onClick={onClose}
      role="dialog"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(15, 23, 42, 0.45)",
        display: "grid",
        placeItems: "center",
        padding: 16,
        zIndex: 1100,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        ref={dialogRef}
        style={{
          width: "100%",
          maxWidth: 540,
          maxHeight: "88vh",
          overflowY: "auto",
          background: "#ffffff",
          border: "1px solid #e4e4e7",
          borderRadius: 8,
          padding: 20,
          display: "grid",
          gap: 16,
        }}
        tabIndex={-1}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <h3
            style={{
              margin: 0,
              fontSize: 18,
              fontWeight: 700,
              color: "#18181b",
            }}
          >
            {tx("Đề xuất danh mục mới", "Propose a new category")}
          </h3>
          <button
            aria-label={tx("Đóng", "Close")}
            className="sc-btn-outline"
            onClick={onClose}
            type="button"
          >
            {tx("Đóng", "Close")}
          </button>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const trimmed = proposedCategoryName.trim();
            if (!trimmed) {
              showToast(
                tx(
                  "Vui lòng nhập tên danh mục đề xuất.",
                  "Please enter a proposed category name.",
                ),
              );
              return;
            }
            onSetSubmitting(true);
            try {
              const created = await createShopCategoryRequest(shopId, {
                name: trimmed,
                reason: proposedCategoryReason.trim() || undefined,
              });
              onCreated(created);
              onChangeName("");
              onChangeReason("");
              showToast(
                tx(
                  "Đã gửi đề xuất danh mục tới quản trị viên.",
                  "Category proposal submitted to admin.",
                ),
              );
            } catch (err) {
              showToast(
                err instanceof Error
                  ? err.message
                  : tx(
                      "Không thể gửi đề xuất danh mục.",
                      "Failed to submit category proposal.",
                    ),
              );
            } finally {
              onSetSubmitting(false);
            }
          }}
          style={{ display: "grid", gap: 12 }}
        >
          <div>
            <label className="sc-field-label" htmlFor="propose-cat-name">
              {tx("Tên danh mục đề xuất", "Proposed category name")}{" "}
              <span style={{ color: "#e5482d" }}>*</span>
            </label>
            <input
              className="sc-input"
              id="propose-cat-name"
              maxLength={120}
              onChange={(e) => onChangeName(e.target.value)}
              placeholder={tx("Ví dụ: Phụ kiện thú cưng", "e.g. Pet Accessories")}
              required
              type="text"
              value={proposedCategoryName}
            />
          </div>
          <div>
            <label className="sc-field-label" htmlFor="propose-cat-reason">
              {tx("Lý do / mô tả ngắn (tùy chọn)", "Reason / short note (optional)")}
            </label>
            <textarea
              className="sc-input"
              id="propose-cat-reason"
              maxLength={500}
              onChange={(e) => onChangeReason(e.target.value)}
              placeholder={tx(
                "Mô tả ngắn dòng sản phẩm bạn muốn đăng vào danh mục này...",
                "Briefly describe products you plan to list under this category...",
              )}
              rows={3}
              value={proposedCategoryReason}
            />
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button
              className="sc-btn-primary"
              disabled={submittingCategoryRequest || !proposedCategoryName.trim()}
              type="submit"
            >
              {submittingCategoryRequest
                ? tx("Đang gửi...", "Submitting...")
                : tx("Gửi đề xuất", "Submit proposal")}
            </button>
          </div>
        </form>

        <div
          style={{
            borderTop: "1px solid #e4e4e7",
            paddingTop: 14,
            display: "grid",
            gap: 8,
          }}
        >
          <strong style={{ fontSize: 14, color: "#18181b" }}>
            {tx("Đề xuất đã gửi của gian hàng", "Your shop's proposals")} (
            {categoryRequests.length})
          </strong>
          {categoryRequests.length === 0 ? (
            <p style={{ margin: 0, fontSize: 13, color: "#71717a" }}>
              {tx("Chưa có đề xuất nào.", "No proposals yet.")}
            </p>
          ) : (
            <ul
              style={{
                listStyle: "none",
                margin: 0,
                padding: 0,
                display: "grid",
                gap: 8,
              }}
            >
              {categoryRequests.map((req) => (
                <li
                  key={req.requestId}
                  style={{
                    border: "1px solid #e4e4e7",
                    borderRadius: 6,
                    padding: "10px 12px",
                    display: "grid",
                    gap: 4,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <strong style={{ fontSize: 14, color: "#18181b" }}>
                      {req.proposedName}
                    </strong>
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        padding: "2px 8px",
                        borderRadius: 999,
                        background:
                          req.status === "APPROVED"
                            ? "#ecfdf5"
                            : req.status === "REJECTED"
                              ? "#fef2f2"
                              : "#fef3c7",
                        color:
                          req.status === "APPROVED"
                            ? "#047857"
                            : req.status === "REJECTED"
                              ? "#b91c1c"
                              : "#b45309",
                      }}
                    >
                      {req.status === "APPROVED"
                        ? tx("Đã duyệt", "Approved")
                        : req.status === "REJECTED"
                          ? tx("Từ chối", "Rejected")
                          : tx("Chờ duyệt", "Pending")}
                    </span>
                  </div>
                  {req.reason && (
                    <span style={{ fontSize: 13, color: "#52525b" }}>
                      {req.reason}
                    </span>
                  )}
                  {req.adminNote && (
                    <span style={{ fontSize: 12, color: "#71717a" }}>
                      {tx("Phản hồi quản trị:", "Admin note:")} {req.adminNote}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
