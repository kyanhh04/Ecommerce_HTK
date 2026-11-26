"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  adminApproveShop,
  adminBanUser,
  adminGetShops,
  adminGetUsers,
  adminRestoreShop,
  adminSuspendShop,
  adminUnbanUser,
} from "@/features/admin/admin-api";
import type {
  AdminShop,
  AdminUser,
  PaginationMeta,
  ShopStatus,
} from "@/features/admin/types";

type Tab = "USERS" | "SHOPS";
type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE" | "BANNED" | ShopStatus;

const EMPTY_META: PaginationMeta = {
  page: 1,
  limit: 20,
  total: 0,
  totalPages: 1,
};

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Không có dữ liệu"
    : date.toLocaleDateString("vi-VN");
}

function getUserStatus(status: AdminUser["status"]) {
  if (status === "BANNED") return "Đã khóa";
  if (status === "INACTIVE") return "Không hoạt động";
  return "Đang hoạt động";
}

function getShopStatus(status: ShopStatus) {
  switch (status) {
    case "PENDING":
      return "Chờ duyệt";
    case "ACTIVE":
      return "Đang hoạt động";
    case "SUSPENDED":
      return "Tạm dừng";
    case "DELETED":
      return "Đã xóa";
  }
}

export default function AdminUsersPage() {
  const [tab, setTab] = useState<Tab>("USERS");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [shops, setShops] = useState<AdminShop[]>([]);
  const [meta, setMeta] = useState(EMPTY_META);
  const [search, setSearch] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadPage = useCallback(async () => {
    try {
      if (tab === "USERS") {
        const response = await adminGetUsers({
          page: meta.page,
          limit: meta.limit,
          search: search || undefined,
          status:
            status === "ACTIVE" || status === "INACTIVE" || status === "BANNED"
              ? status
              : undefined,
        });
        setError(null);
        setUsers(response.items);
        setShops([]);
        setMeta(response.meta);
      } else {
        const response = await adminGetShops({
          page: meta.page,
          limit: meta.limit,
          search: search || undefined,
          status:
            status === "PENDING" ||
            status === "ACTIVE" ||
            status === "SUSPENDED" ||
            status === "DELETED"
              ? status
              : undefined,
        });
        setError(null);
        setShops(response.items);
        setUsers([]);
        setMeta(response.meta);
      }
    } catch (cause) {
      setUsers([]);
      setShops([]);
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể tải dữ liệu.",
      );
    } finally {
      setLoading(false);
    }
  }, [meta.limit, meta.page, search, status, tab]);

  useEffect(() => {
    // Load server data; state updates happen after the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadPage();
  }, [loadPage]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMeta((current) => ({ ...current, page: 1 }));
    setSearch(searchDraft.trim());
  };

  const changeTab = (nextTab: Tab) => {
    setTab(nextTab);
    setStatus("ALL");
    setSearch("");
    setSearchDraft("");
    setMeta(EMPTY_META);
  };

  const handleUserStatus = async (user: AdminUser) => {
    if (user.role === "ADMIN") return;
    const shouldUnban = user.status === "BANNED";
    if (!window.confirm(`${shouldUnban ? "Mở khóa" : "Khóa"} ${user.email}?`)) {
      return;
    }
    setSavingId(user.id);
    setError(null);
    setNotice(null);
    try {
      if (shouldUnban) {
        await adminUnbanUser(user.id);
      } else {
        await adminBanUser(user.id, { reason: "Thao tác từ trang quản trị" });
      }
      setNotice("Đã cập nhật tài khoản.");
      await loadPage();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể cập nhật tài khoản.",
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleShopStatus = async (shop: AdminShop) => {
    const action =
      shop.status === "PENDING"
        ? "Duyệt"
        : shop.status === "ACTIVE"
          ? "Tạm dừng"
          : "Khôi phục";
    if (!window.confirm(`${action} gian hàng "${shop.name}"?`)) return;
    setSavingId(shop.id);
    setError(null);
    setNotice(null);
    try {
      if (shop.status === "PENDING") {
        await adminApproveShop(shop.id);
      } else if (shop.status === "ACTIVE") {
        await adminSuspendShop(shop.id);
      } else {
        await adminRestoreShop(shop.id);
      }
      setNotice("Đã cập nhật gian hàng.");
      await loadPage();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể cập nhật gian hàng.",
      );
    } finally {
      setSavingId(null);
    }
  };

  const statuses =
    tab === "USERS"
      ? [
          ["ALL", "Tất cả trạng thái"],
          ["ACTIVE", "Đang hoạt động"],
          ["INACTIVE", "Không hoạt động"],
          ["BANNED", "Đã khóa"],
        ]
      : [
          ["ALL", "Tất cả trạng thái"],
          ["PENDING", "Chờ duyệt"],
          ["ACTIVE", "Đang hoạt động"],
          ["SUSPENDED", "Tạm dừng"],
          ["DELETED", "Đã xóa"],
        ];

  return (
    <main className="admin-data-page">
      <header className="admin-page-header">
        <div>
          <h1>Người dùng và gian hàng</h1>
        </div>
      </header>

      {error && <p className="admin-error-panel" role="alert">{error}</p>}
      {notice && <p className="admin-success-panel" role="status">{notice}</p>}

      <nav aria-label="Loại dữ liệu" className="admin-data-tabs">
        <button
          aria-pressed={tab === "USERS"}
          onClick={() => changeTab("USERS")}
          type="button"
        >
          Người dùng
        </button>
        <button
          aria-pressed={tab === "SHOPS"}
          onClick={() => changeTab("SHOPS")}
          type="button"
        >
          Gian hàng
        </button>
      </nav>

      <section className="admin-data-card">
        <form className="admin-data-toolbar" onSubmit={handleSearch}>
          <label>
            <span>{tab === "USERS" ? "Tìm người dùng" : "Tìm gian hàng"}</span>
            <input
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder="Nhập từ khóa"
              value={searchDraft}
            />
          </label>
          <button className="admin-button primary" type="submit">
            Tìm kiếm
          </button>
          <label>
            <span>Trạng thái</span>
            <select
              onChange={(event) => {
                setMeta((current) => ({ ...current, page: 1 }));
                setStatus(event.target.value as StatusFilter);
              }}
              value={status}
            >
              {statuses.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
        </form>

        <div className="admin-table-scroll">
          <table className="admin-data-table">
            {tab === "USERS" ? (
              <>
                <thead>
                  <tr>
                    <th scope="col">Người dùng</th>
                    <th scope="col">Liên hệ</th>
                    <th scope="col">Vai trò</th>
                    <th scope="col">Ngày tạo</th>
                    <th scope="col">Trạng thái</th>
                    <th scope="col">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={6}>Đang tải...</td></tr>
                  ) : users.length === 0 ? (
                    <tr><td colSpan={6}>Không có người dùng phù hợp.</td></tr>
                  ) : (
                    users.map((user) => (
                      <tr key={user.id}>
                        <td>
                          <strong>{user.fullName || user.email}</strong>
                          <small>{user.id}</small>
                        </td>
                        <td>
                          <span>{user.email}</span>
                          <small>{user.phoneNumber || "—"}</small>
                        </td>
                        <td>{user.role}</td>
                        <td>{formatDate(user.createdAt)}</td>
                        <td>{getUserStatus(user.status)}</td>
                        <td>
                          <div className="admin-row-actions">
                            <Link href={`/admin/users/${encodeURIComponent(user.id)}`}>
                              Chi tiết
                            </Link>
                            {user.role !== "ADMIN" && (
                              <button
                                disabled={savingId === user.id}
                                onClick={() => void handleUserStatus(user)}
                                type="button"
                              >
                                {user.status === "BANNED" ? "Mở khóa" : "Khóa"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </>
            ) : (
              <>
                <thead>
                  <tr>
                    <th scope="col">Gian hàng</th>
                    <th scope="col">Liên hệ</th>
                    <th scope="col">Chủ sở hữu</th>
                    <th scope="col">Ngày tạo</th>
                    <th scope="col">Trạng thái</th>
                    <th scope="col">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={6}>Đang tải...</td></tr>
                  ) : shops.length === 0 ? (
                    <tr><td colSpan={6}>Không có gian hàng phù hợp.</td></tr>
                  ) : (
                    shops.map((shop) => (
                      <tr key={shop.id}>
                        <td>
                          <strong>{shop.name}</strong>
                          <small>{shop.id}</small>
                        </td>
                        <td>
                          <span>{shop.email}</span>
                          <small>{shop.phoneNumber || "—"}</small>
                        </td>
                        <td><code>{shop.userId}</code></td>
                        <td>{formatDate(shop.createdAt)}</td>
                        <td>{getShopStatus(shop.status)}</td>
                        <td>
                          <div className="admin-row-actions">
                            <Link href={`/admin/shops/${encodeURIComponent(shop.id)}`}>
                              Chi tiết
                            </Link>
                            <button
                              disabled={savingId === shop.id}
                              onClick={() => void handleShopStatus(shop)}
                              type="button"
                            >
                              {shop.status === "PENDING"
                                ? "Duyệt"
                                : shop.status === "ACTIVE"
                                  ? "Tạm dừng"
                                  : "Khôi phục"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </>
            )}
          </table>
        </div>

        <footer className="admin-pagination">
          <span>
            {meta.total === 0
              ? "0 kết quả"
              : `${(meta.page - 1) * meta.limit + 1}–${Math.min(meta.page * meta.limit, meta.total)} / ${meta.total}`}
          </span>
          <div>
            <button
              disabled={loading || meta.page <= 1}
              onClick={() => setMeta((current) => ({ ...current, page: current.page - 1 }))}
              type="button"
            >
              Trang trước
            </button>
            <button
              disabled={loading || meta.page >= meta.totalPages}
              onClick={() => setMeta((current) => ({ ...current, page: current.page + 1 }))}
              type="button"
            >
              Trang sau
            </button>
          </div>
        </footer>
      </section>
    </main>
  );
}
