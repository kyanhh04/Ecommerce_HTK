"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  adminApproveCategoryRequest,
  adminCreateCategory,
  adminGetCategories,
  adminGetCategoryRequests,
  adminRejectCategoryRequest,
  adminUpdateCategory,
} from "@/features/admin/admin-api";
import type {
  AdminCategory,
  AdminCategoryRequest,
} from "@/features/admin/types";
import { formatDateLocale } from "@/lib/format";
import { translateCategoryName, useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

type CategoryFilter = "ALL" | AdminCategory["status"];
type RequestFilter = "ALL" | AdminCategoryRequest["status"];

function getRequestStatusLabel(
  status: AdminCategoryRequest["status"],
  tx: (vi: string, en: string) => string,
): string {
  switch (status) {
    case "PENDING":
      return tx("Chờ duyệt", "Pending");
    case "APPROVED":
      return tx("Đã duyệt", "Approved");
    case "REJECTED":
      return tx("Đã từ chối", "Rejected");
  }
}

export default function AdminCategoriesPage() {
  const { locale, tx } = useI18n();
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [requests, setRequests] = useState<AdminCategoryRequest[]>([]);
  const [categoryName, setCategoryName] = useState("");
  const [filter, setFilter] = useState<CategoryFilter>("ALL");
  const [requestFilter, setRequestFilter] = useState<RequestFilter>("PENDING");
  const [noteByRequestId, setNoteByRequestId] = useState<Record<string, string>>(
    {},
  );
  const [busyRequestId, setBusyRequestId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [catData, reqData] = await Promise.all([
        adminGetCategories(),
        adminGetCategoryRequests().catch(() => []),
      ]);
      setLoadError(null);
      setCategories(catData);
      setRequests(reqData);
    } catch (cause) {
      const msg =
        cause instanceof Error
          ? cause.message
          : tx("Không thể tải danh mục.", "Unable to load categories.");
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [tx]);

  useEffect(() => {
    let active = true;
    Promise.all([
      adminGetCategories(),
      adminGetCategoryRequests().catch(() => []),
    ])
      .then(([catData, reqData]) => {
        if (!active) return;
        setLoadError(null);
        setCategories(catData);
        setRequests(reqData);
      })
      .catch((cause) => {
        if (!active) return;
        const msg =
          cause instanceof Error
            ? cause.message
            : tx("Không thể tải danh mục.", "Unable to load categories.");
        setLoadError(msg);
        toast.error(msg);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tx]);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = categoryName.trim();
    if (!name) {
      toast.error(
        tx("Vui lòng nhập tên danh mục.", "Please enter a category name."),
      );
      return;
    }

    setSaving(true);
    try {
      await adminCreateCategory({ name, status: "ACTIVE" });
      setCategoryName("");
      toast.success(tx("Đã tạo danh mục mới.", "New category created."));
      await loadData();
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : tx("Không thể tạo danh mục.", "Failed to create category."),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (category: AdminCategory) => {
    const status = category.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setSaving(true);
    try {
      const updated = await adminUpdateCategory(category.categoryId, {
        status,
      });
      setCategories((current) =>
        current.map((item) =>
          item.categoryId === updated.categoryId ? updated : item,
        ),
      );
      toast.success(
        status === "ACTIVE"
          ? tx("Đã kích hoạt danh mục.", "Category activated.")
          : tx("Đã tạm ngưng danh mục.", "Category paused."),
      );
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : tx("Không thể cập nhật danh mục.", "Failed to update category."),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleApproveRequest = async (req: AdminCategoryRequest) => {
    setBusyRequestId(req.requestId);
    try {
      const note = noteByRequestId[req.requestId]?.trim();
      await adminApproveCategoryRequest(req.requestId, {
        adminNote: note || undefined,
      });
      toast.success(
        tx(
          `Đã duyệt và tạo danh mục "${req.proposedName}".`,
          `Approved and created category "${req.proposedName}".`,
        ),
      );
      await loadData();
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : tx(
              "Không thể duyệt đề xuất danh mục.",
              "Failed to approve category request.",
            ),
      );
    } finally {
      setBusyRequestId(null);
    }
  };

  const handleRejectRequest = async (req: AdminCategoryRequest) => {
    setBusyRequestId(req.requestId);
    try {
      const note = noteByRequestId[req.requestId]?.trim();
      await adminRejectCategoryRequest(req.requestId, {
        adminNote: note || undefined,
      });
      toast.success(
        tx(
          `Đã từ chối đề xuất "${req.proposedName}".`,
          `Rejected proposal "${req.proposedName}".`,
        ),
      );
      await loadData();
    } catch (cause) {
      toast.error(
        cause instanceof Error
          ? cause.message
          : tx(
              "Không thể từ chối đề xuất danh mục.",
              "Failed to reject category request.",
            ),
      );
    } finally {
      setBusyRequestId(null);
    }
  };

  const visibleCategories = categories.filter(
    (category) => filter === "ALL" || category.status === filter,
  );
  const visibleRequests = requests.filter(
    (item) => requestFilter === "ALL" || item.status === requestFilter,
  );
  const requestBadgeLabel =
    requestFilter === "ALL"
      ? tx("yêu cầu", "proposals")
      : requestFilter === "APPROVED"
        ? tx("đã duyệt", "approved")
        : requestFilter === "REJECTED"
          ? tx("đã từ chối", "rejected")
          : tx("chờ duyệt", "pending");

  return (
    <main className="admin-data-page">
      <header className="admin-page-header">
        <div>
          <h1 className="admin-title">
            {tx("Danh mục sản phẩm", "Product Categories")}
          </h1>
        </div>
      </header>

      {loadError && (
        <div className="admin-error-panel" role="alert">
          <p>{loadError}</p>
          <button
            className="admin-button secondary"
            onClick={() => void loadData()}
            type="button"
          >
            {tx("Thử tải lại", "Retry")}
          </button>
        </div>
      )}

      <form className="admin-category-create-form" onSubmit={handleCreate}>
        <label>
          <span>{tx("Tên danh mục mới", "New category name")}</span>
          <input
            className="admin-data-input"
            maxLength={120}
            onChange={(event) => setCategoryName(event.target.value)}
            placeholder={tx("Nhập tên danh mục...", "Enter category name...")}
            value={categoryName}
          />
        </label>
        <button
          className="admin-button primary"
          disabled={saving || !categoryName.trim()}
          type="submit"
        >
          {saving
            ? tx("Đang lưu...", "Saving...")
            : tx("Thêm danh mục", "Add Category")}
        </button>
      </form>

      <section
        aria-label={tx(
          "Đề xuất danh mục từ gian hàng",
          "Shop category proposals",
        )}
        className="admin-data-card"
      >
        <div className="admin-section-heading">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h2 className="admin-card-title">
              {tx("Đề xuất từ gian hàng", "Shop Proposals")}
            </h2>
            <span
              className={`admin-queue-count ${requestFilter === "PENDING" && visibleRequests.length > 0 ? "is-alert" : ""}`}
            >
              {visibleRequests.length} {requestBadgeLabel}
            </span>
          </div>
          <label>
            <span className="admin-sr-only">
              {tx("Lọc trạng thái đề xuất", "Filter proposal status")}
            </span>
            <select
              className="admin-data-input"
              onChange={(event) =>
                setRequestFilter(event.target.value as RequestFilter)
              }
              value={requestFilter}
            >
              <option value="PENDING">{tx("Chờ duyệt", "Pending")}</option>
              <option value="ALL">{tx("Tất cả", "All")}</option>
              <option value="APPROVED">{tx("Đã duyệt", "Approved")}</option>
              <option value="REJECTED">{tx("Đã từ chối", "Rejected")}</option>
            </select>
          </label>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-data-table">
            <thead>
              <tr>
                <th scope="col">{tx("Tên đề xuất", "Proposed Name")}</th>
                <th scope="col">{tx("Gian hàng & lý do", "Shop & Reason")}</th>
                <th scope="col">{tx("Ngày gửi", "Submitted")}</th>
                <th scope="col">{tx("Trạng thái", "Status")}</th>
                <th scope="col">{tx("Xử lý", "Action")}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5}>
                    {tx("Đang tải đề xuất...", "Loading proposals...")}
                  </td>
                </tr>
              ) : visibleRequests.length === 0 ? (
                <tr>
                  <td colSpan={5}>
                    {tx(
                      "Không có đề xuất danh mục phù hợp.",
                      "No matching category proposals.",
                    )}
                  </td>
                </tr>
              ) : (
                visibleRequests.map((req) => {
                  const isBusy = busyRequestId === req.requestId;
                  return (
                    <tr key={req.requestId}>
                      <td>
                        <strong>{req.proposedName}</strong>
                      </td>
                      <td>
                        <div style={{ display: "grid", gap: 4 }}>
                          <code style={{ fontSize: 12 }}>{req.shopId}</code>
                          <span>
                            {req.reason ||
                              tx("Không có lý do kèm theo", "No reason provided")}
                          </span>
                          {req.adminNote && req.status !== "PENDING" && (
                            <small style={{ color: "#64748b" }}>
                              {tx("Ghi chú Admin:", "Admin note:")}{" "}
                              {req.adminNote}
                            </small>
                          )}
                        </div>
                      </td>
                      <td>{formatDateLocale(req.createdAt, locale)}</td>
                      <td>{getRequestStatusLabel(req.status, tx)}</td>
                      <td>
                        {req.status === "PENDING" ? (
                          <div style={{ display: "grid", gap: 8, minWidth: 200 }}>
                            <input
                              aria-label={`${tx("Ghi chú cho đề xuất", "Note for proposal")} ${req.proposedName}`}
                              className="admin-data-input"
                              maxLength={200}
                              onChange={(event) =>
                                setNoteByRequestId((prev) => ({
                                  ...prev,
                                  [req.requestId]: event.target.value,
                                }))
                              }
                              placeholder={tx(
                                "Ghi chú cho shop (tùy chọn)",
                                "Note for shop (optional)",
                              )}
                              value={noteByRequestId[req.requestId] ?? ""}
                            />
                            <div style={{ display: "flex", gap: 8 }}>
                              <button
                                className="admin-button primary"
                                disabled={isBusy}
                                onClick={() => void handleApproveRequest(req)}
                                type="button"
                              >
                                {isBusy
                                  ? tx("Đang xử lý...", "Processing...")
                                  : tx("Duyệt & tạo", "Approve & Create")}
                              </button>
                              <button
                                className="admin-button secondary"
                                disabled={isBusy}
                                onClick={() => void handleRejectRequest(req)}
                                type="button"
                              >
                                {tx("Từ chối", "Reject")}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <span>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section
        aria-label={tx("Danh sách danh mục", "Category list")}
        className="admin-data-card"
      >
        <div className="admin-section-heading">
          <h2 className="admin-card-title">
            {tx("Danh mục", "Categories")} ({categories.length})
          </h2>
          <label>
            <span className="admin-sr-only">
              {tx("Lọc trạng thái", "Filter status")}
            </span>
            <select
              className="admin-data-input"
              onChange={(event) =>
                setFilter(event.target.value as CategoryFilter)
              }
              value={filter}
            >
              <option value="ALL">{tx("Tất cả", "All")}</option>
              <option value="ACTIVE">{tx("Đang hoạt động", "Active")}</option>
              <option value="INACTIVE">
                {tx("Đang tạm ngưng", "Inactive")}
              </option>
            </select>
          </label>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-data-table">
            <thead>
              <tr>
                <th scope="col">{tx("Tên danh mục", "Category Name")}</th>
                <th scope="col">{tx("Mã", "ID")}</th>
                <th scope="col">{tx("Trạng thái", "Status")}</th>
                <th scope="col">{tx("Thao tác", "Action")}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4}>
                    {tx("Đang tải danh mục...", "Loading categories...")}
                  </td>
                </tr>
              ) : visibleCategories.length === 0 ? (
                <tr>
                  <td colSpan={4}>
                    {tx("Không có danh mục phù hợp.", "No matching categories.")}
                  </td>
                </tr>
              ) : (
                visibleCategories.map((category) => (
                  <tr key={category.categoryId}>
                    <td>{translateCategoryName(category.name, locale)}</td>
                    <td>
                      <code>{category.categoryId}</code>
                    </td>
                    <td>
                      {category.status === "ACTIVE"
                        ? tx("Đang hoạt động", "Active")
                        : tx("Đang tạm ngưng", "Inactive")}
                    </td>
                    <td>
                      <button
                        className="admin-button secondary"
                        disabled={saving}
                        onClick={() => void handleStatusChange(category)}
                        type="button"
                      >
                        {category.status === "ACTIVE"
                          ? tx("Tạm ngưng", "Pause")
                          : tx("Kích hoạt", "Activate")}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
