"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  adminGetPlatformVouchers,
  adminGetSettlementPositions,
  adminGetShopVouchers,
  adminGetShops,
  adminGetTransactions,
  adminGetUsers,
} from "@/features/admin/admin-api";
import type { AdminShop } from "@/features/admin/types";
import { listAdminDisputes } from "@/features/order/data";
import type { OrderDisputeSummary } from "@/features/order/types";
import { formatDateLocale, formatVnd } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

interface AdminOverview {
  totalAmountVnd: number | null;
  totalRefundedVnd: number | null;
  transactionsCount: number | null;
  sellerDueVnd: number | null;
  manualHoldCount: number | null;
  commissionVnd: number | null;
  platformSubsidyVnd: number | null;
  settlementSampledCount: number | null;
  settlementTotalCount: number | null;

  users: number;
  bannedUsers: number;
  shops: number;
  pendingShops: number;
  openDisputes: number | null;
  sellerRejectedDisputes: number | null;
  platformVouchers: number | null;
  shopVouchers: number | null;

  pendingShopItems: AdminShop[];
  actionableDisputes: OrderDisputeSummary[] | null;

  updatedAt: string;
}

const numberFormatter = new Intl.NumberFormat("vi-VN");

function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return numberFormatter.format(value);
}

function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return formatVnd(value);
}

function formatRefundRate(
  refunded: number | null | undefined,
  total: number | null | undefined,
  locale: "vi" | "en",
): string {
  if (refunded === null || refunded === undefined || !total || total <= 0) {
    return "0%";
  }
  const pct = (refunded / total) * 100;
  const formatted =
    pct < 0.1 && pct > 0
      ? locale === "en"
        ? "<0.1"
        : "<0,1"
      : locale === "en"
        ? pct.toFixed(1)
        : pct.toFixed(1).replace(".", ",");
  return `${formatted}%`;
}

