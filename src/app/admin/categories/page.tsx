"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  adminCreateCategory,
  adminGetCategories,
  adminUpdateCategory,
} from "@/features/admin/admin-api";
import type { AdminCategory } from "@/features/admin/types";

type CategoryFilter = "ALL" | AdminCategory["status"];

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [categoryName, setCategoryName] = useState("");
  const [filter, setFilter] = useState<CategoryFilter>("ALL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadCategories = useCallback(async () => {
    try {
      const data = await adminGetCategories();
      setError(null);
      setCategories(data);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể tải danh mục.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Load server data; state updates happen after the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadCategories();
  }, [loadCategories]);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = categoryName.trim();
    if (!name) {
      setError("Vui lòng nhập tên danh mục.");
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await adminCreateCategory({ name, status: "ACTIVE" });
      setCategoryName("");
      setNotice("Đã tạo danh mục.");
      await loadCategories();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không thể tạo danh mục.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (category: AdminCategory) => {
    const status = category.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const updated = await adminUpdateCategory(category.categoryId, {
        status,
      });
      setCategories((current) =>
        current.map((item) =>
          item.categoryId === updated.categoryId ? updated : item,
        ),
      );
      setNotice(
        status === "ACTIVE"
          ? "Đã kích hoạt danh mục."
          : "Đã tạm ngưng danh mục.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể cập nhật danh mục.",
      );
    } finally {
      setSaving(false);
    }
  };

  const visibleCategories = categories.filter(
    (category) => filter === "ALL" || category.status === filter,
  );

  return (
    <main className="admin-data-page">
      <header className="admin-page-header">
        <div>
          <h1 className="admin-title">Danh mục sản phẩm</h1>
        </div>
      </header>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
          <button
            className="admin-button secondary"
            onClick={() => void loadCategories()}
            type="button"
          >
            Thử tải lại
          </button>
        </div>
      )}
      {notice && (
        <p aria-live="polite" className="admin-success-panel">
          {notice}
        </p>
      )}

      <form className="admin-category-create-form" onSubmit={handleCreate}>
        <label>
          <span>Tên danh mục mới</span>
          <input
            className="admin-data-input"
            maxLength={120}
            onChange={(event) => setCategoryName(event.target.value)}
            value={categoryName}
          />
        </label>
        <button
          className="admin-button primary"
          disabled={saving || !categoryName.trim()}
          type="submit"
        >
          {saving ? "Đang lưu..." : "Thêm danh mục"}
        </button>
      </form>

      <section aria-label="Danh sách danh mục" className="admin-data-card">
        <div className="admin-section-heading">
          <h2 className="admin-card-title">
            Danh mục ({categories.length})
          </h2>
          <label>
            <span className="admin-sr-only">Lọc trạng thái</span>
            <select
              className="admin-data-input"
              onChange={(event) =>
                setFilter(event.target.value as CategoryFilter)
              }
              value={filter}
            >
              <option value="ALL">Tất cả</option>
              <option value="ACTIVE">Đang hoạt động</option>
              <option value="INACTIVE">Đang tạm ngưng</option>
            </select>
          </label>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-data-table">
            <thead>
              <tr>
                <th scope="col">Tên danh mục</th>
                <th scope="col">Mã</th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4}>Đang tải danh mục...</td>
                </tr>
              ) : visibleCategories.length === 0 ? (
                <tr>
                  <td colSpan={4}>Không có danh mục phù hợp.</td>
                </tr>
              ) : (
                visibleCategories.map((category) => (
                  <tr key={category.categoryId}>
                    <td>{category.name}</td>
                    <td>
                      <code>{category.categoryId}</code>
                    </td>
                    <td>
                      {category.status === "ACTIVE"
                        ? "Đang hoạt động"
                        : "Đang tạm ngưng"}
                    </td>
                    <td>
                      <button
                        className="admin-button secondary"
                        disabled={saving}
                        onClick={() => void handleStatusChange(category)}
                        type="button"
                      >
                        {category.status === "ACTIVE"
                          ? "Tạm ngưng"
                          : "Kích hoạt"}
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
