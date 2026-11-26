"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  adminBanUser,
  adminGetUserById,
  adminUnbanUser,
} from "@/features/admin/admin-api";
import type { AdminUserDetail } from "@/features/admin/types";

interface UserDetailPageProps {
  userId: string;
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Không có dữ liệu"
    : date.toLocaleString("vi-VN");
}

export default function UserDetailPage({ userId }: UserDetailPageProps) {
  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadUser = useCallback(async () => {
    try {
      const data = await adminGetUserById(userId);
      setError(null);
      setUser(data);
    } catch (cause) {
      setUser(null);
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể tải người dùng.",
      );
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    // Load server data; state updates happen after the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadUser();
  }, [loadUser]);

  const handleStatusChange = async () => {
    if (!user || user.role === "ADMIN") return;
    const isBanned = user.status === "BANNED";
    if (!window.confirm(`${isBanned ? "Mở khóa" : "Khóa"} ${user.email}?`)) {
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (isBanned) {
        await adminUnbanUser(user.id);
      } else {
        await adminBanUser(user.id, {
          reason: "Thao tác từ trang chi tiết quản trị.",
        });
      }
      setNotice("Đã cập nhật trạng thái.");
      await loadUser();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể cập nhật trạng thái người dùng.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="admin-data-page">
      <Link href="/admin/users">Quay lại người dùng</Link>
      <header className="admin-page-header">
        <div>
          <h1>{user?.fullName || user?.email || "Chi tiết người dùng"}</h1>
        </div>
        {user && user.role !== "ADMIN" && (
          <button
            className="admin-button secondary"
            disabled={saving}
            onClick={() => void handleStatusChange()}
            type="button"
          >
            {saving ? "Đang lưu..." : user.status === "BANNED" ? "Mở khóa" : "Khóa tài khoản"}
          </button>
        )}
      </header>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
          <button
            className="admin-button secondary"
            onClick={() => void loadUser()}
            type="button"
          >
            Thử lại
          </button>
        </div>
      )}
      {notice && <p className="admin-success-panel" role="status">{notice}</p>}
      {loading ? (
        <p aria-live="polite">Đang tải...</p>
      ) : user ? (
        <>
          <section aria-label="Thông tin tài khoản" className="admin-data-card">
            <dl className="admin-detail-grid">
              <div><dt>Mã người dùng</dt><dd>{user.id}</dd></div>
              <div><dt>Email</dt><dd>{user.email}</dd></div>
              <div><dt>Họ tên</dt><dd>{user.fullName || "—"}</dd></div>
              <div><dt>Số điện thoại</dt><dd>{user.phoneNumber || "—"}</dd></div>
              <div><dt>Vai trò</dt><dd>{user.role}</dd></div>
              <div><dt>Trạng thái</dt><dd>{user.status}</dd></div>
              <div><dt>Email xác thực</dt><dd>{user.isEmailVerified ? "Đã xác thực" : "Chưa xác thực"}</dd></div>
              <div><dt>Ngày tạo</dt><dd>{formatDate(user.createdAt)}</dd></div>
            </dl>
          </section>

          <section aria-label="Địa chỉ" className="admin-data-card">
            <h2>Địa chỉ ({user.addresses.length})</h2>
            {user.addresses.length === 0 ? (
              <p>Chưa có địa chỉ.</p>
            ) : (
              <ul className="admin-detail-list">
                {user.addresses.map((address) => (
                  <li key={address.id}>
                    <strong>{address.recipientName}</strong>
                    <span>{address.phoneNumber}</span>
                    <span>
                      {[address.street, address.ward, address.district, address.city]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                    {address.isDefault && <span>Địa chỉ mặc định</span>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Đăng nhập liên kết" className="admin-data-card">
            <h2>Tài khoản đăng nhập liên kết ({user.oauthAccounts.length})</h2>
            {user.oauthAccounts.length === 0 ? (
              <p>Chưa có tài khoản đăng nhập liên kết.</p>
            ) : (
              <ul className="admin-detail-list">
                {user.oauthAccounts.map((account) => (
                  <li key={`${account.provider}-${account.createdAt}`}>
                    <strong>{account.provider}</strong>
                    <span>{account.providerEmail || "Không có email nhà cung cấp"}</span>
                    <span>{formatDate(account.createdAt)}</span>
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
