"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  adminApproveShop,
  adminApproveUserDeletion,
  adminBanUser,
  adminGetShops,
  adminGetUsers,
  adminRejectUserDeletion,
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
import { formatLoyaltyTier } from "@/lib/format";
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
      return { label: tx("Ngừng hoạt động", "Inactive"), tone: "neutral" };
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
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Ban & confirmation modal states
  const [banTarget, setBanTarget] = useState<AdminUser | null>(null);
  const [unbanTarget, setUnbanTarget] = useState<AdminUser | null>(null);
  const [deletionActionTarget, setDeletionActionTarget] = useState<{
    user: AdminUser;
    mode: "approve" | "reject";
  } | null>(null);
  const [shopActionTarget, setShopActionTarget] = useState<AdminShop | null>(
    null,
  );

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
          includeTier: true,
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

  const handleOpenBanOrUnban = (user: AdminUser) => {
    if (user.role === "ADMIN") return;
    if (user.status === "BANNED") {
      setUnbanTarget(user);
      return;
    }

    setBanTarget(user);
  };

  const handleConfirmUnban = async () => {
    if (!unbanTarget) return;
    setSavingId(unbanTarget.id);
    try {
      await adminUnbanUser(unbanTarget.id);
      toast.success(
        tx(
          `Đã mở khóa tài khoản ${unbanTarget.email}.`,
          `Unbanned account ${unbanTarget.email}.`,
        ),
      );
      setUnbanTarget(null);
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
  };

  const handleConfirmDeletionAction = async () => {
    if (!deletionActionTarget) return;
    const { user, mode } = deletionActionTarget;
    setSavingId(user.id);
    try {
      if (mode === "approve") {
        await adminApproveUserDeletion(user.id);
        toast.success(
          tx(
            `Đã duyệt xóa và chuyển tài khoản ${user.email} sang Ngừng hoạt động.`,
            `Approved deletion and deactivated account ${user.email}.`,
          ),
        );
      } else {
        await adminRejectUserDeletion(user.id);
        toast.success(
          tx(
            `Đã từ chối yêu cầu xóa và giữ hoạt động cho tài khoản ${user.email}.`,
            `Rejected deletion and restored account ${user.email}.`,
          ),
        );
      }
      setDeletionActionTarget(null);
      await Promise.all([loadPage(), loadSummaryStats()]);
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : tx(
              "Không thể xử lý yêu cầu xóa tài khoản.",
              "Unable to process account deletion request.",
            ),
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleConfirmBan = async (event: FormEvent) => {
    event.preventDefault();
    if (!banTarget) return;
    setSavingId(banTarget.id);
    try {
      await adminBanUser(banTarget.id, {
        reason: tx("Vi phạm chính sách sàn", "Platform policy violation"),
      });
      toast.success(
        tx(
          `Đã khóa tài khoản ${banTarget.email} và thu hồi mọi phiên đăng nhập.`,
          `Banned account ${banTarget.email} and revoked all active sessions.`,
        ),
      );
      setBanTarget(null);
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

  const handleShopStatus = (shop: AdminShop) => {
    setShopActionTarget(shop);
  };

  const handleConfirmShopStatus = async () => {
    if (!shopActionTarget) return;
    const shop = shopActionTarget;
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
      setShopActionTarget(null);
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

  const statuses =
    tab === "USERS"
      ? [
        ["ALL", tx("Tất cả trạng thái", "All statuses")],
        ["ACTIVE", tx("Đang hoạt động", "Active")],
        ["INACTIVE", tx("Ngừng hoạt động", "Inactive")],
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
                    <th scope="col">{tx("Hạng thành viên", "Membership tier")}</th>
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
                      <td colSpan={8}>
                        {tx("Đang tải danh sách người dùng...", "Loading users...")}
                      </td>
                    </tr>
                  ) : users.length === 0 ? (
                    <tr>
                      <td colSpan={8}>
                        {tx("Không có người dùng phù hợp.", "No matching users.")}
                      </td>
                    </tr>
                  ) : (
                    users.map((user) => {
                      const isPendingDeletion =
                        user.status === "ACTIVE" && Boolean(user.deletionRequestedAt);
                      const statusMeta = isPendingDeletion
                        ? {
                            label: tx("Chờ duyệt xóa", "Pending deletion"),
                            tone: "warn",
                          }
                        : getUserStatus(user.status, tx);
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
                            <span className="admin-member-tier">
                              {formatLoyaltyTier(user.tierCode, locale)}
                            </span>
                          </td>
                          <td>
                            <div className="admin-contact-cell">
                              <span>{user.email}</span>
                              <div className="admin-inline-tags">
                                <span
                                  className={`admin-mini-badge ${user.isEmailVerified ? "tone-ok" : "tone-muted"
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
                              {user.role !== "ADMIN" &&
                                (isPendingDeletion ? (
                                  <>
                                    <button
                                      disabled={savingId === user.id}
                                      onClick={() =>
                                        setDeletionActionTarget({
                                          user,
                                          mode: "approve",
                                        })
                                      }
                                      style={{ color: "#e5482d" }}
                                      type="button"
                                    >
                                      {savingId === user.id
                                        ? "..."
                                        : tx("Duyệt xóa", "Approve delete")}
                                    </button>
                                    <button
                                      disabled={savingId === user.id}
                                      onClick={() =>
                                        setDeletionActionTarget({
                                          user,
                                          mode: "reject",
                                        })
                                      }
                                      type="button"
                                    >
                                      {tx("Từ chối", "Reject")}
                                    </button>
                                  </>
                                ) : user.status === "INACTIVE" ? (
                                  <button
                                    disabled={savingId === user.id}
                                    onClick={() =>
                                      setDeletionActionTarget({
                                        user,
                                        mode: "reject",
                                      })
                                    }
                                    type="button"
                                  >
                                    {tx("Khôi phục", "Restore")}
                                  </button>
                                ) : (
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
                                ))}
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

      {deletionActionTarget && (
        <div
          aria-modal="true"
          className="admin-modal-backdrop"
          onClick={() => setDeletionActionTarget(null)}
          role="dialog"
        >
          <div
            className="admin-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="admin-modal-head">
              <h2>
                {deletionActionTarget.mode === "approve"
                  ? tx("Duyệt xóa vĩnh viễn tài khoản", "Approve permanent deletion")
                  : tx("Từ chối xóa & Khôi phục tài khoản", "Reject deletion & Restore")}
              </h2>
              <button
                aria-label={tx("Đóng", "Close")}
                className="admin-button secondary"
                onClick={() => setDeletionActionTarget(null)}
                type="button"
              >
                {tx("Đóng", "Close")}
              </button>
            </header>
            <p className="admin-modal-desc">
              {deletionActionTarget.mode === "approve"
                ? tx(
                    `Xác nhận duyệt xóa tài khoản ${deletionActionTarget.user.email}? Tài khoản sẽ chuyển sang trạng thái Ngừng hoạt động (INACTIVE) và bị thu hồi toàn bộ phiên đăng nhập.`,
                    `Approve deletion of ${deletionActionTarget.user.email}? The account will become INACTIVE and all sessions will be revoked.`,
                  )
                : tx(
                    `Từ chối yêu cầu xóa và kích hoạt lại tài khoản ${deletionActionTarget.user.email}?`,
                    `Reject deletion request and keep ${deletionActionTarget.user.email} active?`,
                  )}
            </p>
            <div className="admin-modal-actions">
              <button
                className="admin-button secondary"
                disabled={savingId === deletionActionTarget.user.id}
                onClick={() => setDeletionActionTarget(null)}
                type="button"
              >
                {tx("Hủy", "Cancel")}
              </button>
              <button
                className={`admin-button ${deletionActionTarget.mode === "approve" ? "danger" : "primary"}`}
                disabled={savingId === deletionActionTarget.user.id}
                onClick={() => void handleConfirmDeletionAction()}
                type="button"
              >
                {savingId === deletionActionTarget.user.id
                  ? tx("Đang xử lý...", "Processing...")
                  : deletionActionTarget.mode === "approve"
                    ? tx("Xác nhận xóa", "Confirm delete")
                    : tx("Xác nhận khôi phục", "Confirm restore")}
              </button>
            </div>
          </div>
        </div>
      )}

      {unbanTarget && (
        <div
          aria-modal="true"
          className="admin-modal-backdrop"
          onClick={() => setUnbanTarget(null)}
          role="dialog"
        >
          <div
            className="admin-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="admin-modal-head">
              <h2>{tx("Mở khóa tài khoản", "Unban User Account")}</h2>
              <button
                aria-label={tx("Đóng", "Close")}
                className="admin-button secondary"
                onClick={() => setUnbanTarget(null)}
                type="button"
              >
                {tx("Đóng", "Close")}
              </button>
            </header>
            <p className="admin-modal-desc">
              {tx("Bạn có chắc chắn muốn mở khóa tài khoản", "Are you sure you want to unban")}{" "}
              <strong>{unbanTarget.fullName || unbanTarget.email}</strong> (
              {unbanTarget.email})?{" "}
              {tx(
                "Người dùng sẽ có thể đăng nhập và sử dụng lại tài khoản ngay sau khi mở khóa.",
                "The user will be able to sign in and use their account again immediately.",
              )}
            </p>
            <div className="admin-modal-actions">
              <button
                className="admin-button secondary"
                disabled={savingId === unbanTarget.id}
                onClick={() => setUnbanTarget(null)}
                type="button"
              >
                {tx("Hủy", "Cancel")}
              </button>
              <button
                className="admin-button primary"
                disabled={savingId === unbanTarget.id}
                onClick={() => void handleConfirmUnban()}
                type="button"
              >
                {savingId === unbanTarget.id
                  ? tx("Đang mở khóa...", "Unbanning...")
                  : tx("Xác nhận mở khóa", "Confirm Unban")}
              </button>
            </div>
          </div>
        </div>
      )}

      {shopActionTarget && (() => {
        const actionVi =
          shopActionTarget.status === "PENDING"
            ? "Duyệt"
            : shopActionTarget.status === "ACTIVE"
              ? "Tạm dừng"
              : "Khôi phục";
        const actionEn =
          shopActionTarget.status === "PENDING"
            ? "Approve"
            : shopActionTarget.status === "ACTIVE"
              ? "Suspend"
              : "Restore";
        const isDanger = shopActionTarget.status === "ACTIVE";
        return (
          <div
            aria-modal="true"
            className="admin-modal-backdrop"
            onClick={() => setShopActionTarget(null)}
            role="dialog"
          >
            <div
              className="admin-modal-card"
              onClick={(e) => e.stopPropagation()}
            >
              <header className="admin-modal-head">
                <h2>
                  {tx(`${actionVi} gian hàng`, `${actionEn} Shop`)}
                </h2>
                <button
                  aria-label={tx("Đóng", "Close")}
                  className="admin-button secondary"
                  onClick={() => setShopActionTarget(null)}
                  type="button"
                >
                  {tx("Đóng", "Close")}
                </button>
              </header>
              <p className="admin-modal-desc">
                {tx(
                  `Bạn có chắc chắn muốn ${actionVi.toLowerCase()} gian hàng`,
                  `Are you sure you want to ${actionEn.toLowerCase()} shop`,
                )}{" "}
                <strong>{shopActionTarget.name}</strong>?
              </p>
              <div className="admin-modal-actions">
                <button
                  className="admin-button secondary"
                  disabled={savingId === shopActionTarget.id}
                  onClick={() => setShopActionTarget(null)}
                  type="button"
                >
                  {tx("Hủy", "Cancel")}
                </button>
                <button
                  className={isDanger ? "admin-button danger" : "admin-button primary"}
                  disabled={savingId === shopActionTarget.id}
                  onClick={() => void handleConfirmShopStatus()}
                  type="button"
                >
                  {savingId === shopActionTarget.id
                    ? tx("Đang xử lý...", "Processing...")
                    : tx(`Xác nhận ${actionVi.toLowerCase()}`, `Confirm ${actionEn}`)}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </main>
  );
}
