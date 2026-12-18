/*
 * Copyright (c) 2026 MyCompany LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  adminDeleteBanner,
  adminGetBanners,
  adminUpdateBanner,
} from "@/features/admin/admin-api";
import { BannerEditor } from "./banner-editor";
import type { Banner } from "@/features/admin/types";
import { AdminConfirmModal } from "@/components/admin-confirm-modal";
import { toast } from "@/lib/toast";

export default function AdminBannersPage() {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Modal / Form state
  const [editor, setEditor] = useState<{ banner: Banner | null } | null>(null);
  const [deleteBannerId, setDeleteBannerId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const loadBanners = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminGetBanners();
      setBanners(res.items || []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Không thể tải danh sách banner.";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    adminGetBanners()
      .then((res) => {
        if (!ignore) {
          setBanners(res.items || []);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!ignore) {
          const msg = err instanceof Error ? err.message : "Không thể tải danh sách banner.";
          setError(msg);
          toast.error(msg);
          setLoading(false);
        }
      });
    return () => {
      ignore = true;
    };
  }, []);

  const openCreateModal = () => setEditor({ banner: null });
  const openEditModal = (banner: Banner) => setEditor({ banner });

  const handleToggleStatus = async (banner: Banner) => {
    const nextStatus = banner.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    try {
      await adminUpdateBanner(banner.id, { status: nextStatus });
      setBanners((prev) =>
        prev.map((b) => (b.id === banner.id ? { ...b, status: nextStatus } : b)),
      );
      toast.success(
        `Đã chuyển trạng thái banner sang ${nextStatus === "ACTIVE" ? "Hoạt động" : "Tạm ẩn"}.`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Đổi trạng thái thất bại.");
    }
  };

  const handleDelete = (bannerId: string) => {
    setDeleteBannerId(bannerId);
  };

  const handleConfirmDelete = async () => {
    if (!deleteBannerId) return;
    setIsDeleting(true);
    try {
      await adminDeleteBanner(deleteBannerId);
      setBanners((prev) => prev.filter((b) => b.id !== deleteBannerId));
      setDeleteBannerId(null);
      toast.success("Đã xóa banner.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Xóa banner thất bại.");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="admin-content">
      {/* Header */}
      <div className="admin-header" style={{ marginBottom: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <h1 className="admin-title">Quản lý Banner</h1>
            <p className="admin-subtitle">
              Quản lý nội dung banner hiển thị trên trang chủ.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="admin-btn admin-btn-primary"
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            Thêm banner mới
          </button>
        </div>
      </div>

      {/* Alert Notices */}
      {error && (
        <div className="admin-error-panel" role="alert" style={{ marginBottom: 20 }}>
          <p>{error}</p>
        </div>
      )}

      {/* Banner Table */}
      <div className="admin-card">
        <div className="admin-card-header">
          <h2 className="admin-card-title">
            Danh sách banner đang có ({banners.length})
          </h2>
        </div>

        {loading ? (
          <div style={{ padding: 40, textAlign: "center", color: "var(--muted)" }}>
            Đang tải...
          </div>
        ) : banners.length === 0 ? (
          <div style={{ padding: 48, textAlign: "center" }}>
            <p style={{ color: "var(--muted)", marginBottom: 16 }}>Chưa có banner nào được tạo.</p>
            <button type="button" onClick={openCreateModal} className="admin-btn admin-btn-primary">
              Tạo banner đầu tiên
            </button>
          </div>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th style={{ width: 60 }}>Thứ tự</th>
                  <th style={{ width: 120 }}>Ảnh banner</th>
                  <th>Thông tin banner</th>
                  <th>Thẻ nổi (Floating Card)</th>
                  <th style={{ width: 110 }}>Trạng thái</th>
                  <th style={{ width: 140, textAlign: "right" }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {banners.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>
                        #{item.displayOrder}
                      </span>
                    </td>
                    <td>
                      <div
                        style={{
                          width: 100,
                          height: 56,
                          borderRadius: 6,
                          overflow: "hidden",
                          background: "#e2e8f0",
                          border: "1px solid var(--border)",
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          alt={item.title}
                          src={item.imageUrl}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      </div>
                    </td>
                    <td>
                      <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                        {item.badge && (
                          <span
                            style={{
                              fontSize: "14px",
                              fontWeight: 700,
                              color: "var(--brand)",
                              background: "rgba(15, 118, 110, 0.08)",
                              padding: "2px 6px",
                              borderRadius: 4,
                              width: "fit-content",
                            }}
                          >
                            {item.badge}
                          </span>
                        )}
                        <span style={{ fontWeight: 700, color: "var(--text)" }}>{item.title}</span>
                        {item.description && (
                          <span
                            style={{
                              fontSize: "14px",
                              color: "var(--muted)",
                              display: "-webkit-box",
                              WebkitLineClamp: 2,
                              WebkitBoxOrient: "vertical",
                              overflow: "hidden",
                            }}
                          >
                            {item.description}
                          </span>
                        )}
                        <div style={{ display: "flex", gap: 8, fontSize: "14px", color: "var(--brand)" }}>
                          <span>Nút: {item.linkText || "Khám phá"}</span>
                          <span>•</span>
                          <span>Đích: {item.linkUrl || "/products"}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      {item.floatingTitle ? (
                        <div style={{ fontSize: "14px" }}>
                          <span style={{ fontWeight: 600, display: "block" }}>{item.floatingTitle}</span>
                          <span style={{ fontSize: "14px", color: "var(--muted)" }}>{item.floatingSub}</span>
                          {item.floatingChip && (
                            <span
                              style={{
                                display: "inline-block",
                                fontSize: "14px",
                                background: "#f1f5f9",
                                padding: "1px 6px",
                                borderRadius: 4,
                                marginTop: 3,
                              }}
                            >
                              Tag: {item.floatingChip}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: "var(--muted)", fontSize: "14px" }}>Không có</span>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(item)}
                        title="Bấm để đổi trạng thái"
                        className={item.status === "ACTIVE" ? "admin-badge admin-badge-active" : "admin-badge admin-badge-inactive"}
                        style={{ cursor: "pointer", border: "none" }}
                      >
                        {item.status === "ACTIVE" ? "Hoạt động" : "Ẩn"}
                      </button>
                    </td>
                    <td style={{ textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="admin-btn admin-btn-secondary"
                          style={{ padding: "4px 8px", fontSize: "14px" }}
                        >
                          Sửa
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          className="admin-btn admin-btn-secondary"
                          style={{
                            padding: "4px 8px",
                            fontSize: "14px",
                            color: "#b91c1c",
                            borderColor: "rgba(185, 28, 28, 0.3)",
                          }}
                        >
                          Xóa
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Create / Edit */}
      {editor && (
        <BannerEditor
          banner={editor.banner}
          nextOrder={banners.length + 1}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            void loadBanners();
          }}
        />
      )}

      <AdminConfirmModal
        busy={isDeleting}
        busyLabel="Đang xóa..."
        confirmLabel="Xác nhận xóa"
        description="Bạn có chắc chắn muốn xóa banner này không? Hành động này không thể hoàn tác."
        onCancel={() => setDeleteBannerId(null)}
        onConfirm={() => void handleConfirmDelete()}
        open={Boolean(deleteBannerId)}
        title="Xóa banner"
        tone="danger"
      />
    </div>
  );
}
