"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { adminGetShops, adminGetUsers } from "@/features/admin/admin-api";

interface AdminOverview {
  users: number;
  bannedUsers: number;
  shops: number;
  pendingShops: number;
}

export default function AdminDashboardPage() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const [users, bannedUsers, shops, pendingShops] = await Promise.all([
        adminGetUsers({ page: 1, limit: 1 }),
        adminGetUsers({ page: 1, limit: 1, status: "BANNED" }),
        adminGetShops({ page: 1, limit: 1 }),
        adminGetShops({ page: 1, limit: 1, status: "PENDING" }),
      ]);
      setError(null);
      setOverview({
        users: users.meta.total,
        bannedUsers: bannedUsers.meta.total,
        shops: shops.meta.total,
        pendingShops: pendingShops.meta.total,
      });
    } catch (cause) {
      setOverview(null);
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể tải dữ liệu quản trị.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Load server data; state updates happen after the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadOverview();
  }, [loadOverview]);

  const cards = [
    { label: "Người dùng", value: overview?.users },
    { label: "Tài khoản bị khóa", value: overview?.bannedUsers },
    { label: "Gian hàng", value: overview?.shops },
    { label: "Gian hàng chờ duyệt", value: overview?.pendingShops },
  ];

  return (
    <main className="admin-dashboard-page">
      <header className="admin-page-header">
        <div>
          <h1>Tổng quan quản trị</h1>
        </div>
        <button
          className="admin-button secondary"
          disabled={loading}
          onClick={() => void loadOverview()}
          type="button"
        >
          Làm mới
        </button>
      </header>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
          <button
            className="admin-button secondary"
            onClick={() => void loadOverview()}
            type="button"
          >
            Thử lại
          </button>
        </div>
      )}

      <section aria-label="Số liệu hiện có" className="admin-dashboard-stats">
        {cards.map((card) => (
          <article className="admin-dashboard-stat" key={card.label}>
            <h2>{card.label}</h2>
            <p aria-live="polite">
              {loading ? "Đang tải..." : (card.value ?? "—")}
            </p>
          </article>
        ))}
      </section>

      <section className="admin-dashboard-links" aria-label="Quản lý">
        <h2>Quản lý</h2>
        <Link href="/admin/users">Người dùng</Link>
        <Link href="/admin/shops">Gian hàng</Link>
        <Link href="/admin/categories">Danh mục</Link>
        <Link href="/admin/banners">Banner</Link>
        <Link href="/admin/theme">Giao diện</Link>
        <Link href="/admin/i18n">Thông điệp</Link>
      </section>
    </main>
  );
}
