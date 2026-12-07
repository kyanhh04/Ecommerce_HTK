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
import type { Role } from "@/features/user/types";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

type Tab = "USERS" | "SHOPS";
type RoleFilter = "ALL" | Role;
type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE" | "BANNED" | ShopStatus;
type SortOrder = "desc" | "asc";

interface UserSummaryStats {
  total: number;
  buyers: number;
  sellers: number;
  admins: number;
  banned: number;
}

interface ShopSummaryStats {
  total: number;
  active: number;
  pending: number;
  suspended: number;
}

const EMPTY_META: PaginationMeta = {
  page: 1,
  limit: 20,
  total: 0,
  totalPages: 1,
};

function formatDate(value: string | null | undefined, locale: "vi" | "en") {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(locale === "en" ? "en-US" : "vi-VN");
}

function formatDateTime(
  value: string | null | undefined,
  locale: "vi" | "en",
  tx: (vi: string, en: string) => string,
) {
  if (!value) return tx("Chưa ghi nhận", "Never");
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? tx("Chưa ghi nhận", "Never")
    : date.toLocaleString(locale === "en" ? "en-US" : "vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function getRoleLabel(role: Role, tx: (vi: string, en: string) => string): string {
  switch (role) {
    case "ADMIN":
      return tx("Quản trị viên", "Admin");
    case "SELLER":
      return tx("Người bán", "Seller");
    default:
      return tx("Người mua", "Buyer");
  }
}

function getUserStatus(
  status: AdminUser["status"],
  tx: (vi: string, en: string) => string,
) {
  switch (status) {
    case "ACTIVE":
      return { label: tx("Đang hoạt động", "Active"), tone: "active" };
    case "INACTIVE":
      return { label: tx("Chưa kích hoạt", "Inactive"), tone: "neutral" };
    case "BANNED":
      return { label: tx("Đã khóa", "Banned"), tone: "danger" };
  }
}

function getShopStatus(
  status: ShopStatus,
  tx: (vi: string, en: string) => string,
) {
  switch (status) {
    case "ACTIVE":
      return { label: tx("Đang hoạt động", "Active"), tone: "active" };
    case "PENDING":
      return { label: tx("Chờ duyệt", "Pending"), tone: "warn" };
    case "SUSPENDED":
      return { label: tx("Tạm dừng", "Suspended"), tone: "danger" };
    case "DELETED":
      return { label: tx("Đã xóa", "Deleted"), tone: "neutral" };
    default:
      return { label: String(status), tone: "neutral" };
  }
}

function getInitials(user: AdminUser): string {
  const source = (user.fullName || user.email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

export default function AdminUsersPage() {
  const { locale, tx } = useI18n();
  const [tab, setTab] = useState<Tab>("USERS");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [shops, setShops] = useState<AdminShop[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>(EMPTY_META);
  const [userStats, setUserStats] = useState<UserSummaryStats | null>(null);
  const [shopStats, setShopStats] = useState<ShopSummaryStats | null>(null);

  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Ban modal state
  const [banTarget, setBanTarget] = useState<AdminUser | null>(null);
  const [banReason, setBanReason] = useState("");

  const loadSummaryStats = useCallback(async () => {
    try {
      const [
        allUsers,
        buyers,
        sellers,
        admins,
        banned,
        allShops,
        activeShops,
        pendingShops,
        suspendedShops,
      ] = await Promise.all([
        adminGetUsers({ page: 1, limit: 1 }),
        adminGetUsers({ page: 1, limit: 1, role: "BUYER" }),
        adminGetUsers({ page: 1, limit: 1, role: "SELLER" }),
        adminGetUsers({ page: 1, limit: 1, role: "ADMIN" }),
        adminGetUsers({ page: 1, limit: 1, status: "BANNED" }),
        adminGetShops({ page: 1, limit: 1 }),
        adminGetShops({ page: 1, limit: 1, status: "ACTIVE" }),
        adminGetShops({ page: 1, limit: 1, status: "PENDING" }),
        adminGetShops({ page: 1, limit: 1, status: "SUSPENDED" }),
      ]);
      setUserStats({
        total: allUsers.meta.total,
        buyers: buyers.meta.total,
        sellers: sellers.meta.total,
        admins: admins.meta.total,
        banned: banned.meta.total,
      });
      setShopStats({
        total: allShops.meta.total,
        active: activeShops.meta.total,
        pending: pendingShops.meta.total,
        suspended: suspendedShops.meta.total,
      });
    } catch {
      // Summary stats are supplementary; table load surfaces main errors
    }
  }, []);

  const loadPage = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === "USERS") {
        const response = await adminGetUsers({
          page: meta.page,
          limit: meta.limit,
          search: search || undefined,
          role: roleFilter === "ALL" ? undefined : roleFilter,
          status:
            status === "ALL"
              ? undefined
              : (status as AdminUser["status"]),
          sortOrder,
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
          status: status === "ALL" ? undefined : (status as ShopStatus),
          sortOrder,
        });
        setError(null);
        setShops(response.items);
        setUsers([]);
        setMeta(response.meta);
      }
    } catch (cause) {
      setUsers([]);
      setShops([]);
      const msg =
        cause instanceof Error
          ? cause.message
          : tx("Không thể tải dữ liệu.", "Unable to load data.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [meta.limit, meta.page, roleFilter, search, sortOrder, status, tab, tx]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void loadPage();
      }
    });
    return () => {
      active = false;
    };
  }, [loadPage]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void loadSummaryStats();
      }
    });
    return () => {
      active = false;
    };
  }, [loadSummaryStats]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMeta((current) => ({ ...current, page: 1 }));
    setSearch(searchDraft.trim());
  };

  const resetFilters = () => {
    setSearchDraft("");
    setSearch("");
    setRoleFilter("ALL");
    setStatus("ALL");
    setSortOrder("desc");
    setMeta(EMPTY_META);
  };

  const changeTab = (nextTab: Tab) => {
    setTab(nextTab);
    setRoleFilter("ALL");
    setStatus("ALL");
    setSearch("");
    setSearchDraft("");
    setSortOrder("desc");
    setMeta(EMPTY_META);
  };

  const handleOpenBanOrUnban = async (user: AdminUser) => {
    if (user.role === "ADMIN") return;
    if (user.status === "BANNED") {
      if (
        !window.confirm(
          tx(
            `Mở khóa tài khoản ${user.email}?`,
            `Unban account ${user.email}?`,
          ),
        )
      )
        return;
      setSavingId(user.id);
      try {
        await adminUnbanUser(user.id);
        toast.success(
          tx(
            `Đã mở khóa tài khoản ${user.email}.`,
            `Unbanned account ${user.email}.`,
          ),
        );
        await Promise.all([loadPage(), loadSummaryStats()]);
      } catch (cause) {
        toast.error(
          cause instanceof Error
            ? cause.message
            : tx("Không thể mở khóa tài khoản.", "Unable to unban account."),
        );
      } finally {
        setSavingId(null);
      }
      return;
    }

    setBanTarget(user);
    setBanReason("");
  };

  const handleConfirmBan = async (event: FormEvent) => {
    event.preventDefault();
    if (!banTarget) return;
    setSavingId(banTarget.id);
    try {
      await adminBanUser(banTarget.id, {
        reason:
          banReason.trim() ||
          tx("Vi phạm chính sách sàn", "Platform policy violation"),
      });
      toast.success(
        tx(
          `Đã khóa tài khoản ${banTarget.email} và thu hồi mọi phiên đăng nhập.`,
          `Banned account ${banTarget.email} and revoked all active sessions.`,
        ),
      );
      setBanTarget(null);
      setBanReason("");
      await Promise.all([loadPage(), loadSummaryStats()]);
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : tx("Không thể khóa tài khoản.", "Unable to ban account."),
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleShopStatus = async (shop: AdminShop) => {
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
    if (
      !window.confirm(
        tx(
          `${actionVi} gian hàng "${shop.name}"?`,
          `${actionEn} shop "${shop.name}"?`,
        ),
      )
    )
      return;
    setSavingId(shop.id);
    try {
      if (shop.status === "PENDING") {
        await adminApproveShop(shop.id);
      } else if (shop.status === "ACTIVE") {
        await adminSuspendShop(shop.id);
      } else {
        await adminRestoreShop(shop.id);
      }
      toast.success(
        tx(
          `Đã ${actionVi.toLowerCase()} gian hàng "${shop.name}".`,
          `Updated shop "${shop.name}" (${actionEn.toLowerCase()}).`,
        ),
      );
      await Promise.all([loadPage(), loadSummaryStats()]);
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : tx("Không thể cập nhật gian hàng.", "Unable to update shop."),
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleExportUsersCsv = async () => {
    setExporting(true);
    try {
      const allRows: AdminUser[] = [];
      let page = 1;
      let totalPages = 1;
      do {
        const res = await adminGetUsers({
          page,
          limit: 100,
          search: search || undefined,
          role: roleFilter === "ALL" ? undefined : roleFilter,
          status:
            status === "ALL"
              ? undefined
              : (status as AdminUser["status"]),
          sortOrder,
        });
        allRows.push(...res.items);
        totalPages = Math.max(1, res.meta.totalPages);
        page += 1;
      } while (page <= totalPages && page <= 10);

      const csv = [
        [
          tx("Mã người dùng", "User ID"),
          tx("Họ tên", "Full Name"),
          "Email",
          tx("Số điện thoại", "Phone"),
          tx("Vai trò", "Role"),
          tx("Trạng thái", "Status"),
          tx("Xác thực email", "Email Verified"),
          tx("Đăng nhập gần nhất", "Last Login"),
          tx("Ngày tạo", "Created At"),
        ],
        ...allRows.map((u) => [
          u.id,
          u.fullName ?? "",
          u.email,
          u.phoneNumber ?? "",
          getRoleLabel(u.role, tx),
          getUserStatus(u.status, tx).label,
          u.isEmailVerified
            ? tx("Đã xác thực", "Verified")
            : tx("Chưa xác thực", "Unverified"),
          formatDateTime(u.lastLoginAt, locale, tx),
          formatDate(u.createdAt, locale),
        ]),
      ]
        .map((row) => row.map(csvCell).join(","))
        .join("\r\n");

      const url = URL.createObjectURL(
        new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = locale === "en" ? "users.csv" : "nguoi-dung.csv";
      link.click();
      URL.revokeObjectURL(url);
      toast.success(
        tx(
          `Đã xuất ${allRows.length} người dùng ra file CSV.`,
          `Exported ${allRows.length} users to CSV.`,
        ),
      );
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : tx("Xuất CSV thất bại.", "CSV export failed."),
      );
    } finally {
      setExporting(false);
    }
  };

  const statuses =
    tab === "USERS"
      ? [
          ["ALL", tx("Tất cả trạng thái", "All statuses")],
          ["ACTIVE", tx("Đang hoạt động", "Active")],
          ["INACTIVE", tx("Chưa kích hoạt", "Inactive")],
          ["BANNED", tx("Đã khóa", "Banned")],
        ]
      : [
          ["ALL", tx("Tất cả trạng thái", "All statuses")],
          ["PENDING", tx("Chờ duyệt", "Pending")],
          ["ACTIVE", tx("Đang hoạt động", "Active")],
          ["SUSPENDED", tx("Tạm dừng", "Suspended")],
          ["DELETED", tx("Đã xóa", "Deleted")],
        ];

  const hasActiveFilter =
    Boolean(search) || roleFilter !== "ALL" || status !== "ALL" || sortOrder !== "desc";

  return (
    <main className="admin-data-page">
      <header className="admin-page-header">
        <div>
          <h1>{tx("Người dùng và gian hàng", "Users & Shops")}</h1>
          <p className="admin-dashboard-updated">
            {tx(
              "Quản lý tài khoản, vai trò, xác thực, trạng thái hoạt động và kiểm duyệt gian hàng.",
              "Manage accounts, roles, verification status, activity, and shop moderation.",
            )}
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            className="admin-button secondary"
            disabled={loading}
            onClick={() => void Promise.all([loadPage(), loadSummaryStats()])}
            type="button"
          >
            {tx("Làm mới", "Refresh")}
          </button>
          {tab === "USERS" && (
            <button
              className="admin-button secondary"
              disabled={exporting || loading}
              onClick={() => void handleExportUsersCsv()}
              type="button"
            >
              {exporting
                ? tx("Đang xuất...", "Exporting...")
                : tx("Xuất CSV", "Export CSV")}
            </button>
          )}
        </div>
      </header>

      {error && <p className="admin-error-panel" role="alert">{error}</p>}

      <nav aria-label={tx("Loại dữ liệu", "Data type")} className="admin-data-tabs">
        <button
          aria-pressed={tab === "USERS"}
          onClick={() => changeTab("USERS")}
          type="button"
        >
          {tx("Người dùng", "Users")} {userStats ? `(${userStats.total})` : ""}
        </button>
        <button
          aria-pressed={tab === "SHOPS"}
          onClick={() => changeTab("SHOPS")}
          type="button"
        >
          {tx("Gian hàng", "Shops")} {shopStats ? `(${shopStats.total})` : ""}
        </button>
      </nav>

      {tab === "USERS" && userStats && (
        <section
          aria-label={tx("Thống kê người dùng", "User statistics")}
          className="admin-users-summary-grid"
        >
          <button
            className={`admin-users-summary-card ${roleFilter === "ALL" && status === "ALL" ? "is-selected" : ""}`}
            onClick={() => {
              setRoleFilter("ALL");
              setStatus("ALL");
              setMeta((c) => ({ ...c, page: 1 }));
            }}
            type="button"
          >
            <span>{tx("Tổng người dùng", "Total Users")}</span>
            <strong>{userStats.total}</strong>
          </button>
          <button
            className={`admin-users-summary-card ${roleFilter === "BUYER" ? "is-selected" : ""}`}
            onClick={() => {
              setRoleFilter("BUYER");
              setStatus("ALL");
              setMeta((c) => ({ ...c, page: 1 }));
            }}
            type="button"
          >
            <span>{tx("Người mua (BUYER)", "Buyers (BUYER)")}</span>
            <strong>{userStats.buyers}</strong>
          </button>
          <button
            className={`admin-users-summary-card ${roleFilter === "SELLER" ? "is-selected" : ""}`}
            onClick={() => {
              setRoleFilter("SELLER");
              setStatus("ALL");
              setMeta((c) => ({ ...c, page: 1 }));
            }}
            type="button"
          >
            <span>{tx("Người bán (SELLER)", "Sellers (SELLER)")}</span>
            <strong>{userStats.sellers}</strong>
          </button>
          <button
            className={`admin-users-summary-card ${roleFilter === "ADMIN" ? "is-selected" : ""}`}
            onClick={() => {
              setRoleFilter("ADMIN");
              setStatus("ALL");
              setMeta((c) => ({ ...c, page: 1 }));
            }}
            type="button"
          >
            <span>{tx("Quản trị viên (ADMIN)", "Admins (ADMIN)")}</span>
            <strong>{userStats.admins}</strong>
          </button>
          <button
            className={`admin-users-summary-card ${status === "BANNED" ? "is-selected" : ""} ${userStats.banned > 0 ? "is-danger" : ""}`}
            onClick={() => {
              setRoleFilter("ALL");
              setStatus("BANNED");
              setMeta((c) => ({ ...c, page: 1 }));
            }}
            type="button"
          >
            <span>{tx("Tài khoản bị khóa", "Banned Accounts")}</span>
            <strong>{userStats.banned}</strong>
          </button>
        </section>
      )}

      {tab === "SHOPS" && shopStats && (
        <section
          aria-label={tx("Thống kê gian hàng", "Shop statistics")}
          className="admin-users-summary-grid is-four"
        >
          <button
            className={`admin-users-summary-card ${status === "ALL" ? "is-selected" : ""}`}
            onClick={() => {
              setStatus("ALL");
              setMeta((c) => ({ ...c, page: 1 }));
            }}
            type="button"
          >
            <span>{tx("Tổng gian hàng", "Total Shops")}</span>
            <strong>{shopStats.total}</strong>
          </button>
          <button
            className={`admin-users-summary-card ${status === "ACTIVE" ? "is-selected" : ""}`}
            onClick={() => {
              setStatus("ACTIVE");
              setMeta((c) => ({ ...c, page: 1 }));
            }}
            type="button"
          >
            <span>{tx("Đang hoạt động", "Active")}</span>
            <strong>{shopStats.active}</strong>
          </button>
          <button
            className={`admin-users-summary-card ${status === "PENDING" ? "is-selected" : ""} ${shopStats.pending > 0 ? "is-warn" : ""}`}
            onClick={() => {
              setStatus("PENDING");
              setMeta((c) => ({ ...c, page: 1 }));
            }}
            type="button"
          >
            <span>{tx("Chờ duyệt", "Pending Approval")}</span>
            <strong>{shopStats.pending}</strong>
          </button>
          <button
            className={`admin-users-summary-card ${status === "SUSPENDED" ? "is-selected" : ""} ${shopStats.suspended > 0 ? "is-danger" : ""}`}
            onClick={() => {
              setStatus("SUSPENDED");
              setMeta((c) => ({ ...c, page: 1 }));
            }}
            type="button"
          >
            <span>{tx("Đang tạm dừng", "Suspended")}</span>
            <strong>{shopStats.suspended}</strong>
          </button>
        </section>
      )}

      <section className="admin-data-card">
        <form className="admin-data-toolbar" onSubmit={handleSearch}>
          <label style={{ flex: "1 1 220px" }}>
            <span>
              {tab === "USERS"
                ? tx("Tìm theo tên, email hoặc số điện thoại", "Search by name, email or phone")
                : tx("Tìm gian hàng", "Search shops")}
            </span>
            <input
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder={
                tab === "USERS"
                  ? tx("Ví dụ: nguyenvana@gmail.com, 0912...", "e.g. name@domain.com, 0912...")
                  : tx("Nhập tên, slug, email...", "Enter name, slug, email...")
              }
              value={searchDraft}
            />
          </label>

          {tab === "USERS" && (
            <label>
              <span>{tx("Vai trò", "Role")}</span>
              <select
                onChange={(event) => {
                  setMeta((current) => ({ ...current, page: 1 }));
                  setRoleFilter(event.target.value as RoleFilter);
                }}
                value={roleFilter}
              >
                <option value="ALL">{tx("Tất cả vai trò", "All roles")}</option>
                <option value="BUYER">{tx("Người mua (BUYER)", "Buyer (BUYER)")}</option>
                <option value="SELLER">{tx("Người bán (SELLER)", "Seller (SELLER)")}</option>
                <option value="ADMIN">{tx("Quản trị viên (ADMIN)", "Admin (ADMIN)")}</option>
              </select>
            </label>
          )}

          <label>
            <span>{tx("Trạng thái", "Status")}</span>
            <select
              onChange={(event) => {
                setMeta((current) => ({ ...current, page: 1 }));
                setStatus(event.target.value as StatusFilter);
              }}
              value={status}
            >
              {statuses.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label>
            <span>{tx("Sắp xếp", "Sort")}</span>
            <select
              onChange={(event) => {
                setMeta((current) => ({ ...current, page: 1 }));
                setSortOrder(event.target.value as SortOrder);
              }}
              value={sortOrder}
            >
              <option value="desc">{tx("Mới nhất trước", "Newest first")}</option>
              <option value="asc">{tx("Cũ nhất trước", "Oldest first")}</option>
            </select>
          </label>

          <button className="admin-button primary" type="submit">
            {tx("Tìm kiếm", "Search")}
          </button>

          {hasActiveFilter && (
            <button
              className="admin-button secondary"
              onClick={resetFilters}
              type="button"
            >
              {tx("Đặt lại", "Reset")}
            </button>
          )}
        </form>

        <div className="admin-table-scroll">
          <table className="admin-data-table">
            {tab === "USERS" ? (
              <>
                <thead>
                  <tr>
                    <th scope="col">{tx("Người dùng", "User")}</th>
                    <th scope="col">{tx("Liên hệ & xác thực", "Contact & Verification")}</th>
                    <th scope="col">{tx("Vai trò", "Role")}</th>
                    <th scope="col">{tx("Đăng nhập gần nhất", "Last Login")}</th>
                    <th scope="col">{tx("Ngày tạo", "Created")}</th>
                    <th scope="col">{tx("Trạng thái", "Status")}</th>
                    <th scope="col">{tx("Thao tác", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={7}>
                        {tx("Đang tải danh sách người dùng...", "Loading users...")}
                      </td>
                    </tr>
                  ) : users.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        {tx("Không có người dùng phù hợp.", "No matching users.")}
                      </td>
                    </tr>
                  ) : (
                    users.map((user) => {
                      const statusMeta = getUserStatus(user.status, tx);
                      return (
                        <tr key={user.id}>
                          <td>
                            <div className="admin-user-cell">
                              <div className="admin-user-cell-avatar">
                                {user.avatarUrl ? (
                                  /* eslint-disable-next-line @next/next/no-img-element */
                                  <img
                                    alt={user.fullName || user.email}
                                    src={user.avatarUrl}
                                  />
                                ) : (
                                  <span>{getInitials(user)}</span>
                                )}
                              </div>
                              <div className="admin-user-cell-info">
                                <strong>
                                  {user.fullName || tx("Chưa cập nhật tên", "Unnamed user")}
                                </strong>
                                <small title={user.id}>
                                  ID: {user.id.slice(0, 8)}...
                                </small>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="admin-contact-cell">
                              <span>{user.email}</span>
                              <div className="admin-inline-tags">
                                <span
                                  className={`admin-mini-badge ${
                                    user.isEmailVerified ? "tone-ok" : "tone-muted"
                                  }`}
                                >
                                  {user.isEmailVerified
                                    ? tx("Email đã xác thực", "Email verified")
                                    : tx("Chưa xác thực email", "Email unverified")}
                                </span>
                                {user.phoneNumber && (
                                  <span className="admin-mini-badge tone-muted">
                                    {user.phoneNumber}
                                    {user.phoneVerifiedAt
                                      ? tx(" (Đã xác thực)", " (Verified)")
                                      : ""}
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>
                            <span
                              className={`admin-role-badge role-${user.role.toLowerCase()}`}
                            >
                              {getRoleLabel(user.role, tx)}
                            </span>
                          </td>
                          <td>
                            <span style={{ fontSize: 13, color: "#475569" }}>
                              {formatDateTime(user.lastLoginAt, locale, tx)}
                            </span>
                          </td>
                          <td>{formatDate(user.createdAt, locale)}</td>
                          <td>
                            <span
                              className={`admin-status-badge tone-${statusMeta.tone}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>
                          <td>
                            <div className="admin-row-actions">
                              <Link
                                href={`/admin/users/${encodeURIComponent(user.id)}`}
                              >
                                {tx("Chi tiết", "Details")}
                              </Link>
                              {user.role !== "ADMIN" && (
                                <button
                                  disabled={savingId === user.id}
                                  onClick={() => void handleOpenBanOrUnban(user)}
                                  type="button"
                                >
                                  {savingId === user.id
                                    ? "..."
                                    : user.status === "BANNED"
                                      ? tx("Mở khóa", "Unban")
                                      : tx("Khóa", "Ban")}
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </>
            ) : (
              <>
                <thead>
                  <tr>
                    <th scope="col">{tx("Gian hàng", "Shop")}</th>
                    <th scope="col">{tx("Liên hệ", "Contact")}</th>
                    <th scope="col">{tx("Chủ sở hữu", "Owner")}</th>
                    <th scope="col">{tx("Ngày tạo", "Created")}</th>
                    <th scope="col">{tx("Trạng thái", "Status")}</th>
                    <th scope="col">{tx("Thao tác", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6}>
                        {tx("Đang tải danh sách gian hàng...", "Loading shops...")}
                      </td>
                    </tr>
                  ) : shops.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        {tx("Không có gian hàng phù hợp.", "No matching shops.")}
                      </td>
                    </tr>
                  ) : (
                    shops.map((shop) => {
                      const statusMeta = getShopStatus(shop.status, tx);
                      return (
                        <tr key={shop.id}>
                          <td>
                            <strong>{shop.name}</strong>
                            <small>{shop.id}</small>
                          </td>
                          <td>
                            <span>{shop.email}</span>
                            <small>{shop.phoneNumber || "—"}</small>
                          </td>
                          <td>
                            <Link
                              href={`/admin/users/${encodeURIComponent(shop.userId)}`}
                              style={{ color: "#0f766e", fontSize: 13 }}
                            >
                              {shop.userId.slice(0, 8)}...
                            </Link>
                          </td>
                          <td>{formatDate(shop.createdAt, locale)}</td>
                          <td>
                            <span
                              className={`admin-status-badge tone-${statusMeta.tone}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>
                          <td>
                            <div className="admin-row-actions">
                              <Link
                                href={`/admin/shops/${encodeURIComponent(shop.id)}`}
                              >
                                {tx("Chi tiết", "Details")}
                              </Link>
                              <button
                                disabled={savingId === shop.id}
                                onClick={() => void handleShopStatus(shop)}
                                type="button"
                              >
                                {shop.status === "PENDING"
                                  ? tx("Duyệt", "Approve")
                                  : shop.status === "ACTIVE"
                                    ? tx("Tạm dừng", "Suspend")
                                    : tx("Khôi phục", "Restore")}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </>
            )}
          </table>
        </div>

        <footer className="admin-pagination">
          <span>
            {meta.total === 0
              ? tx("0 kết quả", "0 results")
              : `${(meta.page - 1) * meta.limit + 1}–${Math.min(meta.page * meta.limit, meta.total)} / ${meta.total}`}
          </span>
          <div>
            <button
              disabled={loading || meta.page <= 1}
              onClick={() =>
                setMeta((current) => ({ ...current, page: current.page - 1 }))
              }
              type="button"
            >
              {tx("Trang trước", "Previous")}
            </button>
            <button
              disabled={loading || meta.page >= meta.totalPages}
              onClick={() =>
                setMeta((current) => ({ ...current, page: current.page + 1 }))
              }
              type="button"
            >
              {tx("Trang sau", "Next")}
            </button>
          </div>
        </footer>
      </section>

      {banTarget && (
        <div
          aria-modal="true"
          className="admin-modal-backdrop"
          onClick={() => setBanTarget(null)}
          role="dialog"
        >
          <div
            className="admin-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="admin-modal-head">
              <h2>{tx("Khóa tài khoản người dùng", "Ban User Account")}</h2>
              <button
                aria-label={tx("Đóng", "Close")}
                className="admin-button secondary"
                onClick={() => setBanTarget(null)}
                type="button"
              >
                {tx("Đóng", "Close")}
              </button>
            </header>
            <p className="admin-modal-desc">
              {tx("Khóa tài khoản", "Banning")}{" "}
              <strong>{banTarget.fullName || banTarget.email}</strong> (
              {banTarget.email}){" "}
              {tx(
                "sẽ lập tức thu hồi toàn bộ phiên đăng nhập đang hoạt động.",
                "will immediately revoke all active sign-in sessions.",
              )}
            </p>
            <form className="admin-modal-form" onSubmit={handleConfirmBan}>
              <label>
                <span>{tx("Lý do khóa tài khoản", "Ban reason")}</span>
                <textarea
                  maxLength={300}
                  onChange={(e) => setBanReason(e.target.value)}
                  placeholder={tx(
                    "Ví dụ: Vi phạm chính sách giao dịch, spam đơn hàng...",
                    "e.g. Policy violation, order abuse...",
                  )}
                  rows={3}
                  value={banReason}
                />
              </label>
              <div className="admin-modal-actions">
                <button
                  className="admin-button secondary"
                  onClick={() => setBanTarget(null)}
                  type="button"
                >
                  {tx("Hủy", "Cancel")}
                </button>
                <button
                  className="admin-button danger"
                  disabled={savingId === banTarget.id}
                  type="submit"
                >
                  {savingId === banTarget.id
                    ? tx("Đang khóa...", "Banning...")
                    : tx("Xác nhận khóa", "Confirm Ban")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
