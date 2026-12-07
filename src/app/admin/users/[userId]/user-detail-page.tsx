"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  adminBanUser,
  adminGetShops,
  adminGetUserById,
  adminUnbanUser,
  adminUpdateUserRole,
} from "@/features/admin/admin-api";
import type { AdminShop, AdminUserDetail } from "@/features/admin/types";
import type { Role } from "@/features/user/types";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

interface UserDetailPageProps {
  userId: string;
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
    : date.toLocaleString(locale === "en" ? "en-US" : "vi-VN");
}

function formatDateOnly(
  value: string | null | undefined,
  locale: "vi" | "en",
  tx: (vi: string, en: string) => string,
) {
  if (!value) return tx("Chưa cập nhật", "Not provided");
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleDateString(locale === "en" ? "en-US" : "vi-VN");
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

function getGenderLabel(
  gender: string | null | undefined,
  tx: (vi: string, en: string) => string,
): string {
  switch (gender) {
    case "MALE":
      return tx("Nam", "Male");
    case "FEMALE":
      return tx("Nữ", "Female");
    case "OTHER":
      return tx("Khác", "Other");
    default:
      return tx("Chưa cập nhật", "Not provided");
  }
}

function getStatusMeta(
  status: AdminUserDetail["status"],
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

function getShopStatusMeta(
  status: AdminShop["status"],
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

function getInitials(user: AdminUserDetail): string {
  const source = (user.fullName || user.email || "U").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function UserDetailPage({ userId }: UserDetailPageProps) {
  const { locale, tx } = useI18n();
  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const [ownedShop, setOwnedShop] = useState<AdminShop | null>(null);
  const [selectedRole, setSelectedRole] = useState<Role>("BUYER");
  const [banReason, setBanReason] = useState("");
  const [showBanForm, setShowBanForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingStatus, setSavingStatus] = useState(false);
  const [savingRole, setSavingRole] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadUser = useCallback(async () => {
    try {
      const data = await adminGetUserById(userId);
      setError(null);
      setUser(data);
      setSelectedRole(data.role);

      // Look up shop owned by this user (if any)
      if (data.role === "SELLER" || data.email) {
        try {
          const shopRes = await adminGetShops({
            page: 1,
            limit: 10,
            search: data.email,
          });
          const matched =
            shopRes.items.find((item) => item.userId === data.id) ?? null;
          setOwnedShop(matched);
        } catch {
          setOwnedShop(null);
        }
      } else {
        setOwnedShop(null);
      }
    } catch (cause) {
      setUser(null);
      setOwnedShop(null);
      const msg =
        cause instanceof Error ? cause.message : "Không thể tải người dùng.";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void loadUser();
      }
    });
    return () => {
      active = false;
    };
  }, [loadUser]);

  const handleCopyUserId = async () => {
    if (!user) return;
    try {
      await navigator.clipboard.writeText(user.id);
      toast.success("Đã sao chép mã người dùng.");
    } catch {
      toast.error("Không thể sao chép mã người dùng.");
    }
  };

  const handleUpdateRole = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || selectedRole === user.role) return;
    if (
      !window.confirm(
        tx(
          `Đổi vai trò của ${user.email} từ ${getRoleLabel(user.role, tx)} sang ${getRoleLabel(selectedRole, tx)}? Toàn bộ phiên đăng nhập hiện tại của người dùng sẽ bị thu hồi.`,
          `Change role for ${user.email} from ${getRoleLabel(user.role, tx)} to ${getRoleLabel(selectedRole, tx)}? All active sessions will be revoked.`,
        ),
      )
    ) {
      return;
    }

    setSavingRole(true);
    try {
      await adminUpdateUserRole(user.id, { role: selectedRole });
      toast.success(
        tx(
          `Đã chuyển vai trò sang ${getRoleLabel(selectedRole, tx)}. Người dùng cần đăng nhập lại.`,
          `Role updated to ${getRoleLabel(selectedRole, tx)}. The user must sign in again.`,
        ),
      );
      await loadUser();
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : tx(
              "Không thể cập nhật vai trò người dùng.",
              "Failed to update user role.",
            ),
      );
    } finally {
      setSavingRole(false);
    }
  };

  const handleUnban = async () => {
    if (!user) return;
    if (!window.confirm(tx(`Mở khóa tài khoản ${user.email}?`, `Unban ${user.email}?`))) return;
    setSavingStatus(true);
    try {
      await adminUnbanUser(user.id);
      toast.success(tx(`Đã mở khóa tài khoản ${user.email}.`, `Unbanned ${user.email}.`));
      await loadUser();
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : tx("Không thể mở khóa tài khoản.", "Failed to unban user."),
      );
    } finally {
      setSavingStatus(false);
    }
  };

  const handleConfirmBan = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || user.role === "ADMIN") return;
    setSavingStatus(true);
    try {
      await adminBanUser(user.id, {
        reason: banReason.trim() || tx("Vi phạm chính sách sàn", "Policy violation"),
      });
      toast.success(
        tx(
          `Đã khóa tài khoản ${user.email} và thu hồi mọi phiên đăng nhập.`,
          `Banned ${user.email} and revoked all active sessions.`,
        ),
      );
      setBanReason("");
      setShowBanForm(false);
      await loadUser();
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : tx("Không thể khóa tài khoản.", "Failed to ban user."),
      );
    } finally {
      setSavingStatus(false);
    }
  };

  const statusMeta = user ? getStatusMeta(user.status, tx) : null;

  return (
    <main className="admin-data-page">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Link className="admin-back-link" href="/admin/users">
          {tx("← Quay lại danh sách người dùng", "← Back to Users")}
        </Link>
        <button
          className="admin-button secondary"
          disabled={loading}
          onClick={() => void loadUser()}
          type="button"
        >
          {tx("Làm mới", "Refresh")}
        </button>
      </div>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
          <button
            className="admin-button secondary"
            onClick={() => void loadUser()}
            type="button"
          >
            {tx("Thử lại", "Retry")}
          </button>
        </div>
      )}

      {loading ? (
        <p aria-live="polite">
          {tx("Đang tải thông tin người dùng...", "Loading user details...")}
        </p>
      ) : user && statusMeta ? (
        <>
          <section className="admin-data-card admin-user-hero-card">
            <div className="admin-user-hero-left">
              <div className="admin-user-hero-avatar">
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
              <div className="admin-user-hero-meta">
                <h1>{user.fullName || tx("Chưa cập nhật họ tên", "Unnamed user")}</h1>
                <p className="admin-user-hero-email">{user.email}</p>
                <div className="admin-inline-tags" style={{ marginTop: 6 }}>
                  <span
                    className={`admin-role-badge role-${user.role.toLowerCase()}`}
                  >
                    {getRoleLabel(user.role, tx)}
                  </span>
                  <span
                    className={`admin-status-badge tone-${statusMeta.tone}`}
                  >
                    {statusMeta.label}
                  </span>
                  <span
                    className={`admin-mini-badge ${
                      user.isEmailVerified ? "tone-ok" : "tone-muted"
                    }`}
                  >
                    {user.isEmailVerified
                      ? tx("Email đã xác thực", "Email verified")
                      : tx("Email chưa xác thực", "Email unverified")}
                  </span>
                  <span className="admin-mini-badge tone-muted">
                    {user.activeSessionsCount ?? 0}{" "}
                    {tx("phiên đang hoạt động", "active sessions")}
                  </span>
                </div>
              </div>
            </div>

            <div className="admin-user-hero-actions">
              <button
                className="admin-button secondary"
                onClick={() => void handleCopyUserId()}
                type="button"
              >
                {tx("Sao chép ID", "Copy ID")}
              </button>
              {user.role !== "ADMIN" &&
                (user.status === "BANNED" ? (
                  <button
                    className="admin-button primary"
                    disabled={savingStatus}
                    onClick={() => void handleUnban()}
                    type="button"
                  >
                    {savingStatus
                      ? tx("Đang xử lý...", "Processing...")
                      : tx("Mở khóa tài khoản", "Unban Account")}
                  </button>
                ) : (
                  <button
                    className="admin-button danger"
                    disabled={savingStatus}
                    onClick={() => setShowBanForm((prev) => !prev)}
                    type="button"
                  >
                    {showBanForm
                      ? tx("Đóng form khóa", "Close Ban Form")
                      : tx("Khóa tài khoản", "Ban Account")}
                  </button>
                ))}
            </div>
          </section>

          {showBanForm && user.role !== "ADMIN" && user.status !== "BANNED" && (
            <section
              aria-label={tx("Khóa tài khoản", "Ban Account")}
              className="admin-data-card admin-ban-inline-card"
            >
              <h2>{tx("Khóa tài khoản người dùng", "Ban User Account")}</h2>
              <p className="admin-modal-desc">
                {tx(
                  "Tài khoản sẽ chuyển sang trạng thái Đã khóa và bị thu hồi toàn bộ phiên đăng nhập hiện tại.",
                  "The account will be marked Banned and all active sessions will be revoked.",
                )}
              </p>
              <form className="admin-modal-form" onSubmit={handleConfirmBan}>
                <label>
                  <span>{tx("Lý do khóa", "Ban reason")}</span>
                  <textarea
                    maxLength={300}
                    onChange={(e) => setBanReason(e.target.value)}
                    placeholder={tx(
                      "Nhập lý do khóa tài khoản...",
                      "Enter ban reason...",
                    )}
                    rows={2}
                    value={banReason}
                  />
                </label>
                <div className="admin-modal-actions">
                  <button
                    className="admin-button secondary"
                    onClick={() => setShowBanForm(false)}
                    type="button"
                  >
                    {tx("Hủy", "Cancel")}
                  </button>
                  <button
                    className="admin-button danger"
                    disabled={savingStatus}
                    type="submit"
                  >
                    {savingStatus
                      ? tx("Đang khóa...", "Banning...")
                      : tx("Xác nhận khóa", "Confirm Ban")}
                  </button>
                </div>
              </form>
            </section>
          )}

          <div className="admin-user-detail-columns">
            <section
              aria-label={tx("Thông tin tài khoản", "Account details")}
              className="admin-data-card"
            >
              <h2 style={{ marginBottom: 14 }}>
                {tx("Thông tin cá nhân & bảo mật", "Profile & Security")}
              </h2>
              <dl className="admin-detail-grid">
                <div>
                  <dt>{tx("Mã người dùng (UUID)", "User ID (UUID)")}</dt>
                  <dd>
                    <code style={{ fontSize: 13 }}>{user.id}</code>
                  </dd>
                </div>
                <div>
                  <dt>{tx("Họ và tên", "Full Name")}</dt>
                  <dd>{user.fullName || tx("Chưa cập nhật", "Not provided")}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{user.email}</dd>
                </div>
                <div>
                  <dt>{tx("Số điện thoại", "Phone Number")}</dt>
                  <dd>
                    {user.phoneNumber || tx("Chưa cập nhật", "Not provided")}
                    {user.phoneVerifiedAt
                      ? ` (${tx("Xác thực lúc", "Verified at")} ${formatDateTime(user.phoneVerifiedAt, locale, tx)})`
                      : ""}
                  </dd>
                </div>
                <div>
                  <dt>{tx("Giới tính", "Gender")}</dt>
                  <dd>{getGenderLabel(user.gender, tx)}</dd>
                </div>
                <div>
                  <dt>{tx("Ngày sinh", "Date of Birth")}</dt>
                  <dd>{formatDateOnly(user.dateOfBirth, locale, tx)}</dd>
                </div>
                <div>
                  <dt>{tx("Đăng nhập gần nhất", "Last Login")}</dt>
                  <dd>{formatDateTime(user.lastLoginAt, locale, tx)}</dd>
                </div>
                <div>
                  <dt>{tx("Phiên đang hoạt động", "Active Sessions")}</dt>
                  <dd>
                    {user.activeSessionsCount ?? 0} {tx("phiên", "sessions")}
                  </dd>
                </div>
                <div>
                  <dt>{tx("Ngày tạo tài khoản", "Created At")}</dt>
                  <dd>{formatDateTime(user.createdAt, locale, tx)}</dd>
                </div>
                <div>
                  <dt>{tx("Cập nhật lần cuối", "Last Updated")}</dt>
                  <dd>{formatDateTime(user.updatedAt, locale, tx)}</dd>
                </div>
              </dl>
            </section>

            <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
              <section
                aria-label={tx("Phân quyền vai trò", "Role Management")}
                className="admin-data-card"
              >
                <h2 style={{ marginBottom: 10 }}>
                  {tx("Phân quyền vai trò", "Role Management")}
                </h2>
                <p className="admin-modal-desc" style={{ marginBottom: 12 }}>
                  {tx(
                    "Thay đổi vai trò sẽ tự động đăng xuất tài khoản khỏi mọi thiết bị đang mở.",
                    "Changing the role will sign this user out of all active devices.",
                  )}
                </p>
                <form
                  onSubmit={handleUpdateRole}
                  style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}
                >
                  <label style={{ display: "grid", gap: 6, flex: "1 1 180px" }}>
                    <span style={{ fontSize: 13, fontWeight: 600, color: "#475569" }}>
                      {tx("Vai trò tài khoản", "Account Role")}
                    </span>
                    <select
                      className="admin-data-input"
                      onChange={(e) => setSelectedRole(e.target.value as Role)}
                      value={selectedRole}
                    >
                      <option value="BUYER">{tx("Người mua (BUYER)", "Buyer (BUYER)")}</option>
                      <option value="SELLER">{tx("Người bán (SELLER)", "Seller (SELLER)")}</option>
                      <option value="ADMIN">{tx("Quản trị viên (ADMIN)", "Admin (ADMIN)")}</option>
                    </select>
                  </label>
                  <button
                    className="admin-button primary"
                    disabled={savingRole || selectedRole === user.role}
                    type="submit"
                  >
                    {savingRole
                      ? tx("Đang lưu...", "Saving...")
                      : tx("Lưu vai trò", "Save Role")}
                  </button>
                </form>
              </section>

              <section
                aria-label={tx("Gian hàng sở hữu", "Owned Shop")}
                className="admin-data-card"
              >
                <h2 style={{ marginBottom: 10 }}>
                  {tx("Gian hàng sở hữu", "Owned Shop")}
                </h2>
                {ownedShop ? (
                  <div style={{ display: "grid", gap: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <strong style={{ fontSize: 15, color: "#0f172a" }}>
                        {ownedShop.name}
                      </strong>
                      <span
                        className={`admin-status-badge tone-${getShopStatusMeta(ownedShop.status, tx).tone}`}
                      >
                        {getShopStatusMeta(ownedShop.status, tx).label}
                      </span>
                    </div>
                    <span style={{ fontSize: 13, color: "#475569" }}>
                      Slug: <code>{ownedShop.slug}</code> · Email: {ownedShop.email}
                    </span>
                    <div style={{ marginTop: 4 }}>
                      <Link
                        className="admin-queue-action"
                        href={`/admin/shops/${encodeURIComponent(ownedShop.id)}`}
                      >
                        {tx("Xem chi tiết gian hàng →", "View shop details →")}
                      </Link>
                    </div>
                  </div>
                ) : (
                  <p style={{ margin: 0, fontSize: 14, color: "#64748b" }}>
                    {tx(
                      "Người dùng này chưa sở hữu gian hàng nào.",
                      "This user does not own any shop.",
                    )}
                  </p>
                )}
              </section>
            </div>
          </div>

          <div className="admin-user-detail-columns">
            <section aria-label={tx("Địa chỉ", "Addresses")} className="admin-data-card">
              <h2 style={{ marginBottom: 12 }}>
                {tx("Sổ địa chỉ giao hàng", "Shipping Addresses")} ({user.addresses.length})
              </h2>
              {user.addresses.length === 0 ? (
                <p style={{ margin: 0, color: "#64748b", fontSize: 14 }}>
                  {tx(
                    "Người dùng chưa lưu địa chỉ giao hàng nào.",
                    "No saved shipping addresses.",
                  )}
                </p>
              ) : (
                <ul className="admin-detail-list">
                  {user.addresses.map((address) => (
                    <li key={address.id}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <strong>{address.recipientName}</strong>
                        <span style={{ color: "#475569", fontSize: 13 }}>
                          {address.phoneNumber}
                        </span>
                        {address.isDefault && (
                          <span className="admin-mini-badge tone-ok">
                            {tx("Mặc định", "Default")}
                          </span>
                        )}
                      </div>
                      <span style={{ color: "#334155", fontSize: 14 }}>
                        {[address.street, address.ward, address.district, address.city]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              aria-label={tx("Đăng nhập liên kết", "Connected OAuth Accounts")}
              className="admin-data-card"
            >
              <h2 style={{ marginBottom: 12 }}>
                {tx("Tài khoản đăng nhập liên kết", "Linked OAuth Accounts")} ({user.oauthAccounts.length})
              </h2>
              {user.oauthAccounts.length === 0 ? (
                <p style={{ margin: 0, color: "#64748b", fontSize: 14 }}>
                  {tx(
                    "Chưa liên kết tài khoản đăng nhập bên thứ ba (Google / Facebook).",
                    "No third-party login accounts linked (Google / Facebook).",
                  )}
                </p>
              ) : (
                <ul className="admin-detail-list">
                  {user.oauthAccounts.map((account) => (
                    <li key={`${account.provider}-${account.createdAt}`}>
                      <strong>{account.provider}</strong>
                      <span>
                        {account.providerEmail ||
                          tx("Không có email nhà cung cấp", "No provider email")}
                      </span>
                      <span style={{ fontSize: 12.5, color: "#64748b" }}>
                        {tx("Liên kết lúc", "Linked at")}{" "}
                        {formatDateTime(account.createdAt, locale, tx)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      ) : null}
    </main>
  );
}
