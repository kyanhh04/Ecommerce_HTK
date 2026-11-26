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

type StatusFilter = ShopStatus | "ALL";

const STATUS_FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: "ALL", label: "Tất cả" },
  { value: "ACTIVE", label: "Đang hoạt động" },
  { value: "PENDING", label: "Chờ duyệt" },
  { value: "SUSPENDED", label: "Tạm dừng" },
  { value: "DELETED", label: "Đã xóa" },
];

function getStatusLabel(status: ShopStatus) {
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

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Không có dữ liệu"
    : date.toLocaleDateString("vi-VN");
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
  const [notice, setNotice] = useState<string | null>(null);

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
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể tải gian hàng.",
      );
    } finally {
      setLoading(false);
    }
  }, [meta.limit, meta.page, search, status]);

  useEffect(() => {
    // Load server data; state updates happen after the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadShops();
  }, [loadShops]);

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMeta((current) => ({ ...current, page: 1 }));
    setSearch(searchDraft.trim());
  };

  const handleStatusAction = async (shop: AdminShop) => {
    if (shop.status === "ACTIVE" && !window.confirm(`Tạm dừng "${shop.name}"?`)) {
      return;
    }
    if (
      (shop.status === "SUSPENDED" || shop.status === "DELETED") &&
      !window.confirm(`Khôi phục "${shop.name}"?`)
    ) {
      return;
    }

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
      setNotice("Đã cập nhật trạng thái.");
      await loadShops();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể cập nhật trạng thái gian hàng.",
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleExport = async () => {
    setError(null);
    try {
      const rows = await getAllShops(search, status);
      const csv = [
        ["Mã gian hàng", "Tên", "Email", "Điện thoại", "Chủ sở hữu", "Trạng thái", "Ngày tạo"],
        ...rows.map((shop) => [
          shop.id,
          shop.name,
          shop.email,
          shop.phoneNumber ?? "",
          shop.userId,
          getStatusLabel(shop.status),
          formatDate(shop.createdAt),
        ]),
      ]
        .map((row) => row.map(csvCell).join(","))
        .join("\r\n");
      const url = URL.createObjectURL(
        new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "gian-hang.csv";
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể tải danh sách để xuất báo cáo.",
      );
    }
  };

  return (
    <main className="admin-data-page">
      <header className="admin-page-header">
        <div>
          <h1>Quản lý gian hàng</h1>
        </div>
        <button
          className="admin-button secondary"
          onClick={() => void handleExport()}
          type="button"
        >
          Xuất CSV
        </button>
      </header>

      {error && <p className="admin-error-panel" role="alert">{error}</p>}
      {notice && <p className="admin-success-panel" role="status">{notice}</p>}

      <section className="admin-data-card">
        <form className="admin-data-toolbar" onSubmit={handleSearch}>
          <label>
            <span>Tìm gian hàng</span>
            <input
              onChange={(event) => setSearchDraft(event.target.value)}
              placeholder="Tên, email hoặc mã gian hàng"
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
              {STATUS_FILTERS.map((item) => (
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
                <th scope="col">Tên gian hàng</th>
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
                    <td>{getStatusLabel(shop.status)}</td>
                    <td>
                      <div className="admin-row-actions">
                        <Link href={`/admin/shops/${encodeURIComponent(shop.id)}`}>
                          Chi tiết
                        </Link>
                        <button
                          disabled={savingId === shop.id}
                          onClick={() => void handleStatusAction(shop)}
                          type="button"
                        >
                          {savingId === shop.id
                            ? "Đang lưu..."
                            : shop.status === "PENDING"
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
          </table>
        </div>

        <footer className="admin-pagination">
          <span>
            {meta.total === 0
              ? "0 gian hàng"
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
