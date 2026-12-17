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

import { Node, type JSONContent } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useRef, useState } from "react";
import { uploadMedia } from "@/lib/api/media";
import { useI18n } from "@/lib/i18n/client";
import type {
  ProductSpecItem,
  ProductWarranty,
} from "@/features/catalog/types";
import { updateSellerProduct, type SellerProduct } from "./seller-api";

const Video = Node.create({
  name: "video",
  group: "block",
  atom: true,
  addAttributes: () => ({ src: { default: null } }),
  renderHTML: ({ HTMLAttributes }) => [
    "video",
    { ...HTMLAttributes, controls: "", preload: "metadata" },
  ],
});

const extensions = [
  StarterKit.configure({
    heading: { levels: [2] },
    link: false,
    strike: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    blockquote: false,
    trailingNode: false,
  }),
  Image,
  Video,
];

export interface ProductContent {
  warranty?: ProductWarranty | null;
  description: string;
  richText?: JSONContent;
  specifications: ProductSpecItem[];
}

export function contentError(
  value: ProductContent,
  tx: (vi: string, en: string) => string,
) {
  const { warranty } = value;
  if (warranty) {
    if (!Number.isSafeInteger(warranty.months) || warranty.months < 1)
      return tx(
        "Nhập số tháng bảo hành là số nguyên dương.",
        "Enter a positive whole number of months.",
      );
    if (!warranty.terms.trim() || !warranty.address.trim())
      return tx(
        "Nhập điều kiện và địa chỉ tiếp nhận bảo hành.",
        "Enter the warranty terms and service address.",
      );
  }
  const names = new Set<string>();
  for (const row of value.specifications) {
    const key = row.label
      .trim()
      .normalize("NFKC")
      .replace(/\s+/g, " ")
      .toLowerCase();
    if (!key || !row.value.trim())
      return tx(
        "Nhập đủ tên và giá trị hoặc xóa dòng trống.",
        "Complete or remove empty rows.",
      );
    if (names.has(key))
      return tx(
        "Tên thông số không được trùng nhau.",
        "Specification names must be unique.",
      );
    names.add(key);
  }
  if (
    value.description.length > 10000 ||
    JSON.stringify(value.richText ?? {}).length > 80000
  )
    return tx(
      "Mô tả quá dài. Hãy rút gọn nội dung hoặc định dạng.",
      "Shorten the description or simplify formatting.",
    );
  return "";
}

