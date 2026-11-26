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

import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  cacheImageSearchResult,
  createThumbnailDataUrl,
  describeImageSearchError,
  hasImageSearchSession,
  uploadImageSearch,
  validateImageSearchFile,
} from "./image-search-client";
import type { ImageSearchPage } from "./types";
import { useI18n } from "@/lib/i18n/client";

interface ImageSearchPanelProps {
  variant?: "popover" | "inline";
  loginRedirectPath?: string;
  onResult: (page: ImageSearchPage, previewUrl: string | null) => void;
  onClose?: () => void;
}

function subscribeAuth(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("auth-changed", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("auth-changed", callback);
    window.removeEventListener("storage", callback);
  };
}

function getAuthBooleanSnapshot(): boolean {
  return hasImageSearchSession();
}

function getAuthBooleanServerSnapshot(): boolean {
  return false;
}

export function ImageSearchPanel({
  variant = "popover",
  loginRedirectPath = "/search?mode=image",
  onResult,
  onClose,
}: ImageSearchPanelProps) {
  const { tx } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isAuthenticated = useSyncExternalStore(
    subscribeAuth,
    getAuthBooleanSnapshot,
    getAuthBooleanServerSnapshot,
  );

  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [needsLogin, setNeedsLogin] = useState(false);

  const processFile = useCallback(
    async (file: File) => {
      if (isUploading) return;

      const validationErr = validateImageSearchFile(file);
      if (validationErr) {
        setErrorMsg(validationErr);
        setNeedsLogin(false);
        return;
      }

      if (!hasImageSearchSession()) {
        setNeedsLogin(true);
        setErrorMsg(
          tx(
            "Vui lòng đăng nhập để sử dụng tính năng tìm kiếm bằng hình ảnh.",
            "Please sign in to search by image.",
          ),
        );
        return;
      }

      setErrorMsg(null);
      setNeedsLogin(false);
      setSelectedFileName(file.name || "anh-tim-kiem.jpg");
      setIsUploading(true);

      const previewUrl = await createThumbnailDataUrl(file);
      if (previewUrl) {
        setPreviewSrc(previewUrl);
      }

      try {
        const result = await uploadImageSearch(file, 10);
        cacheImageSearchResult(result, previewUrl);
        onResult(result, previewUrl);
      } catch (err) {
        const info = describeImageSearchError(err);
        setErrorMsg(info.message);
        setNeedsLogin(info.requiresAuth);
      } finally {
        setIsUploading(false);
      }
    },
    [isUploading, onResult, tx],
  );

  useEffect(() => {
    if (variant !== "popover") return;
    const handleWindowPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.kind === "file" && item.type.startsWith("image/")) {
          const pasted = item.getAsFile();
          if (pasted) {
            e.preventDefault();
            void processFile(pasted);
            return;
          }
        }
      }
    };
    window.addEventListener("paste", handleWindowPaste);
    return () => window.removeEventListener("paste", handleWindowPaste);
  }, [processFile, variant]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) {
      void processFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handlePanelPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void processFile(file);
          return;
        }
      }
    }
  };

  const showAuthNotice = !isAuthenticated || needsLogin;

  return (
    <div
      aria-label={tx("Tìm kiếm sản phẩm bằng hình ảnh", "Search products by image")}
      className={
        variant === "popover"
          ? "craft-image-search-popover"
          : "search-image-inline-panel"
      }
      onPaste={handlePanelPaste}
      role="region"
    >
      <div className="image-search-panel-head">
        <div className="image-search-panel-title-wrap">
          <svg
            aria-hidden="true"
            fill="none"
            height="16"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.8"
            viewBox="0 0 24 24"
            width="16"
          >
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
            <circle cx="12" cy="13" r="4" />
          </svg>
          <span className="image-search-panel-title">
            {tx("Tìm kiếm bằng hình ảnh", "Visual Image Search")}
          </span>
        </div>
        {onClose && (
          <button
            aria-label={tx("Đóng khung tải ảnh", "Close image search")}
            className="image-search-close-btn"
            onClick={onClose}
            type="button"
          >
            <svg
              aria-hidden="true"
              fill="none"
              height="16"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
              viewBox="0 0 24 24"
              width="16"
            >
              <line x1="18" x2="6" y1="6" y2="18" />
              <line x1="6" x2="18" y1="6" y2="18" />
            </svg>
          </button>
        )}
      </div>

      <input
        accept="image/jpeg,image/png,image/webp"
        aria-label={tx("Chọn tệp ảnh sản phẩm", "Choose product image file")}
        className="image-search-hidden-input"
        onChange={handleInputChange}
        ref={fileInputRef}
        type="file"
      />

      <div
        className={`image-search-dropzone ${isDragging ? "dragging" : ""} ${isUploading ? "uploading" : ""}`}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDrop={handleDrop}
      >
        {isUploading ? (
          <div className="image-search-uploading-state">
            {previewSrc && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                alt={tx("Ảnh đang tìm kiếm", "Searching image")}
                className="image-search-uploading-thumb"
                src={previewSrc}
              />
            )}
            <div className="image-search-spinner" />
            <div className="image-search-uploading-text">
              <strong>{tx("Đang phân tích hình ảnh...", "Analyzing image...")}</strong>
              <span>
                {selectedFileName
                  ? tx(
                      `Đang đối chiếu sản phẩm tương tự cho "${selectedFileName}"`,
                      `Matching similar products for "${selectedFileName}"`,
                    )
                  : tx(
                      "Đang tìm sản phẩm tương đồng trên sàn",
                      "Finding similar products across marketplace",
                    )}
              </span>
            </div>
          </div>
        ) : (
          <div className="image-search-idle-state">
            <div className="image-search-drop-text">
              <strong>
                {tx(
                  "Kéo thả ảnh vào đây hoặc dán ảnh (Ctrl+V)",
                  "Drag & drop an image or paste (Ctrl+V)",
                )}
              </strong>
              <span>
                {tx(
                  "Hỗ trợ JPG, PNG, WebP tối đa 4 MB",
                  "Supports JPG, PNG, WebP up to 4 MB",
                )}
              </span>
            </div>
            <button
              className="image-search-pick-btn"
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              {tx("Chọn ảnh từ thiết bị", "Choose image from device")}
            </button>
          </div>
        )}
      </div>

      {showAuthNotice && !isUploading && (
        <div className="image-search-notice-row">
          <span>
            {errorMsg ||
              tx(
                "Cần đăng nhập tài khoản để thực hiện tìm kiếm bằng hình ảnh.",
                "Sign in required to perform visual image search.",
              )}
          </span>
          <Link
            className="image-search-login-link"
            href={`/login?redirect=${encodeURIComponent(loginRedirectPath)}`}
            onClick={onClose}
          >
            {tx("Đăng nhập ngay", "Sign in now")}
          </Link>
        </div>
      )}

      {errorMsg && !showAuthNotice && !isUploading && (
        <div className="image-search-error-row" role="alert">
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
}

