"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  adminApproveShop,
  adminGetShopAuditLogs,
  adminGetShopById,
  adminRestoreShop,
  adminSuspendShop,
} from "@/features/admin/admin-api";
import type {
  AdminShop,
  AdminShopAuditLog,
  AdminShopDetail,
} from "@/features/admin/types";

interface ShopDetailPageProps {
  shopId: string;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Không có dữ liệu"
    : date.toLocaleString("vi-VN");
}

function getStatusLabel(status: AdminShop["status"]) {
  switch (status) {
    case "ACTIVE":
      return "Đang hoạt động";
    case "PENDING":
      return "Chờ duyệt";
    case "SUSPENDED":
      return "Tạm dừng";
    case "DELETED":
      return "Đã xóa";
  }
}

export default function ShopDetailPage({ shopId }: ShopDetailPageProps) {
  const [shop, setShop] = useState<AdminShopDetail | null>(null);
  const [auditLogs, setAuditLogs] = useState<AdminShopAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [auditLoading, setAuditLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadShop = useCallback(async () => {
    try {
      const data = await adminGetShopById(shopId);
      setError(null);
      setShop(data);
    } catch (cause) {
      setShop(null);
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể tải gian hàng.",
      );
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    // Load server data; state updates happen after the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadShop();
  }, [loadShop]);

  const loadAuditLogs = async () => {
    setAuditLoading(true);
    setAuditError(null);
    try {
      setAuditLogs(await adminGetShopAuditLogs(shopId));
    } catch (cause) {
      setAuditError(
        cause instanceof Error
          ? cause.message
          : "Không thể tải lịch sử.",
      );
    } finally {
      setAuditLoading(false);
    }
  };

  const handleStatusAction = async () => {
    if (!shop) return;
    const action = shop.status === "PENDING"
      ? "Duyệt"
      : shop.status === "ACTIVE"
        ? "Tạm dừng"
        : "Khôi phục";
    if (!window.confirm(`${action} gian hàng "${shop.name}"?`)) return;

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      let updated: AdminShop;
      if (shop.status === "PENDING") {
        updated = await adminApproveShop(shop.id);
      } else if (shop.status === "ACTIVE") {
        updated = await adminSuspendShop(shop.id);
      } else {
        updated = await adminRestoreShop(shop.id);
      }
      setShop((current) => current ? { ...current, ...updated } : current);
      setNotice("Đã cập nhật trạng thái.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể cập nhật gian hàng.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="admin-data-page">
      <Link href="/admin/shops">Quay lại gian hàng</Link>
      <header className="admin-page-header">
        <div>
          <h1>{shop?.name || "Chi tiết gian hàng"}</h1>
        </div>
        {shop && (
          <button
            className="admin-button secondary"
            disabled={saving}
            onClick={() => void handleStatusAction()}
            type="button"
          >
            {saving ? "Đang lưu..." : shop.status === "PENDING"
              ? "Duyệt gian hàng"
              : shop.status === "ACTIVE"
                ? "Tạm dừng gian hàng"
                : "Khôi phục gian hàng"}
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
            Thử lại
          </button>
        </div>
      )}
      {notice && <p className="admin-success-panel" role="status">{notice}</p>}
      {loading ? (
        <p aria-live="polite">Đang tải...</p>
      ) : shop ? (
        <>
          <section aria-label="Thông tin gian hàng" className="admin-data-card">
            <dl className="admin-detail-grid">
              <div><dt>Mã gian hàng</dt><dd>{shop.id}</dd></div>
              <div><dt>Tên gian hàng</dt><dd>{shop.name}</dd></div>
              <div><dt>Slug</dt><dd>{shop.slug || "—"}</dd></div>
              <div><dt>Email</dt><dd>{shop.email || "—"}</dd></div>
              <div><dt>Số điện thoại</dt><dd>{shop.phoneNumber || "—"}</dd></div>
              <div><dt>Chủ sở hữu</dt><dd>{shop.userId}</dd></div>
              <div><dt>Trạng thái</dt><dd>{getStatusLabel(shop.status)}</dd></div>
              <div><dt>Ngày tạo</dt><dd>{formatDate(shop.createdAt)}</dd></div>
              <div><dt>Mô tả</dt><dd>{shop.description || "—"}</dd></div>
              <div><dt>Logo</dt><dd>{shop.logoUrl || "—"}</dd></div>
              <div><dt>Ảnh bìa</dt><dd>{shop.bannerUrl || "—"}</dd></div>
            </dl>
          </section>

          <section aria-label="Lịch sử kiểm duyệt" className="admin-data-card">
            <div className="admin-section-heading">
              <h2>Lịch sử kiểm duyệt</h2>
              <button
                className="admin-button secondary"
                disabled={auditLoading}
                onClick={() => void loadAuditLogs()}
                type="button"
              >
                {auditLoading ? "Đang tải..." : "Tải lịch sử"}
              </button>
            </div>
            {auditError && <p role="alert">{auditError}</p>}
            {auditLogs.length === 0 && !auditLoading ? (
              <p>Chưa có lịch sử kiểm duyệt.</p>
            ) : (
              <ul className="admin-detail-list">
                {auditLogs.map((entry) => (
                  <li key={entry.id}>
                    <strong>{entry.action}</strong>
                    <span>{entry.reason || "Không có ghi chú"}</span>
                    <span>
                      {entry.oldStatus || "—"} → {entry.newStatus || "—"}
                    </span>
                    <span>{formatDate(entry.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </main>
  );
}
