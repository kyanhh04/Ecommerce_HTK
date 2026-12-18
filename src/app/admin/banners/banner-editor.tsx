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

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  adminCreateBanner,
  adminUpdateBanner,
  adminUploadMedia,
} from "@/features/admin/admin-api";
import type { AdminBannerInput, Banner } from "@/features/admin/types";
import { formatVnd } from "@/lib/format";
import { toast } from "@/lib/toast";
import styles from "./banner-editor.module.css";

interface EditorProps {
  banner: Banner | null;
  nextOrder: number;
  onClose: () => void;
  onSaved: () => void;
}

const sections = ["Nội dung", "Hình ảnh", "Bổ sung"] as const;
type Section = (typeof sections)[number];
type TextKey = Exclude<keyof AdminBannerInput, "displayOrder" | "status">;

function BannerImage({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className={styles.placeholder}>
        {failed ? "Không tải được ảnh. Kiểm tra lại đường dẫn." : "Chưa chọn ảnh banner"}
      </span>
    );
  }
  return <Image unoptimized fill src={src} alt={alt} onError={() => setFailed(true)} />;
}

export function BannerEditor({ banner, nextOrder, onClose, onSaved }: EditorProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLElement>(null);
  const [section, setSection] = useState<Section>("Nội dung");
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 680px)").matches);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [attempted, setAttempted] = useState(false);

  // Form inputs
  const [draft, setDraft] = useState<AdminBannerInput>(() => ({
    title: banner?.title ?? "",
    badge: banner?.badge,
    description: banner?.description,
    linkText: banner?.linkText,
    linkUrl: banner?.linkUrl,
    imageUrl: banner?.imageUrl ?? "",
    imageAlt: banner?.imageAlt,
    verifyText: banner?.verifyText,
    floatingTitle: banner?.floatingTitle,
    floatingSub: banner?.floatingSub,
    floatingLink: banner?.floatingLink,
    floatingChip: banner?.floatingChip,
    displayOrder: banner?.displayOrder ?? nextOrder,
    status: banner?.status ?? "ACTIVE",
  }));

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    node.showModal();
    return () => node.close();
  }, []);

  const busy = saving || uploading;
  const product = banner?.featuredProduct;
  const image = (mobile && banner?.mobileImageUrl) || draft.imageUrl.trim();
  const update = (values: Partial<AdminBannerInput>) => {
    setDraft((current) => ({ ...current, ...values }));
    setError("");
  };

  const handleFileUpload = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      update({ imageUrl: await adminUploadMedia(file) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Tải ảnh lên thất bại.");
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setAttempted(true);
    const invalid = !draft.title.trim() ? "title" : !draft.imageUrl.trim() ? "imageUrl" : null;
    if (invalid) {
      setSection(invalid === "title" ? "Nội dung" : "Hình ảnh");
      requestAnimationFrame(() =>
        dialog.current?.querySelector<HTMLInputElement>(`[name="${invalid}"]`)?.focus(),
      );
      return;
    }
    if (!event.currentTarget.reportValidity()) return;

    setSaving(true);
    setError("");
    try {
      // PATCH must send null to clear an existing optional value.
      const payload = { ...draft };
      for (const key of Object.keys(draft) as (keyof AdminBannerInput)[]) {
        if (key === "displayOrder" || key === "status") continue;
        const value = draft[key]?.trim();
        if (key === "title" || key === "imageUrl") payload[key] = draft[key].trim();
        else payload[key] = value || (banner?.[key] ? null : undefined);
      }
      if (banner) await adminUpdateBanner(banner.id, payload);
      else await adminCreateBanner(payload);
      toast.success(banner ? "Đã cập nhật banner." : "Đã tạo banner mới.");
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lưu banner thất bại.");
      setSaving(false);
    }
  };

  const field = (key: TextKey, label: string, maxLength: number, placeholder: string) => {
    const value = draft[key] ?? "";
    const isLink = key === "linkUrl" || key === "floatingLink";
    const required = key === "title" || key === "imageUrl";
    const invalid = required && attempted && !value.trim();
    const props = {
      name: key,
      value,
      required,
      maxLength,
      placeholder,
      "aria-invalid": invalid,
      "aria-describedby": invalid ? `invalid-${key}` : undefined,
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        update({ [key]: event.target.value }),
    };
    return (
      <label className={styles.field}>
        <span>
          {label}
          {required && <b> *</b>}
          {(key === "description" || key === "title") && (
            <small aria-hidden="true">
              {value.length}/{maxLength}
            </small>
          )}
        </span>
        {key === "description" || isLink ? (
          <textarea {...props} rows={isLink ? 2 : 3} spellCheck={!isLink} />
        ) : (
          <input {...props} type="text" disabled={key === "imageUrl" && uploading} />
        )}
        {invalid && (
          <span className={styles.error} id={`invalid-${key}`} role="alert">
            {key === "title" ? "Nhập tiêu đề banner." : "Tải ảnh lên hoặc nhập đường dẫn ảnh."}
          </span>
        )}
      </label>
    );
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="banner-editor-title"
      className={styles.dialog}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <form noValidate onSubmit={handleSubmit}>
        <header className={styles.header}>
          <h2 id="banner-editor-title">{banner ? "Chỉnh sửa banner" : "Tạo banner mới"}</h2>
          <button type="button" aria-label="Đóng" disabled={busy} onClick={onClose}>
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="m6 6 12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        {/* Form Grid */}
        <div className={styles.body}>
          <div className={styles.editor}>
            <div className={styles.sections} role="group" aria-label="Phần chỉnh sửa">
              {sections.map((name) => (
                <button
                  type="button"
                  key={name}
                  aria-pressed={section === name}
                  onClick={() => setSection(name)}
                >
                  {name}
                </button>
              ))}
            </div>
            <fieldset
              className={styles.fields}
              key={section}
              aria-label={section}
              disabled={saving}
            >
              {/* Left Column: Text & CTA */}
              {section === "Nội dung" && (
                <>
                  {field("title", "Tiêu đề chính", 200, "Gốm sứ Bát Tràng")}
                  {field("badge", "Nhãn trên tiêu đề", 80, "Tinh hoa làng nghề Việt")}
                  {field("description", "Mô tả ngắn", 1000, "Giới thiệu bộ sưu tập…")}
                  {field("linkText", "Tên nút", 120, "Khám phá ngay")}
                  {field("linkUrl", "Đường dẫn khi bấm nút", 2048, "/products")}
                </>
              )}

              {/* Right Column: Image & Floating Card */}
              {section === "Hình ảnh" && (
                <>
                  <div className={styles.upload}>
                    <div className={styles.thumbnail}>
                      <BannerImage
                        key={draft.imageUrl.trim()}
                        src={draft.imageUrl.trim()}
                        alt={draft.imageAlt || draft.title}
                      />
                    </div>
                    <input
                      ref={fileInput}
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(event) => {
                        void handleFileUpload(event.target.files?.[0]);
                        event.target.value = "";
                      }}
                    />
                    <button
                      type="button"
                      className="admin-btn admin-btn-secondary"
                      onClick={() => fileInput.current?.click()}
                      disabled={uploading}
                    >
                      {uploading ? "Đang tải ảnh…" : draft.imageUrl ? "Thay ảnh" : "Tải ảnh lên"}
                    </button>
                  </div>
                  {field("imageUrl", "Đường dẫn ảnh", 2048, "/images/banner.jpg hoặc https://…")}
                  {field("imageAlt", "Văn bản thay thế cho ảnh", 300, "Bộ ấm chén gốm men xanh")}
                  <p>Để trống văn bản thay thế nếu muốn dùng tiêu đề banner.</p>
                  {banner?.mobileImageUrl && (
                    <p>
                      Banner này có ảnh riêng cho điện thoại. Thay ảnh tại đây chỉ đổi ảnh máy
                      tính.
                    </p>
                  )}
                </>
              )}
              {section === "Bổ sung" && (
                <>
                  <p>
                    Trang chủ hiện lấy thẻ nổi từ sản phẩm nổi bật. Các thông tin nhập tay dưới
                    đây vẫn được lưu nhưng không hiển thị trên trang chủ.
                  </p>
                  {field("floatingTitle", "Tiêu đề thẻ nổi", 200, "Gốm sứ & Thủ công")}
                  {field(
                    "floatingSub",
                    "Mô tả thẻ nổi",
                    300,
                    "Ấm chén men hỏa biến, khay trà tre",
                  )}
                  {field("floatingChip", "Nhãn trên thẻ", 100, "Xem danh mục")}
                  {field("floatingLink", "Đường dẫn của thẻ", 2048, "/products")}
                  {field(
                    "verifyText",
                    "Ghi chú cạnh nút",
                    200,
                    "Cho phép đồng kiểm khi nhận hàng",
                  )}
                </>
              )}
            </fieldset>
          </div>

          <aside
            className={styles.side}
            ref={preview}
            tabIndex={-1}
            aria-label="Xem trước banner"
          >
            {/* Live Preview Box */}
            <div className={styles.toolbar}>
              <h3>Xem trước</h3>
              <div role="group" aria-label="Thiết bị xem trước">
                <button type="button" aria-pressed={!mobile} onClick={() => setMobile(false)}>
                  Máy tính
                </button>
                <button type="button" aria-pressed={mobile} onClick={() => setMobile(true)}>
                  Điện thoại
                </button>
              </div>
            </div>
            <div className={styles.hero} data-mobile={mobile}>
              <div className={styles.copy}>
                {draft.badge?.trim() && (
                  <span className={styles.badge}>{draft.badge.trim()}</span>
                )}
                <h4>{draft.title.trim() || "Tiêu đề banner"}</h4>
                {draft.description?.trim() && <p>{draft.description.trim()}</p>}
                <span className={styles.cta}>
                  {draft.linkText?.trim().replace(/\s*→$/, "") || "Khám phá ngay"} →
                </span>
              </div>
              <div className={styles.media}>
                <BannerImage key={image} src={image} alt={draft.imageAlt || draft.title} />
                {product && (
                  <div className={styles.product}>
                    {product.name}
                    <strong>Từ {formatVnd(product.minPriceVnd)}</strong>
                  </div>
                )}
              </div>
            </div>
            <p className={styles.hint}>Trang chủ hiển thị tối đa 2 dòng mô tả.</p>
            <fieldset className={styles.settings} disabled={saving}>
              <legend>Hiển thị trên trang chủ</legend>
              <label className={styles.field}>
                Thứ tự
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  required
                  value={draft.displayOrder ?? ""}
                  onChange={(e) =>
                    update({
                      displayOrder: e.target.value === "" ? undefined : e.target.valueAsNumber,
                    })
                  }
                />
              </label>
              <label className={styles.field}>
                Trạng thái
                <select
                  value={draft.status}
                  onChange={(e) =>
                    update({ status: e.target.value === "ACTIVE" ? "ACTIVE" : "INACTIVE" })
                  }
                >
                  <option value="ACTIVE">Hiển thị</option>
                  <option value="INACTIVE">Tạm ẩn</option>
                </select>
              </label>
            </fieldset>
          </aside>
        </div>

        {/* Form Action Buttons */}
        <footer className={styles.footer}>
          {error && (
            <span role="alert" className={styles.error}>
              {error}
            </span>
          )}
          <button
            type="button"
            className={styles.jump}
            onClick={() => {
              preview.current?.focus({ preventScroll: true });
              preview.current?.scrollIntoView({ block: "start" });
            }}
          >
            Xem trước
          </button>
          <button
            className="admin-btn admin-btn-secondary"
            type="button"
            disabled={busy}
            onClick={onClose}
          >
            Hủy
          </button>
          <button className="admin-btn admin-btn-primary" type="submit" disabled={busy}>
            {saving ? "Đang lưu…" : banner ? "Lưu thay đổi" : "Tạo banner mới"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
