"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  adminApproveShop,
  adminGetShops,
  adminRestoreShop,
  adminSuspendShop,
} from "@/features/admin/admin-api";
import type { AdminShop, PaginationMeta, ShopStatus } from "@/features/admin/types";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

type StatusFilter = ShopStatus | "ALL";
type TxFn = (vi: string, en: string) => string;

function getStatusLabel(status: ShopStatus, tx: TxFn) {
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
      return String(status);
  }
}

function formatDate(value: string, locale: "vi" | "en", tx: TxFn) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? tx("Không có dữ liệu", "No data")
    : date.toLocaleDateString(locale === "en" ? "en-US" : "vi-VN");
}

function csvCell(value: string | null | undefined) {
  return `"${String(value ?? "").replace(/\r?\n/g, " ").replace(/"/g, '""')}"`;
}

async function getAllShops(search: string, status: StatusFilter) {
  const first = await adminGetShops({
    page: 1,
    limit: 100,
    search: search || undefined,
    status: status === "ALL" ? undefined : status,
  });
  const pages = await Promise.all(
    Array.from({ length: Math.max(0, first.meta.totalPages - 1) }, (_, index) =>
      adminGetShops({
        page: index + 2,
        limit: first.meta.limit,
        search: search || undefined,
        status: status === "ALL" ? undefined : status,
      }),
    ),
  );
  return [first, ...pages].flatMap((response) => response.items);
}

export default function AdminShopsPage() {
  const { locale, tx } = useI18n();
  const [shops, setShops] = useState<AdminShop[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 1,
  });
  const [search, setSearch] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const statusFilters: Array<{ value: StatusFilter; label: string }> = [
    { value: "ALL", label: tx("Tất cả", "All") },
    { value: "ACTIVE", label: tx("Đang hoạt động", "Active") },
    { value: "PENDING", label: tx("Chờ duyệt", "Pending") },
    { value: "SUSPENDED", label: tx("Tạm dừng", "Suspended") },
    { value: "DELETED", label: tx("Đã xóa", "Deleted") },
  ];

  const loadShops = useCallback(async () => {
    try {
      const response = await adminGetShops({
        page: meta.page,
        limit: meta.limit,
        search: search || undefined,
        status: status === "ALL" ? undefined : status,
      });
      setError(null);
      setShops(response.items);
      setMeta(response.meta);
    } catch (cause) {
      setShops([]);
      const msg =
        cause instanceof Error
          ? cause.message
          : tx("Không thể tải gian hàng.", "Unable to load shops.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [meta.limit, meta.page, search, status, tx]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) {
        void loadShops();
      }
    });
    return () => {
      active = false;
    };
  }, [loadShops]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMeta((current) => ({ ...current, page: 1 }));
    setSearch(searchDraft.trim());
  };

  const handleStatusAction = async (shop: AdminShop) => {
    if (
      shop.status === "ACTIVE" &&
      !window.confirm(
        tx(`Tạm dừng "${shop.name}"?`, `Suspend "${shop.name}"?`),
      )
    ) {
      return;
    }
    if (
      (shop.status === "SUSPENDED" || shop.status === "DELETED") &&
      !window.confirm(
        tx(`Khôi phục "${shop.name}"?`, `Restore "${shop.name}"?`),
      )
    ) {
      return;
    }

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
        tx("Đã cập nhật trạng thái gian hàng.", "Shop status updated."),
      );
      await loadShops();
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : tx(
              "Không thể cập nhật trạng thái gian hàng.",
              "Unable to update shop status.",
            ),
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleExport = async () => {
    try {
      const rows = await getAllShops(search, status);
      const csv = [
        [
          tx("Mã gian hàng", "Shop ID"),
          tx("Tên", "Name"),
          "Email",
          tx("Điện thoại", "Phone"),
          tx("Chủ sở hữu", "Owner"),
          tx("Trạng thái", "Status"),
          tx("Ngày tạo", "Created At"),
        ],
        ...rows.map((shop) => [
          shop.id,
          shop.name,
          shop.email,
          shop.phoneNumber ?? "",
          shop.userId,
          getStatusLabel(shop.status, tx),
          formatDate(shop.createdAt, locale, tx),
        ]),
      ]
        .map((row) => row.map(csvCell).join(","))
        .join("\r\n");
      const url = URL.createObjectURL(
        new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = locale === "en" ? "shops.csv" : "gian-hang.csv";
      link.click();
      URL.revokeObjectURL(url);
      toast.success(
        tx(
          "Đã xuất danh sách gian hàng (CSV).",
          "Exported shops list (CSV).",
        ),
      );
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : tx(
              "Không thể tải danh sách để xuất báo cáo.",
              "Unable to load list for export.",
            ),
      );
    }
  };

  return (
    <main className="admin-data-page">
      <header className="admin-page-header">
        <div>
          <h1>{tx("Quản lý gian hàng", "Shop Management")}</h1>
        </div>
        <button
          className="admin-button secondary"
          onClick={() => void handleExport()}
          type="button"
        >
          {tx("Xuất CSV", "Export CSV")}
        </button>
      </header>

      {error && (
        <p className="admin-error-panel" role="alert">
          {error}
        </p>
      )}

      <section className="admin-data-card">
        <form className="admin-data-toolbar" onSubmit={handleSearch}>
          <label>
            <span>{tx("Tìm gian hàng", "Search shops")}</span>
            <input
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder={tx(
                "Tên, email hoặc mã gian hàng",
                "Name, email, or shop ID",
              )}
              value={searchDraft}
            />
          </label>
          <button className="admin-button primary" type="submit">
            {tx("Tìm kiếm", "Search")}
          </button>
          <label>
            <span>{tx("Trạng thái", "Status")}</span>
            <select
              onChange={(event) => {
                setMeta((current) => ({ ...current, page: 1 }));
                setStatus(event.target.value as StatusFilter);
              }}
              value={status}
            >
              {statusFilters.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </form>

        <div className="admin-table-scroll">
          <table className="admin-data-table">
            <thead>
              <tr>
                <th scope="col">{tx("Tên gian hàng", "Shop name")}</th>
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
                  <td colSpan={6}>{tx("Đang tải...", "Loading...")}</td>
                </tr>
              ) : shops.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    {tx("Không có gian hàng phù hợp.", "No matching shops.")}
                  </td>
                </tr>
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
                    <td>
                      <code>{shop.userId}</code>
                    </td>
                    <td>{formatDate(shop.createdAt, locale, tx)}</td>
                    <td>{getStatusLabel(shop.status, tx)}</td>
                    <td>
                      <div className="admin-row-actions">
                        <Link
                          href={`/admin/shops/${encodeURIComponent(shop.id)}`}
                        >
                          {tx("Chi tiết", "Details")}
                        </Link>
                        <button
                          disabled={savingId === shop.id}
                          onClick={() => void handleStatusAction(shop)}
                          type="button"
                        >
                          {savingId === shop.id
                            ? tx("Đang lưu...", "Saving...")
                            : shop.status === "PENDING"
                              ? tx("Duyệt", "Approve")
                              : shop.status === "ACTIVE"
                                ? tx("Tạm dừng", "Suspend")
                                : tx("Khôi phục", "Restore")}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <footer className="admin-pagination">
          <span>
            {meta.total === 0
              ? tx("0 gian hàng", "0 shops")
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
    </main>
  );
}
