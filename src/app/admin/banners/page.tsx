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

import React, { useEffect, useState, useTransition, useCallback } from "react";
import {
  adminCreateBanner,
  adminDeleteBanner,
  adminGetBanners,
  adminUpdateBanner,
  adminUploadMedia,
} from "@/features/admin/admin-api";
import type { AdminBannerInput, Banner } from "@/features/admin/types";
import { AdminConfirmModal } from "@/components/admin-confirm-modal";
import { toast } from "@/lib/toast";

export default function AdminBannersPage() {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Modal / Form state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingBanner, setEditingBanner] = useState<Banner | null>(null);
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isPending, startTransition] = useTransition();
  const [deleteBannerId, setDeleteBannerId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Form inputs
  const [title, setTitle] = useState<string>("");
  const [description, setDescription] = useState<string>("");
  const [badge, setBadge] = useState<string>("");
  const [linkUrl, setLinkUrl] = useState<string>("");
  const [linkText, setLinkText] = useState<string>("");
  const [verifyText, setVerifyText] = useState<string>("");
  const [imageUrl, setImageUrl] = useState<string>("");
  const [imageAlt, setImageAlt] = useState<string>("");
  const [floatingTitle, setFloatingTitle] = useState<string>("");
  const [floatingSub, setFloatingSub] = useState<string>("");
  const [floatingChip, setFloatingChip] = useState<string>("");
  const [floatingLink, setFloatingLink] = useState<string>("");
  const [displayOrder, setDisplayOrder] = useState<number>(1);
  const [status, setStatus] = useState<"ACTIVE" | "INACTIVE">("ACTIVE");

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

  const openCreateModal = () => {
    setEditingBanner(null);
    setTitle("");
    setDescription("");
    setBadge("");
    setLinkUrl("");
    setLinkText("");
    setVerifyText("");
    setImageUrl("");
    setImageAlt("");
    setFloatingTitle("");
    setFloatingSub("");
    setFloatingChip("");
    setFloatingLink("");
    setDisplayOrder(banners.length + 1);
    setStatus("ACTIVE");
    setIsModalOpen(true);
  };

  const openEditModal = (b: Banner) => {
    setEditingBanner(b);
    setTitle(b.title || "");
    setDescription(b.description || "");
    setBadge(b.badge || "");
    setLinkUrl(b.linkUrl || "");
    setLinkText(b.linkText || "");
    setVerifyText(b.verifyText || "");
    setImageUrl(b.imageUrl || "");
    setImageAlt(b.imageAlt || "");
    setFloatingTitle(b.floatingTitle || "");
    setFloatingSub(b.floatingSub || "");
    setFloatingChip(b.floatingChip || "");
    setFloatingLink(b.floatingLink || "");
    setDisplayOrder(b.displayOrder ?? 0);
    setStatus(b.status || "ACTIVE");
    setIsModalOpen(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const uploadedUrl = await adminUploadMedia(file);
      setImageUrl(uploadedUrl);
      toast.success("Tải ảnh thành công.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Tải ảnh lên thất bại.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Vui lòng nhập tiêu đề banner.");
      return;
    }
    if (!imageUrl.trim()) {
      toast.error("Vui lòng tải lên hoặc nhập URL ảnh banner.");
      return;
    }

    startTransition(async () => {
      try {
        const payload: AdminBannerInput = {
          title: title.trim(),
          description: description.trim() || undefined,
          badge: badge.trim() || undefined,
          linkUrl: linkUrl.trim() || undefined,
          linkText: linkText.trim() || undefined,
          verifyText: verifyText.trim() || undefined,
          imageUrl: imageUrl.trim(),
          imageAlt: imageAlt.trim() || undefined,
          floatingTitle: floatingTitle.trim() || undefined,
          floatingSub: floatingSub.trim() || undefined,
          floatingChip: floatingChip.trim() || undefined,
          floatingLink: floatingLink.trim() || undefined,
          displayOrder: Number(displayOrder) || 0,
          status,
        };

        if (editingBanner) {
          await adminUpdateBanner(editingBanner.id, payload);
          toast.success("Đã cập nhật banner.");
        } else {
          await adminCreateBanner(payload);
          toast.success("Đã tạo banner mới.");
        }

        setIsModalOpen(false);
        await loadBanners();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Lưu banner thất bại.");
      }
    });
  };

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
      {isModalOpen && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.65)",
            backdropFilter: "blur(4px)",
            zIndex: 1000,
            display: "grid",
            placeItems: "center",
            padding: 20,
            overflowY: "auto",
          }}
        >
          <div
            className="admin-card"
            style={{
              width: "100%",
              maxWidth: 820,
              maxHeight: "92vh",
              overflowY: "auto",
              margin: "auto",
              boxShadow: "0 20px 40px rgba(0, 0, 0, 0.25)",
            }}
          >
            <div className="admin-card-header">
              <h2 className="admin-card-title">
                {editingBanner ? "Chỉnh sửa banner" : "Tạo banner mới"}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="admin-btn admin-btn-secondary"
                style={{ padding: "4px 10px", fontSize: "14px" }}
              >
                Đóng
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ padding: 24, display: "flex", flexDirection: "column", gap: 18 }}>
              {/* Form Grid */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
                {/* Left Column: Text & CTA */}
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <h3 style={{ fontSize: "0.95rem", fontWeight: 700, margin: 0, color: "var(--brand)" }}>
                    1. Nội dung bên trái (Tiêu đề &amp; Nút bấm)
                  </h3>

                  <div>
                    <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 5 }}>
                      Tiêu đề chính (Title) *
                    </label>
                    <input
                      type="text"
                      className="admin-input"
                      style={{ width: "100%" }}
                      placeholder="Không gian mua sắm đa người bán tin cậy"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 5 }}>
                      Tag huy hiệu (Badge bên trên tiêu đề)
                    </label>
                    <input
                      type="text"
                      className="admin-input"
                      style={{ width: "100%" }}
                      placeholder="Bảo vệ quyền lợi người mua tối đa"
                      value={badge}
                      onChange={(e) => setBadge(e.target.value)}
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 5 }}>
                      Mô tả ngắn (Description)
                    </label>
                    <textarea
                      className="admin-input"
                      style={{ width: "100%", height: 80, resize: "vertical" }}
                      placeholder="Giao hàng COD tận nơi - Cho phép kiểm tra hàng trước khi thanh toán..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                    />
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                      <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 5 }}>
                        Tên nút hành động
                      </label>
                      <input
                        type="text"
                        className="admin-input"
                        style={{ width: "100%" }}
                        placeholder="Khám phá ngay →"
                        value={linkText}
                        onChange={(e) => setLinkText(e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 5 }}>
                        Đường dẫn nút (Link URL)
                      </label>
                      <input
                        type="text"
                        className="admin-input"
                        style={{ width: "100%" }}
                        placeholder="/products"
                        value={linkUrl}
                        onChange={(e) => setLinkUrl(e.target.value)}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 5 }}>
                      Ghi chú xác thực cạnh nút
                    </label>
                    <input
                      type="text"
                      className="admin-input"
                      style={{ width: "100%" }}
                      placeholder="Đã kiểm duyệt hơn 1.200 nhà bán"
                      value={verifyText}
                      onChange={(e) => setVerifyText(e.target.value)}
                    />
                  </div>
                </div>

                {/* Right Column: Image & Floating Card */}
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <h3 style={{ fontSize: "0.95rem", fontWeight: 700, margin: 0, color: "var(--brand)" }}>
                    2. Hình ảnh &amp; Thẻ nổi bên phải (Hero Card)
                  </h3>

                  <div>
                    <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 5 }}>
                      Ảnh banner * (Tải lên hoặc nhập link)
                    </label>
                    <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                      <input
                        type="text"
                        className="admin-input"
                        style={{ flex: 1 }}
                        placeholder="/images/hero-collection.jpg hoặc http://..."
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        required
                      />
                      <label
                        className="admin-btn admin-btn-secondary"
                        style={{
                          cursor: isUploading ? "not-allowed" : "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {isUploading ? "Đang tải..." : "Tải ảnh"}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleFileUpload}
                          disabled={isUploading}
                          style={{ display: "none" }}
                        />
                      </label>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 5 }}>
                      Tiêu đề thẻ nổi (Floating Title)
                    </label>
                    <input
                      type="text"
                      className="admin-input"
                      style={{ width: "100%" }}
                      placeholder="Bộ sưu tập Gốm mộc & Nông sản"
                      value={floatingTitle}
                      onChange={(e) => setFloatingTitle(e.target.value)}
                    />
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 5 }}>
                      Mô tả thẻ nổi (Floating Subtitle)
                    </label>
                    <input
                      type="text"
                      className="admin-input"
                      style={{ width: "100%" }}
                      placeholder="Gian hàng tuyển chọn trong tháng này"
                      value={floatingSub}
                      onChange={(e) => setFloatingSub(e.target.value)}
                    />
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                      <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 5 }}>
                        Tag chip (Floating Chip)
                      </label>
                      <input
                        type="text"
                        className="admin-input"
                        style={{ width: "100%" }}
                        placeholder="Xu hướng"
                        value={floatingChip}
                        onChange={(e) => setFloatingChip(e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 5 }}>
                        Link thẻ nổi (Floating Link)
                      </label>
                      <input
                        type="text"
                        className="admin-input"
                        style={{ width: "100%" }}
                        placeholder="/products?search=Gốm"
                        value={floatingLink}
                        onChange={(e) => setFloatingLink(e.target.value)}
                      />
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                    <div>
                      <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 5 }}>
                        Thứ tự hiển thị (Order)
                      </label>
                      <input
                        type="number"
                        min="0"
                        className="admin-input"
                        style={{ width: "100%" }}
                        value={displayOrder}
                        onChange={(e) => setDisplayOrder(Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 5 }}>
                        Trạng thái hiển thị
                      </label>
                      <select
                        className="admin-select"
                        style={{ width: "100%" }}
                        value={status}
                        onChange={(e) => setStatus(e.target.value as "ACTIVE" | "INACTIVE")}
                      >
                        <option value="ACTIVE">Hoạt động (Hiển thị)</option>
                        <option value="INACTIVE">Tạm ẩn</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Live Preview Box */}
              <div style={{ borderTop: "1px solid var(--border)", paddingTop: 16 }}>
                <span style={{ fontSize: "14px", fontWeight: 700, color: "var(--muted)", display: "block", marginBottom: 10 }}>
                  Xem trước giao diện banner
                </span>
                <div
                  style={{
                    background: "linear-gradient(135deg, #f0fdf4 0%, #e6f7ec 100%)",
                    border: "1px solid rgba(15, 118, 110, 0.15)",
                    borderRadius: 16,
                    padding: 24,
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 24,
                    flexWrap: "wrap",
                  }}
                >
                  <div style={{ flex: 1, minWidth: 260 }}>
                    {badge && (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: "14px",
                          fontWeight: 700,
                          color: "var(--brand-primary, #0f766e)",
                          background: "#ffffff",
                          padding: "3px 10px",
                          borderRadius: 9999,
                          boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                          marginBottom: 10,
                        }}
                      >
                        {badge}
                      </span>
                    )}
                    <h3 style={{ fontSize: "1.3rem", fontWeight: 800, margin: "0 0 8px", color: "var(--text-primary, #0f172a)" }}>
                      {title || "Nhập tiêu đề banner"}
                    </h3>
                    <p style={{ fontSize: "14px", color: "var(--text-secondary, #475569)", margin: "0 0 14px", lineHeight: 1.5 }}>
                      {description || "Mô tả ngắn của banner..."}
                    </p>
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      <span
                        style={{
                          background: "var(--brand-primary, #0f766e)",
                          color: "#ffffff",
                          padding: "8px 16px",
                          borderRadius: 8,
                          fontSize: "14px",
                          fontWeight: 600,
                        }}
                      >
                        {linkText || "Khám phá ngay →"}
                      </span>
                      {verifyText && (
                        <span style={{ fontSize: "14px", color: "var(--text-secondary, #64748b)" }}>
                          {verifyText}
                        </span>
                      )}
                    </div>
                  </div>

                  <div style={{ position: "relative", width: 260, height: 160, borderRadius: 12, overflow: "hidden", background: "#cbd5e1" }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      alt={title}
                      src={imageUrl || "/images/hero-collection.jpg"}
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                    {floatingTitle && (
                      <div
                        style={{
                          position: "absolute",
                          bottom: 10,
                          left: 10,
                          right: 10,
                          background: "rgba(255, 255, 255, 0.95)",
                          backdropFilter: "blur(4px)",
                          borderRadius: 8,
                          padding: "6px 10px",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          boxShadow: "0 2px 8px rgba(0,0,0,0.12)",
                        }}
                      >
                        <div>
                          <div style={{ fontSize: "14px", fontWeight: 700, color: "#0f172a" }}>{floatingTitle}</div>
                          <div style={{ fontSize: "14px", color: "#64748b" }}>{floatingSub}</div>
                        </div>
                        {floatingChip && (
                          <span style={{ fontSize: "14px", fontWeight: 700, color: "#0f766e", background: "#ccfbf1", padding: "2px 6px", borderRadius: 4 }}>
                            {floatingChip}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Form Action Buttons */}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, borderTop: "1px solid var(--border)", paddingTop: 16 }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="admin-btn admin-btn-secondary"
                  disabled={isPending}
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  className="admin-btn admin-btn-primary"
                  disabled={isPending || isUploading}
                >
                  {isPending ? "Đang lưu..." : editingBanner ? "Lưu thay đổi" : "Tạo banner mới"}
                </button>
              </div>
            </form>
          </div>
        </div>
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
