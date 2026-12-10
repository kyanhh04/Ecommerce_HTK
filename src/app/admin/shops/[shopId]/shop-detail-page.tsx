"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  adminApproveShop,
  adminGetShopById,
  adminRestoreShop,
  adminSuspendShop,
} from "@/features/admin/admin-api";
import type {
  AdminShop,
  AdminShopAuditLog,
  AdminShopDetail,
} from "@/features/admin/types";
import { AdminConfirmModal } from "@/components/admin-confirm-modal";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

interface ShopDetailPageProps {
  shopId: string;
}

type TxFn = (vi: string, en: string) => string;

function formatDate(value: string, locale: "vi" | "en", tx: TxFn) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? tx("Không có dữ liệu", "No data")
    : date.toLocaleString(locale === "en" ? "en-US" : "vi-VN");
}

function getStatusLabel(
  status: AdminShop["status"] | null | undefined,
  tx: TxFn,
) {
  switch (status) {
    case "ACTIVE":
      return tx("Đang hoạt động", "Active");
    case "PENDING":
      return tx("Chờ duyệt", "Pending");
    case "SUSPENDED":
      return tx("Tạm dừng", "Suspended");
    case "PENDING_DELETION":
      return tx("Chờ xóa", "Pending deletion");
    case "DELETION_BLOCKED":
      return tx("Tạm chặn xóa", "Deletion blocked");
    case "DELETED":
      return tx("Đã xóa", "Deleted");
    default:
      return "—";
  }
}

function formatRating(
  avg: number | undefined,
  count: number | undefined,
  locale: "vi" | "en",
  tx: TxFn,
) {
  if (!count || count <= 0 || typeof avg !== "number") {
    return tx("Chưa có đánh giá", "No ratings yet");
  }
  const avgStr =
    locale === "en" ? avg.toFixed(1) : avg.toFixed(1).replace(".", ",");
  const countStr = count.toLocaleString(locale === "en" ? "en-US" : "vi-VN");
  return `${avgStr}/5 (${countStr} ${tx("đánh giá", "reviews")})`;
}

function formatAuditReason(reason: string | null | undefined, tx: TxFn) {
  if (!reason) return tx("Không có ghi chú", "No notes");
  switch (reason) {
    case "Admin approved shop":
      return tx("Quản trị viên đã duyệt gian hàng", "Admin approved shop");
    case "Admin suspended shop":
      return tx("Quản trị viên đã tạm dừng gian hàng", "Admin suspended shop");
    case "Admin restored suspended shop":
      return tx(
        "Quản trị viên đã khôi phục gian hàng tạm dừng",
        "Admin restored suspended shop",
      );
    case "Admin restored shop":
      return tx("Quản trị viên đã khôi phục gian hàng", "Admin restored shop");
    default:
      return reason;
  }
}