function formatTime(iso: string, locale: "vi" | "en"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(locale === "en" ? "en-US" : "vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function getDisputeStatusMeta(
  status: OrderDisputeSummary["status"],
  tx: (vi: string, en: string) => string,
): {
  label: string;
  tone: "danger" | "warn";
} {
  if (status === "SELLER_REJECTED") {
    return { label: tx("Shop từ chối", "Seller rejected"), tone: "danger" };
  }
  return { label: tx("Mới mở", "Open"), tone: "warn" };
}

export default function AdminDashboardPage() {
  const { locale, tx } = useI18n();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOverview = useCallback(async (): Promise<AdminOverview> => {
    const [
      users,
      bannedUsers,
      shops,
      pendingShops,
      disputesRes,
      platformVouchers,
      shopVouchers,
      transactions,
      settlements,
    ] = await Promise.all([
      adminGetUsers({ page: 1, limit: 1 }),
      adminGetUsers({ page: 1, limit: 1, status: "BANNED" }),
      adminGetShops({ page: 1, limit: 1 }),
      adminGetShops({ page: 1, limit: 5, status: "PENDING" }),
      listAdminDisputes().catch(() => null),
      adminGetPlatformVouchers(1, 1).catch(() => null),
      adminGetShopVouchers(1, 1).catch(() => null),
      adminGetTransactions({ page: 1, pageSize: 1 }).catch(() => null),
      adminGetSettlementPositions({ page: 1, pageSize: 50 }).catch(() => null),
    ]);

    const settlementItems = settlements?.items ?? null;
    const sellerDueVnd = settlementItems
      ? settlementItems.reduce((sum, item) => sum + (item.sellerDueVnd ?? 0), 0)
      : null;
    const manualHoldCount = settlementItems
      ? settlementItems.filter((item) => item.manualHold).length
      : null;
    const commissionVnd = settlementItems
      ? settlementItems.reduce((sum, item) => sum + (item.commissionVnd ?? 0), 0)
      : null;
    const platformSubsidyVnd = settlementItems
      ? settlementItems.reduce(
          (sum, item) => sum + (item.platformSubsidyVnd ?? 0),
          0,
        )
      : null;

    const allDisputes = disputesRes?.items ?? null;
    const openDisputesList = allDisputes
      ? allDisputes.filter((item) => item.status === "OPEN")
      : null;
    const rejectedDisputesList = allDisputes
      ? allDisputes.filter((item) => item.status === "SELLER_REJECTED")
      : null;

    const actionableDisputes = allDisputes
      ? [...(rejectedDisputesList ?? []), ...(openDisputesList ?? [])]
          .sort((a, b) => {
            if (a.status !== b.status) {
              return a.status === "SELLER_REJECTED" ? -1 : 1;
            }
            return (
              new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          })
          .slice(0, 5)
      : null;

    return {
      totalAmountVnd: transactions ? transactions.totalAmountVnd : null,
      totalRefundedVnd: transactions ? transactions.totalRefundedVnd : null,
      transactionsCount: transactions ? transactions.total : null,
      sellerDueVnd,
      manualHoldCount,
      commissionVnd,
      platformSubsidyVnd,
      settlementSampledCount: settlementItems ? settlementItems.length : null,
      settlementTotalCount: settlements ? settlements.total : null,
      users: users.meta.total,
      bannedUsers: bannedUsers.meta.total,
      shops: shops.meta.total,
      pendingShops: pendingShops.meta.total,
      openDisputes: openDisputesList ? openDisputesList.length : null,
      sellerRejectedDisputes: rejectedDisputesList
        ? rejectedDisputesList.length
        : null,
      platformVouchers: platformVouchers ? platformVouchers.total : null,
      shopVouchers: shopVouchers ? shopVouchers.total : null,
      pendingShopItems: pendingShops.items,
      actionableDisputes,
      updatedAt: new Date().toISOString(),
    };
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchOverview();
      setError(null);
      setOverview(data);
    } catch (cause) {
      setOverview(null);
      const msg =
        cause instanceof Error
          ? cause.message
          : tx(
              "Không thể tải dữ liệu quản trị.",
              "Unable to load admin overview.",
            );
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [fetchOverview, tx]);

  useEffect(() => {
    let active = true;
    fetchOverview()
      .then((data) => {
        if (!active) return;
        setError(null);
        setOverview(data);
      })
      .catch((cause) => {
        if (!active) return;
        setOverview(null);
        const msg =
          cause instanceof Error
            ? cause.message
            : tx(
                "Không thể tải dữ liệu quản trị.",
                "Unable to load admin overview.",
              );
        setError(msg);
        toast.error(msg);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchOverview, tx]);

  const totalActionableDisputes =
    overview &&
    overview.openDisputes !== null &&
    overview.sellerRejectedDisputes !== null
      ? overview.openDisputes + overview.sellerRejectedDisputes
      : null;

  const totalVouchers =
    overview &&
    overview.platformVouchers !== null &&
    overview.shopVouchers !== null
      ? overview.platformVouchers + overview.shopVouchers
      : null;

  const financeCards = [
    {
      key: "gmv",
      label: tx("Tổng giá trị giao dịch", "Total Payment Volume (GMV)"),
      value: formatMoney(overview?.totalAmountVnd),
      sub:
        overview?.transactionsCount !== null &&
        overview?.transactionsCount !== undefined
          ? `${formatCount(overview.transactionsCount)} ${tx("giao dịch thanh toán", "payment transactions")}`
          : tx("Chưa có dữ liệu giao dịch", "No transaction data"),
      href: "/admin/transactions",
      tone: "default" as const,
    },
    {
      key: "refunded",
      label: tx("Tổng đã hoàn tiền", "Total Refunded"),
      value: formatMoney(overview?.totalRefundedVnd),
      sub:
        overview?.totalRefundedVnd !== null &&
        overview?.totalRefundedVnd !== undefined
          ? `${tx("Tỷ lệ hoàn", "Refund rate")}: ${formatRefundRate(overview.totalRefundedVnd, overview.totalAmountVnd, locale)}`
          : tx("Chưa có dữ liệu hoàn tiền", "No refund data"),
      href: "/admin/transactions",
      tone:
        (overview?.totalRefundedVnd ?? 0) > 0
          ? ("warn" as const)
          : ("default" as const),
    },
    {
      key: "sellerDue",
      label: tx("Chờ chi trả cho shop", "Pending Shop Payouts"),
      value: formatMoney(overview?.sellerDueVnd),
      sub:
        overview?.manualHoldCount !== null &&
        overview?.manualHoldCount !== undefined
          ? `${formatCount(overview.manualHoldCount)} ${tx("đơn đang tạm giữ", "orders on hold")}${
              overview.settlementTotalCount &&
              overview.settlementSampledCount &&
              overview.settlementTotalCount > overview.settlementSampledCount
                ? ` (${overview.settlementSampledCount}/${overview.settlementTotalCount})`
                : ""
            }`
          : tx("Chưa có dữ liệu đối soát", "No reconciliation data"),
      href: "/admin/reconciliation",
      tone:
        (overview?.manualHoldCount ?? 0) > 0
          ? ("warn" as const)
          : ("default" as const),
    },
    {
      key: "commission",
      label: tx("Hoa hồng sàn", "Platform Commission"),
      value: formatMoney(overview?.commissionVnd),
      sub:
        overview?.platformSubsidyVnd !== null &&
        overview?.platformSubsidyVnd !== undefined
          ? `${tx("Trợ giá sàn", "Platform subsidy")}: ${formatMoney(overview.platformSubsidyVnd)}`
          : tx("Chưa có dữ liệu đối soát", "No reconciliation data"),
      href: "/admin/reconciliation",
      tone: "default" as const,
    },
  ];

  const operationCards = [
    {
      key: "users",
      label: tx("Người dùng", "Users"),
      value: formatCount(overview?.users),
      sub: overview
        ? `${formatCount(overview.bannedUsers)} ${tx("tài khoản bị khóa", "banned accounts")}`
        : "—",
      href: "/admin/users",
      tone: "default" as const,
    },
    {
      key: "shops",
      label: tx("Gian hàng", "Shops"),
      value: formatCount(overview?.shops),
      sub: overview
        ? `${formatCount(overview.pendingShops)} ${tx("gian hàng chờ duyệt", "pending approval")}`
        : "—",
      href: "/admin/shops",
      tone:
        (overview?.pendingShops ?? 0) > 0
          ? ("warn" as const)
          : ("default" as const),
    },
    {
      key: "disputes",
      label: tx("Khiếu nại cần xử lý", "Actionable Disputes"),
      value: formatCount(totalActionableDisputes),
      sub:
        overview &&
        overview.openDisputes !== null &&
        overview.sellerRejectedDisputes !== null
          ? `${formatCount(overview.sellerRejectedDisputes)} ${tx("shop từ chối", "seller rejected")} · ${formatCount(overview.openDisputes)} ${tx("mới mở", "open")}`
          : tx("Chưa có dữ liệu khiếu nại", "No dispute data"),
      href: "/admin/disputes",
      tone:
        (totalActionableDisputes ?? 0) > 0
          ? ("danger" as const)
          : ("default" as const),
    },
    {
      key: "vouchers",
      label: tx("Voucher & khuyến mãi", "Vouchers & Promotions"),
      value: formatCount(totalVouchers),
      sub:
        overview &&
        overview.platformVouchers !== null &&
        overview.shopVouchers !== null
          ? `${formatCount(overview.platformVouchers)} ${tx("sàn", "platform")} · ${formatCount(overview.shopVouchers)} ${tx("gian hàng", "shop")}`
          : tx("Chưa có dữ liệu voucher", "No voucher data"),
      href: "/admin/vouchers",
      tone: "default" as const,
    },
  ];

  return (
    <main className="admin-dashboard-page">
      <header className="admin-page-header">
        <div>
          <h1>{tx("Tổng quan quản trị", "Admin Overview")}</h1>
          {overview?.updatedAt && !loading && (
            <p className="admin-dashboard-updated">
              {tx("Cập nhật lúc", "Last updated at")}{" "}
              {formatTime(overview.updatedAt, locale)}
            </p>
          )}
        </div>
        <button
          className="admin-button secondary"
          disabled={loading}
          onClick={() => void loadOverview()}
          type="button"
        >
          {loading ? tx("Đang tải...", "Loading...") : tx("Làm mới", "Refresh")}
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
            {tx("Thử lại", "Retry")}
          </button>
        </div>
      )}

      <section
        aria-label={tx("Tài chính và dòng tiền", "Finance and cashflow")}
        className="admin-dashboard-section"
      >
        <div className="admin-dashboard-section-head">
          <h2>{tx("Tài chính & dòng tiền", "Finance & Cashflow")}</h2>
        </div>
        <div className="admin-dashboard-stats">
          {financeCards.map((card) => (
            <Link
              className={`admin-dashboard-stat admin-dashboard-stat-link tone-${card.tone}`}
              href={card.href}
              key={card.key}
            >
              <h3>{card.label}</h3>
              <p aria-live="polite" className="admin-dashboard-stat-value money">
                {loading ? tx("Đang tải...", "Loading...") : card.value}
              </p>
              <span className="admin-dashboard-stat-sub">
                {loading ? "—" : card.sub}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section
        aria-label={tx("Hệ sinh thái và vận hành", "Ecosystem and operations")}
        className="admin-dashboard-section"
      >
        <div className="admin-dashboard-section-head">
          <h2>{tx("Hệ sinh thái & vận hành", "Ecosystem & Operations")}</h2>
        </div>
        <div className="admin-dashboard-stats">
          {operationCards.map((card) => (
            <Link
              className={`admin-dashboard-stat admin-dashboard-stat-link tone-${card.tone}`}
              href={card.href}
              key={card.key}
            >
              <h3>{card.label}</h3>
              <p aria-live="polite" className="admin-dashboard-stat-value">
                {loading ? tx("Đang tải...", "Loading...") : card.value}
              </p>
              <span className="admin-dashboard-stat-sub">
                {loading ? "—" : card.sub}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section
        aria-label={tx("Việc cần xử lý ngay", "Needs immediate attention")}
        className="admin-dashboard-section"
      >
        <div className="admin-dashboard-section-head">
          <h2>{tx("Việc cần xử lý ngay", "Needs Immediate Attention")}</h2>
        </div>

        <div className="admin-dashboard-queues">
          <article className="admin-queue-card">
            <header className="admin-queue-header">
              <div className="admin-queue-title-group">
                <h3>{tx("Gian hàng chờ duyệt", "Pending Shops")}</h3>
                {!loading && overview && (
                  <span
                    className={`admin-queue-count ${
                      overview.pendingShops > 0 ? "is-alert" : ""
                    }`}
                  >
                    {formatCount(overview.pendingShops)}
                  </span>
                )}
              </div>
              <Link className="admin-queue-more" href="/admin/shops">
                {tx("Xem tất cả", "View all")}
              </Link>
            </header>

            {loading ? (
              <p className="admin-queue-empty">
                {tx("Đang tải danh sách gian hàng...", "Loading shops...")}
              </p>
            ) : !overview || overview.pendingShopItems.length === 0 ? (
              <p className="admin-queue-empty">
                {tx(
                  "Không có gian hàng nào đang chờ duyệt.",
                  "No shops awaiting approval.",
                )}
              </p>
            ) : (
              <ul className="admin-queue-list">
                {overview.pendingShopItems.map((shop) => (
                  <li className="admin-queue-item" key={shop.id}>
                    <div className="admin-queue-item-main">
                      <strong className="admin-queue-item-title">
                        {shop.name}
                      </strong>
                      <span className="admin-queue-item-meta">
                        {shop.email} · {formatDateLocale(shop.createdAt, locale)}
                      </span>
                    </div>
                    <Link
                      className="admin-queue-action"
                      href={`/admin/shops/${encodeURIComponent(shop.id)}`}
                    >
                      {tx("Xem & duyệt", "Review")}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </article>

          <article className="admin-queue-card">
            <header className="admin-queue-header">
              <div className="admin-queue-title-group">
                <h3>{tx("Khiếu nại đang chờ xử lý", "Pending Disputes")}</h3>
                {!loading && totalActionableDisputes !== null && (
                  <span
                    className={`admin-queue-count ${
                      totalActionableDisputes > 0 ? "is-danger" : ""
                    }`}
                  >
                    {formatCount(totalActionableDisputes)}
                  </span>
                )}
              </div>
              <Link className="admin-queue-more" href="/admin/disputes">
                {tx("Xem tất cả", "View all")}
              </Link>
            </header>

            {loading ? (
              <p className="admin-queue-empty">
                {tx("Đang tải danh sách khiếu nại...", "Loading disputes...")}
              </p>
            ) : !overview || overview.actionableDisputes === null ? (
              <p className="admin-queue-empty">
                {tx(
                  "Không thể tải dữ liệu khiếu nại lúc này.",
                  "Unable to load disputes right now.",
                )}
              </p>
            ) : overview.actionableDisputes.length === 0 ? (
              <p className="admin-queue-empty">
                {tx(
                  "Không có khiếu nại nào đang chờ xử lý.",
                  "No pending disputes.",
                )}
              </p>
            ) : (
              <ul className="admin-queue-list">
                {overview.actionableDisputes.map((dispute) => {
                  const statusMeta = getDisputeStatusMeta(dispute.status, tx);
                  const orderLabel = dispute.order?.shopName
                    ? `${dispute.order.shopName} (#${dispute.shopOrderId.slice(0, 8)})`
                    : `${tx("Đơn", "Order")} #${dispute.shopOrderId.slice(0, 8)}`;

                  return (
                    <li className="admin-queue-item" key={dispute.id}>
                      <div className="admin-queue-item-main">
                        <div className="admin-queue-item-top">
                          <strong className="admin-queue-item-title">
                            {orderLabel}
                          </strong>
                          <span
                            className={`admin-queue-badge tone-${statusMeta.tone}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                        <span className="admin-queue-item-meta">
                          {dispute.reason} ·{" "}
                          {formatDateLocale(dispute.createdAt, locale)}
                        </span>
                      </div>
                      <Link className="admin-queue-action" href="/admin/disputes">
                        {tx("Xử lý", "Resolve")}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </article>
        </div>
      </section>
    </main>
  );
}