export function ProductContentEditor({
  value,
  onChange,
  onUploading,
}: {
  value: ProductContent;
  onChange: (value: ProductContent) => void;
  onUploading: (busy: boolean) => void;
}) {
  const { tx } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const editor = useEditor({
    extensions,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    content: value.richText ?? {
      type: "doc",
      content: value.description.split(/\r?\n/).map((text) => ({
        type: "paragraph",
        content: text ? [{ type: "text", text }] : [],
      })),
    },
    editorProps: {
      attributes: {
        "aria-label": tx("Mô tả sản phẩm", "Product description"),
        role: "textbox",
      },
      handlePaste(view, event) {
        const text = event.clipboardData?.getData("text/plain");
        if (text)
          view.dispatch(view.state.tr.insertText(text.replace(/\r\n/g, "\n")));
        return true;
      },
      handleDrop: (_, event) =>
        !!event.dataTransfer?.files.length ||
        !!event.dataTransfer?.types.includes("text/html"),
    },
    onUpdate: ({ editor }) =>
      onChange({
        ...value,
        description: editor.getText({ blockSeparator: "\n" }),
        richText: editor.getJSON(),
      }),
  });

  async function insertMedia(file: File) {
    if (!editor || busy) return;
    if (
      ![
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif",
        "video/mp4",
      ].includes(file.type) ||
      !file.size ||
      file.size > 10 * 1024 * 1024
    ) {
      setError(
        tx(
          "Chọn ảnh JPG, PNG, WebP, GIF hoặc video MP4 tối đa 10 MB.",
          "Choose a JPG, PNG, WebP, GIF or MP4 up to 10 MB.",
        ),
      );
      return;
    }
    setError("");
    setBusy(true);
    onUploading(true);
    try {
      const { url } = await uploadMedia(file, "product-description");
      if (!editor.isDestroyed)
        editor
          .chain()
          .focus()
          .insertContent({
            type: file.type === "video/mp4" ? "video" : "image",
            attrs: { src: url },
          })
          .run();
    } catch {
      setError(
        tx(
          "Không tải được tệp. Vui lòng thử lại.",
          "Upload failed. Please retry.",
        ),
      );
    } finally {
      setBusy(false);
      onUploading(false);
    }
  }

  const { warranty } = value;
  const rows = value.specifications;
  const warning = contentError(value, tx);
  return (
    <>
      <section className="sc-card sc-stack">
        <label className="sc-stack">
          <strong>{tx("Bảo hành", "Warranty")}</strong>
          <select
            className="sc-input"
            value={warranty?.provider ?? ""}
            onChange={(event) => {
              const provider = event.target.value;
              onChange({
                ...value,
                warranty:
                  provider === "SHOP" || provider === "MANUFACTURER"
                    ? {
                        months: 0,
                        terms: "",
                        address: "",
                        ...warranty,
                        provider,
                      }
                    : null,
              });
            }}
          >
            <option value="">{tx("Không bảo hành", "No warranty")}</option>
            <option value="SHOP">
              {tx("Bảo hành tại shop", "Shop warranty")}
            </option>
            <option value="MANUFACTURER">
              {tx("Bảo hành của nhà sản xuất", "Manufacturer warranty")}
            </option>
          </select>
        </label>
        {warranty && (
          <>
            <label className="sc-stack">
              {tx("Thời hạn (tháng)", "Duration (months)")}
              <input
                className="sc-input"
                type="number"
                min={1}
                step={1}
                value={warranty.months || ""}
                onChange={(event) =>
                  onChange({
                    ...value,
                    warranty: {
                      ...warranty,
                      months: Number(event.target.value),
                    },
                  })
                }
              />
            </label>
            <label className="sc-stack">
              {tx("Điều kiện bảo hành", "Warranty terms")}
              <textarea
                className="sc-input"
                rows={3}
                style={{ height: "auto", paddingBlock: 8 }}
                maxLength={1000}
                value={warranty.terms}
                onChange={(event) =>
                  onChange({
                    ...value,
                    warranty: { ...warranty, terms: event.target.value },
                  })
                }
              />
            </label>
            <label className="sc-stack">
              {tx("Địa chỉ tiếp nhận bảo hành", "Service address")}
              <input
                className="sc-input"
                maxLength={500}
                value={warranty.address}
                onChange={(event) =>
                  onChange({
                    ...value,
                    warranty: { ...warranty, address: event.target.value },
                  })
                }
              />
            </label>
          </>
        )}
      </section>
      <section className="sc-card sc-stack">
        <strong>{tx("Thông số kỹ thuật", "Specifications")}</strong>
        {rows.map((row, index) => (
          <div key={index} className="sc-spec-edit">
            {(["label", "value"] as const).map((field) => {
              const label =
                field === "label"
                  ? tx("Tên thông số", "Name")
                  : tx("Giá trị", "Value");
              return (
                <input
                  key={field}
                  className="sc-input"
                  placeholder={label}
                  aria-label={label + " " + (index + 1)}
                  maxLength={field === "label" ? 100 : 500}
                  value={row[field]}
                  onChange={(event) =>
                    onChange({
                      ...value,
                      specifications: rows.map((item, i) =>
                        i === index
                          ? { ...item, [field]: event.target.value }
                          : item,
                      ),
                    })
                  }
                />
              );
            })}
            <button
              type="button"
              className="sc-btn-outline"
              onClick={() =>
                onChange({
                  ...value,
                  specifications: rows.filter((_, i) => i !== index),
                })
              }
            >
              {tx("Xóa", "Remove")}
            </button>
          </div>
        ))}
        <button
          className="sc-btn-outline"
          type="button"
          disabled={rows.length >= 50}
          onClick={() =>
            onChange({
              ...value,
              specifications: [...rows, { label: "", value: "" }],
            })
          }
        >
          {tx("+ Thêm thông số", "+ Add specification")}
        </button>
      </section>
      <section className="sc-card sc-stack">
        <strong>{tx("Mô tả sản phẩm", "Product description")}</strong>
        <div className="sc-content-tools">
          {editor &&
            (
              [
                [
                  "bold",
                  tx("Đậm", "Bold"),
                  () => editor.chain().focus().toggleBold().run(),
                ],
                [
                  "italic",
                  tx("Nghiêng", "Italic"),
                  () => editor.chain().focus().toggleItalic().run(),
                ],
                [
                  "underline",
                  tx("Gạch chân", "Underline"),
                  () => editor.chain().focus().toggleUnderline().run(),
                ],
                [
                  "heading",
                  tx("Tiêu đề", "Heading"),
                  () =>
                    editor.chain().focus().toggleHeading({ level: 2 }).run(),
                ],
                [
                  "bulletList",
                  tx("Gạch đầu dòng", "Bullets"),
                  () => editor.chain().focus().toggleBulletList().run(),
                ],
                [
                  "orderedList",
                  tx("Đánh số", "Numbering"),
                  () => editor.chain().focus().toggleOrderedList().run(),
                ],
              ] as const
            ).map(([name, label, action]) => (
              <button
                key={name}
                type="button"
                className="sc-btn-outline"
                aria-pressed={editor.isActive(name)}
                onClick={action}
              >
                {label}
              </button>
            ))}
          <button
            type="button"
            className="sc-btn-outline"
            disabled={!editor || busy}
            onClick={() => picker.current?.click()}
          >
            {busy
              ? tx("Đang tải…", "Uploading…")
              : tx("Chèn ảnh / video MP4", "Insert image / MP4")}
          </button>
          <input
            hidden
            ref={picker}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void insertMedia(file);
            }}
          />
        </div>
        <EditorContent
          editor={editor}
          className="product-rich-content sc-content-editor"
        />
        <small>
          {value.description.length}/10000 ·{" "}
          {tx("Tối đa 10 MB mỗi tệp", "10 MB per file")}
        </small>
        {(error || warning) && (
          <p role="alert" style={{ color: "var(--error)" }}>
            {error || warning}
          </p>
        )}
      </section>
    </>
  );
}