export default function ShopDetailPage({ shopId }: ShopDetailPageProps) {
  const { locale, tx } = useI18n();
  const [shop, setShop] = useState<AdminShopDetail | null>(null);
  const [auditLogs, setAuditLogs] = useState<AdminShopAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logoLoadError, setLogoLoadError] = useState(false);
  const [bannerLoadError, setBannerLoadError] = useState(false);
  const [showStatusConfirm, setShowStatusConfirm] = useState(false);

  const loadShop = useCallback(async () => {
    try {
      const data = await adminGetShopById(shopId);
      setError(null);
      setLogoLoadError(false);
      setBannerLoadError(false);
      setShop(data);
      if (data.auditLogs) {
        setAuditLogs(data.auditLogs);
      }
    } catch (cause) {
      setShop(null);
      const msg =
        cause instanceof Error
          ? cause.message
          : tx("Không thể tải gian hàng.", "Unable to load shop.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [shopId, tx]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void loadShop();
      }
    });
    return () => {
      active = false;
    };
  }, [loadShop]);

  const handleStatusAction = () => {
    if (!shop) return;
    setShowStatusConfirm(true);
  };

  const handleConfirmStatusAction = async () => {
    if (!shop) return;
    setSaving(true);
    try {
      let updated: AdminShop;
      if (shop.status === "PENDING") {
        updated = await adminApproveShop(shop.id);
      } else if (shop.status === "ACTIVE") {
        updated = await adminSuspendShop(shop.id);
      } else {
        updated = await adminRestoreShop(shop.id);
      }
      setShop((current) => (current ? { ...current, ...updated } : current));
      setShowStatusConfirm(false);
      await loadShop();
      toast.success(
        tx("Đã cập nhật trạng thái gian hàng.", "Shop status updated."),
      );
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : tx("Không thể cập nhật gian hàng.", "Unable to update shop."),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="admin-data-page">
      <Link href="/admin/users">
        {tx("Quay lại Người dùng & Shop", "Back to Users & Shops")}
      </Link>
      <header className="admin-page-header">
        <div>
          <h1>{shop?.name || tx("Chi tiết gian hàng", "Shop Details")}</h1>
        </div>
        {shop && (
          <button
            className="admin-button secondary"
            disabled={saving}
            onClick={() => void handleStatusAction()}
            type="button"
          >
            {saving
              ? tx("Đang lưu...", "Saving...")
              : shop.status === "PENDING"
                ? tx("Duyệt gian hàng", "Approve shop")
                : shop.status === "ACTIVE"
                  ? tx("Tạm dừng gian hàng", "Suspend shop")
                  : tx("Khôi phục gian hàng", "Restore shop")}
          </button>
        )}
      </header>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
          <button
            className="admin-button secondary"
            onClick={() => void loadShop()}
            type="button"
          >
            {tx("Thử lại", "Retry")}
          </button>
        </div>
      )}
      {loading ? (
        <p aria-live="polite">{tx("Đang tải...", "Loading...")}</p>
      ) : shop ? (
        <>
          <section
            aria-label={tx("Thông tin gian hàng", "Shop information")}
            className="admin-data-card"
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 16,
                marginBottom: 20,
                paddingBottom: 16,
                borderBottom: "1px solid #e4e4e7",
              }}
            >
              <div
                style={{
                  width: 80,
                  height: 80,
                  borderRadius: 4,
                  overflow: "hidden",
                  border: "1px solid #e4e4e7",
                  background: "#f6f6f7",
                  flexShrink: 0,
                  display: "grid",
                  placeItems: "center",
                  color: "#71717a",
                  fontSize: 12,
                }}
              >
                {shop.logoUrl && !logoLoadError ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    alt={`Logo ${shop.name}`}
                    onError={() => setLogoLoadError(true)}
                    src={shop.logoUrl}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  <span>{tx("Chưa có logo", "No logo")}</span>
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 18, fontWeight: 600, color: "#18181b" }}>
                  {shop.name}
                </div>
                <div style={{ fontSize: 13, color: "#71717a", marginTop: 4 }}>
                  {getStatusLabel(shop.status, tx)}
                </div>
                {shop.slug && shop.status === "ACTIVE" && (
                  <Link
                    href={`/shops/${shop.slug}`}
                    style={{
                      display: "inline-block",
                      marginTop: 6,
                      fontSize: 13,
                      textDecoration: "underline",
                    }}
                  >
                    {tx("Xem trang gian hàng", "View shop page")}
                  </Link>
                )}
              </div>
            </div>

            {shop.bannerUrl && !bannerLoadError && (
              <div style={{ marginBottom: 20 }}>
                <div style={{ fontSize: 13, color: "#71717a", marginBottom: 8 }}>
                  {tx("Ảnh bìa", "Banner")}
                </div>
                <div
                  style={{
                    width: "100%",
                    maxWidth: 480,
                    aspectRatio: "16 / 6",
                    borderRadius: 4,
                    overflow: "hidden",
                    border: "1px solid #e4e4e7",
                    background: "#f6f6f7",
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    alt={tx(`Ảnh bìa ${shop.name}`, `${shop.name} banner`)}
                    onError={() => setBannerLoadError(true)}
                    src={shop.bannerUrl}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                </div>
              </div>
            )}

            <dl className="admin-detail-grid">
              <div>
                <dt>{tx("Mã gian hàng", "Shop ID")}</dt>
                <dd>{shop.id}</dd>
              </div>
              <div>
                <dt>{tx("Tên gian hàng", "Shop name")}</dt>
                <dd>{shop.name}</dd>
              </div>
              <div>
                <dt>{tx("Trạng thái", "Status")}</dt>
                <dd>{getStatusLabel(shop.status, tx)}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{shop.email || "—"}</dd>
              </div>
              <div>
                <dt>{tx("Số điện thoại", "Phone number")}</dt>
                <dd>{shop.phoneNumber || "—"}</dd>
              </div>
              <div>
                <dt>{tx("Chủ sở hữu", "Owner")}</dt>
                <dd>
                  <Link
                    href={`/admin/users/${shop.userId}`}
                    style={{ textDecoration: "underline" }}
                  >
                    {shop.userId}
                  </Link>
                </dd>
              </div>
              <div>
                <dt>{tx("Địa chỉ", "Address")}</dt>
                <dd>{shop.address || "—"}</dd>
              </div>
              <div>
                <dt>{tx("Đánh giá", "Rating")}</dt>
                <dd style={{ fontVariantNumeric: "tabular-nums" }}>
                  {formatRating(shop.ratingAvg, shop.ratingCount, locale, tx)}
                </dd>
              </div>
              <div>
                <dt>{tx("Người theo dõi", "Followers")}</dt>
                <dd style={{ fontVariantNumeric: "tabular-nums" }}>
                  {(shop.followerCount ?? 0).toLocaleString(
                    locale === "en" ? "en-US" : "vi-VN",
                  )}
                </dd>
              </div>
              <div>
                <dt>{tx("Ngày tạo", "Created at")}</dt>
                <dd>{formatDate(shop.createdAt, locale, tx)}</dd>
              </div>
              <div>
                <dt>{tx("Ngày duyệt", "Approved at")}</dt>
                <dd>
                  {shop.verifiedAt
                    ? formatDate(shop.verifiedAt, locale, tx)
                    : tx("Chưa duyệt", "Not approved")}
                </dd>
              </div>
              <div>
                <dt>{tx("Cập nhật gần nhất", "Last updated")}</dt>
                <dd>
                  {shop.updatedAt
                    ? formatDate(shop.updatedAt, locale, tx)
                    : "—"}
                </dd>
              </div>
              <div>
                <dt>{tx("Mô tả", "Description")}</dt>
                <dd>{shop.description || "—"}</dd>
              </div>
              {shop.blockedReason && (
                <div>
                  <dt>{tx("Lý do chặn xóa", "Deletion block reason")}</dt>
                  <dd>{shop.blockedReason}</dd>
                </div>
              )}
              {shop.deletionReason && (
                <div>
                  <dt>{tx("Lý do yêu cầu xóa", "Deletion request reason")}</dt>
                  <dd>{shop.deletionReason}</dd>
                </div>
              )}
              {shop.scheduledPurgeAt && (
                <div>
                  <dt>{tx("Dự kiến xóa vĩnh viễn", "Scheduled permanent purge")}</dt>
                  <dd>{formatDate(shop.scheduledPurgeAt, locale, tx)}</dd>
                </div>
              )}
              {shop.deletedAt && (
                <div>
                  <dt>{tx("Thời điểm xóa", "Deleted at")}</dt>
                  <dd>{formatDate(shop.deletedAt, locale, tx)}</dd>
                </div>
              )}
            </dl>
          </section>

          <section
            aria-label={tx("Lịch sử kiểm duyệt", "Moderation history")}
            className="admin-data-card"
          >
            <div className="admin-section-heading">
              <h2>{tx("Lịch sử kiểm duyệt", "Moderation History")}</h2>
            </div>
            {auditLogs.length === 0 ? (
              <p>{tx("Chưa có lịch sử kiểm duyệt.", "No moderation history yet.")}</p>
            ) : (
              <ul className="admin-detail-list">
                {auditLogs.map((entry) => (
                  <li key={entry.id}>
                    <strong>
                      {getStatusLabel(entry.oldStatus, tx)} →{" "}
                      {getStatusLabel(entry.newStatus, tx)}
                    </strong>
                    <span>{formatAuditReason(entry.reason, tx)}</span>
                    <span>{formatDate(entry.createdAt, locale, tx)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}

      {shop && (() => {
        const actionVi =
          shop.status === "PENDING"
            ? "Duyệt"
            : shop.status === "ACTIVE"
              ? "Tạm dừng"
              : "Khôi phục";
        const actionEn =
          shop.status === "PENDING"
            ? "Approve"
            : shop.status === "ACTIVE"
              ? "Suspend"
              : "Restore";
        return (
          <AdminConfirmModal
            busy={saving}
            busyLabel={tx("Đang xử lý...", "Processing...")}
            cancelLabel={tx("Hủy", "Cancel")}
            closeLabel={tx("Đóng", "Close")}
            confirmLabel={tx(`Xác nhận ${actionVi.toLowerCase()}`, `Confirm ${actionEn}`)}
            description={tx(
              `Bạn có chắc chắn muốn ${actionVi.toLowerCase()} gian hàng "${shop.name}"?`,
              `Are you sure you want to ${actionEn.toLowerCase()} shop "${shop.name}"?`,
            )}
            onCancel={() => setShowStatusConfirm(false)}
            onConfirm={() => void handleConfirmStatusAction()}
            open={showStatusConfirm}
            title={tx(`${actionVi} gian hàng`, `${actionEn} Shop`)}
            tone={shop.status === "ACTIVE" ? "danger" : "primary"}
          />
        );
      })()}
    </main>
  );
}