export function EditProductContent({
  product,
  onClose,
  onSaved,
}: {
  product: SellerProduct;
  onClose: () => void;
  onSaved: (updated: SellerProduct) => void;
}) {
  const { tx } = useI18n();
  const [value, setValue] = useState<ProductContent>({
    warranty: product.detailSections?.warranty ?? null,
    description: product.description ?? "",
    richText: product.detailSections?.richText ?? undefined,
    specifications: (product.specifications ?? []).map(({ label, value }) => ({
      label,
      value,
    })),
  });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function save() {
    setSaving(true);
    try {
      const { warranty, ...content } = value;
      const warrantyPatch =
        warranty === (product.detailSections?.warranty ?? null)
          ? {}
          : { warranty };
      onSaved(
        await updateSellerProduct(
          product.shopId,
          product.productId,
          value.richText === (product.detailSections?.richText ?? undefined)
            ? { specifications: value.specifications, ...warrantyPatch }
            : { ...content, ...warrantyPatch },
        ),
      );
    } catch {
      setError(
        tx(
          "Không lưu được nội dung. Vui lòng thử lại.",
          "Could not save changes. Please retry.",
        ),
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <dialog
      className="sc-content-dialog"
      aria-label={product.name}
      ref={(dialog) => {
        if (dialog && !dialog.open) dialog.showModal();
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving && !uploading) onClose();
      }}
    >
      <div className="sc-stack">
        <strong>{product.name}</strong>
        <div inert={saving} className="sc-stack">
          <ProductContentEditor
            value={value}
            onChange={setValue}
            onUploading={setUploading}
          />
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="sc-content-tools">
          <button
            className="sc-btn-outline"
            type="button"
            disabled={saving || uploading}
            onClick={onClose}
          >
            {tx("Hủy", "Cancel")}
          </button>
          <button
            className="sc-btn-primary"
            type="button"
            disabled={saving || uploading || !!contentError(value, tx)}
            onClick={() => void save()}
          >
            {tx("Lưu thay đổi", "Save changes")}
          </button>
        </div>
      </div>
    </dialog>
  );
}
