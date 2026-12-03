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

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getStoredSession, setStoredSession } from "@/features/user/auth-client";
import {
  getCategories,
  getMyShop,
  registerShop,
  type CategoryItem,
} from "@/features/seller/seller-api";
import { slugify } from "@/lib/format";
import { translateCategoryName, useI18n } from "@/lib/i18n/client";
import "@/styles/seller-register.css";

export default function SellerRegisterPage() {
  const { locale, tx } = useI18n();
  const router = useRouter();

  // Categories from backend
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>("");

  // Shop Brand Identity
  const [shopName, setShopName] = useState("");
  const [shopUrl, setShopUrl] = useState("");
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(false);
  const [shopDesc, setShopDesc] = useState("");

  // Warehouse & Contact (defaults to current user info if logged in)
  const [managerName, setManagerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [province, setProvince] = useState("Hà Nội");
  const [district, setDistrict] = useState("Quận Cầu Giấy");
  const [ward, setWard] = useState("Phường Dịch Vọng Hậu");
  const [detailAddress, setDetailAddress] = useState("");

  // Agreement & Status
  const [agreed, setAgreed] = useState(false);
  const [isCheckingShop, setIsCheckingShop] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [registeredStatus, setRegisteredStatus] = useState<string>("PENDING");
  const [submitError, setSubmitError] = useState("");

  // Load user session & check if already a shop owner
  useEffect(() => {
    let active = true;
    const session = getStoredSession();

    const initRegistration = async () => {
      await Promise.resolve();
      if (!active) return;

      if (session?.user) {
        if (session.user.fullName) setManagerName(session.user.fullName);
        if (session.user.phone) setPhone(session.user.phone);
        if (session.user.email) setEmail(session.user.email);
      }

      // Load categories
      try {
        const items = await getCategories();
        if (!active) return;
        setCategories(items);
        if (items.length > 0) {
          setSelectedCategory(items[0].name);
        }
      } catch {
        // Fallback categories remain in state
      }

      // Check if user already owns a shop
      if (session?.tokens?.accessToken) {
        try {
          const existingShop = await getMyShop();
          if (!active) return;
          if (existingShop) {
            router.replace("/seller");
          } else {
            setIsCheckingShop(false);
          }
        } catch {
          if (active) setIsCheckingShop(false);
        }
      } else {
        setIsCheckingShop(false);
      }
    };

    void initRegistration();

    return () => {
      active = false;
    };
  }, [router]);

  // Handle auto-slug when typing shop name
  const handleShopNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setShopName(val);
    if (!isSlugManuallyEdited) {
      setShopUrl(slugify(val));
    }
  };

  const handleSlugChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setIsSlugManuallyEdited(true);
    setShopUrl(slugify(e.target.value));
  };

  // Validate URL slug format: letters, numbers and hyphens (min 3 chars)
  const isUrlInvalid = shopUrl.length > 0 && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(shopUrl);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");

    const session = getStoredSession();
    if (!session?.tokens?.accessToken) {
      setSubmitError(
        tx(
          "Vui lòng đăng nhập trước khi đăng ký mở gian hàng.",
          "Please sign in before registering a shop.",
        ),
      );
      setTimeout(() => {
        router.push("/login?redirect=/seller/register");
      }, 1500);
      return;
    }

    if (!shopName.trim()) {
      setSubmitError(tx("Vui lòng nhập tên gian hàng.", "Please enter a shop name."));
      return;
    }

    if (!shopUrl.trim() || shopUrl.length < 3 || isUrlInvalid) {
      setSubmitError(
        tx(
          "Định dạng Shop URL chưa hợp lệ. Vui lòng chỉ dùng chữ thường không dấu, số và dấu gạch ngang (tối thiểu 3 ký tự).",
          "Invalid Shop URL format. Use lowercase letters, digits, and hyphens only (min. 3 characters).",
        ),
      );
      return;
    }

    if (!managerName.trim()) {
      setSubmitError(
        tx(
          "Vui lòng nhập họ tên người quản lý kho.",
          "Please enter the warehouse manager's name.",
        ),
      );
      return;
    }

    if (!phone.trim()) {
      setSubmitError(
        tx(
          "Vui lòng nhập số điện thoại liên hệ nhận hàng.",
          "Please enter a contact phone number for pickup.",
        ),
      );
      return;
    }

    if (!detailAddress.trim()) {
      setSubmitError(
        tx(
          "Vui lòng nhập địa chỉ chi tiết kho hàng.",
          "Please enter the detailed warehouse address.",
        ),
      );
      return;
    }

    if (!agreed) {
      setSubmitError(
        tx(
          "Vui lòng xác nhận và đồng ý với Quy chế hoạt động sàn.",
          "Please accept the marketplace operating terms.",
        ),
      );
      return;
    }

    setIsLoading(true);

    try {
      const fullAddress = [detailAddress.trim(), ward, district, province]
        .filter(Boolean)
        .join(", ");

      const shop = await registerShop({
        name: shopName.trim(),
        slug: shopUrl.trim(),
        description:
          shopDesc.trim() ||
          (selectedCategory
            ? tx(
              `Gian hàng ngành ${selectedCategory}`,
              `Shop in ${translateCategoryName(selectedCategory, locale)}`,
            )
            : undefined),
        phone: phone.trim(),
        email: email.trim() || session.user.email,
        address: fullAddress,
      });

      // Update stored shop metadata without spoofing role if still pending approval
      if (shop.status === "ACTIVE") {
        session.user.role = "SELLER";
      }
      session.user.shop = {
        shopId: shop.id,
        name: shop.name,
        status: (shop.status === "ACTIVE" ? "ACTIVE" : "INACTIVE") as "ACTIVE" | "INACTIVE",
      };
      setStoredSession(session);
      setRegisteredStatus(shop.status);

      try {
        localStorage.removeItem("app_user_is_seller");
        window.dispatchEvent(new Event("auth-changed"));
      } catch {
        // ignore storage errors
      }

      setIsSuccess(true);
      if (shop.status === "ACTIVE") {
        setTimeout(() => {
          router.push("/seller");
          router.refresh();
        }, 1500);
      }
    } catch (err: unknown) {
      const errorMsg =
        err instanceof Error
          ? err.message
          : tx(
            "Đăng ký gian hàng thất bại. Vui lòng thử lại.",
            "Shop registration failed. Please try again.",
          );
      setSubmitError(errorMsg);
    } finally {
      setIsLoading(false);
    }
  };

  if (isCheckingShop) {
    return (
      <div className="seller-reg-page">
        <div className="seller-reg-container" style={{ maxWidth: "600px", textAlign: "center", padding: "64px 16px" }}>
          <p style={{ color: "#71717a", fontSize: "15px" }}>
            {tx(
              "Đang kiểm tra thông tin gian hàng...",
              "Checking shop details...",
            )}
          </p>
        </div>
      </div>
    );
  }

  if (isSuccess) {
    return (
      <div className="seller-reg-page">
        <div className="seller-reg-container" style={{ maxWidth: "600px" }}>
          <div className="seller-reg-card" style={{ textAlign: "center", padding: "48px 24px" }}>
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "50%",
                backgroundColor: "#ecfdf5",
                color: "#059669",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: "16px",
              }}
            >
              <svg fill="none" height="32" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" width="32">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            </div>
            <h1 style={{ fontSize: "22px", fontWeight: 600, color: "#18181b", marginBottom: "12px" }}>
              {registeredStatus === "ACTIVE"
                ? tx(
                  "Gian hàng đã được kích hoạt",
                  "Your shop is now active",
                )
                : tx(
                  "Đăng ký gian hàng thành công",
                  "Shop registration submitted",
                )}
            </h1>
            {registeredStatus !== "ACTIVE" && (
              <div
                role="status"
                style={{
                  display: "inline-block",
                  padding: "8px 14px",
                  marginBottom: "16px",
                  borderRadius: "4px",
                  backgroundColor: "#f6f6f7",
                  border: "1px solid #e4e4e7",
                  color: "#18181b",
                  fontSize: "14px",
                  fontWeight: 600,
                }}
              >
                {tx(
                  "Chờ quản trị viên cấp quyền bán hàng trên sàn",
                  "Waiting for admin approval to sell on the marketplace",
                )}
              </div>
            )}
            <p style={{ color: "#71717a", fontSize: "14px", lineHeight: 1.5, marginBottom: "24px" }}>
              {registeredStatus === "ACTIVE" ? (
                <>
                  {tx("Gian hàng", "Your shop")} <strong>{shopName}</strong>{" "}
                  {tx(
                    "của bạn đã sẵn sàng tiếp nhận đơn và sản phẩm trên sàn.",
                    "is ready to receive orders and publish products.",
                  )}
                </>
              ) : (
                <>
                  {tx("Hồ sơ gian hàng", "Application for")}{" "}
                  <strong>{shopName}</strong>{" "}
                  {tx(
                    "đã được ghi nhận. Trong thời gian chờ quản trị viên xét duyệt và cấp quyền bán hàng trên sàn, gian hàng sẽ chưa hiển thị công khai và chưa thể đăng bán sản phẩm.",
                    "has been submitted. While waiting for admin approval, your shop will not be publicly visible and product publishing is disabled.",
                  )}
                </>
              )}
            </p>
            <div style={{ display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap" }}>
              <Link
                href="/seller"
                className="seller-reg-btn-submit"
                style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", minHeight: "44px" }}
              >
                {registeredStatus === "ACTIVE"
                  ? tx("Truy cập Kênh Người Bán", "Go to Seller Center")
                  : tx("Xem trạng thái gian hàng", "View shop status")}
              </Link>
              {registeredStatus !== "ACTIVE" && (
                <Link
                  href="/"
                  style={{
                    textDecoration: "none",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    minHeight: "44px",
                    padding: "0 20px",
                    borderRadius: "4px",
                    border: "1px solid #18181b",
                    color: "#18181b",
                    backgroundColor: "#ffffff",
                    fontSize: "14px",
                    fontWeight: 600,
                  }}
                >
                  {tx("Về trang chủ", "Back to home")}
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="seller-reg-page">
      <form className="seller-reg-container" onSubmit={handleSubmit}>
        {/* Card 1: Brand Identity */}
        <div className="seller-reg-card">
          <div className="seller-reg-card-header">
            <div className="seller-reg-icon">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" />
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4" />
                <path d="M2 7h20" />
              </svg>
            </div>
            <div className="seller-reg-title-wrap">
              <h2 className="seller-reg-card-title">
                {tx(
                  "1. Thông tin nhận diện thương hiệu gian hàng",
                  "1. Shop brand identity",
                )}
              </h2>
              <p className="seller-reg-card-subtitle">
                {tx(
                  "Tên shop và mã đường dẫn sẽ xuất hiện trên bưu phẩm và trang tìm kiếm",
                  "Your shop name and handle will appear on parcels and search results",
                )}
              </p>
            </div>
          </div>

          {/* Field: Shop Name */}
          <div className="seller-reg-field">
            <div className="seller-reg-label-row">
              <label className="seller-reg-label" htmlFor="shopName">
                {tx("Tên gian hàng / Tên shop", "Shop name")}{" "}
                <span className="req">*</span>
              </label>
              <span className="seller-reg-counter">
                {shopName.length}/100 {tx("ký tự", "chars")}
              </span>
            </div>
            <input
              id="shopName"
              className="seller-reg-input"
              maxLength={100}
              onChange={handleShopNameChange}
              placeholder={tx(
                "Ví dụ: Gốm Sứ Bát Tràng Mộc Miên",
                "e.g. Moc Mien Bat Trang Ceramics",
              )}
              required
              type="text"
              value={shopName}
            />
            <span className="seller-reg-hint">
              {tx(
                "Gợi ý: Tên thể hiện rõ thế mạnh sản phẩm và xuất xứ thương hiệu minh bạch.",
                "Tip: Choose a name highlighting your craft specialty and transparent brand origin.",
              )}
            </span>
          </div>

          {/* Field: Shop URL */}
          <div className="seller-reg-field">
            <div className="seller-reg-label-row">
              <label className="seller-reg-label" htmlFor="shopUrl">
                {tx(
                  "Mã định danh kinh doanh / Tên đường dẫn rút gọn (Shop URL)",
                  "Shop handle / short URL slug (Shop URL)",
                )}{" "}
                <span className="req">*</span>
              </label>
              {isUrlInvalid && (
                <span className="seller-reg-url-invalid-text">
                  {tx("Chứa ký tự không hợp lệ", "Invalid characters")}
                </span>
              )}
            </div>
            <div
              className={`seller-reg-url-container ${isUrlInvalid ? "is-invalid" : ""
                }`}
            >
              <span className="seller-reg-url-prefix">/shops/</span>
              <input
                id="shopUrl"
                className={`seller-reg-url-input ${isUrlInvalid ? "is-invalid" : ""
                  }`}
                onChange={handleSlugChange}
                placeholder="gom-su-moc-mien"
                required
                type="text"
                value={shopUrl}
              />
              {isUrlInvalid && (
                <div
                  className="seller-reg-url-error-icon"
                  title={tx("Ký tự không hợp lệ", "Invalid characters")}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                </div>
              )}
            </div>
            {isUrlInvalid ? (
              <div className="seller-reg-error-msg">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>
                  {tx(
                    "Định dạng chưa hợp lệ: Chỉ gồm chữ thường không dấu, số và dấu gạch ngang (tối thiểu 3 ký tự).",
                    "Invalid format: lowercase letters, numbers, and hyphens only (min. 3 characters).",
                  )}
                </span>
              </div>
            ) : (
              <span className="seller-reg-hint">
                {tx(
                  "Đường dẫn truy cập trang gian hàng của bạn. Tự động tạo theo tên shop.",
                  "Your storefront link, auto-generated from your shop name.",
                )}
              </span>
            )}
          </div>

          {/* Field: Category */}
          <div className="seller-reg-field">
            <div className="seller-reg-label-row">
              <label className="seller-reg-label" htmlFor="category">
                {tx(
                  "Danh mục ngành hàng kinh doanh chính",
                  "Primary product category",
                )}{" "}
                <span className="req">*</span>
              </label>
            </div>
            <div className="seller-reg-select-wrapper">
              <select
                id="category"
                className="seller-reg-select"
                onChange={(e) => setSelectedCategory(e.target.value)}
                value={selectedCategory}
              >
                {categories.length > 0 ? (
                  categories.map((cat) => (
                    <option key={cat.categoryId} value={cat.name}>
                      {translateCategoryName(cat.name, locale)}
                    </option>
                  ))
                ) : (
                  <>
                    <option value="Thời trang nam">
                      {translateCategoryName("Thời trang nam", locale)}
                    </option>
                    <option value="Thời trang nữ">
                      {translateCategoryName("Thời trang nữ", locale)}
                    </option>
                    <option value="Giày dép & Sneaker">
                      {translateCategoryName("Giày dép & Sneaker", locale)}
                    </option>
                    <option value="Điện thoại & Phụ kiện">
                      {translateCategoryName("Điện thoại & Phụ kiện", locale)}
                    </option>
                    <option value="Thiết bị gia dụng">
                      {translateCategoryName("Thiết bị gia dụng", locale)}
                    </option>
                    <option value="Nhà cửa & Đời sống">
                      {translateCategoryName("Nhà cửa & Đời sống", locale)}
                    </option>
                  </>
                )}
              </select>
              <span className="seller-reg-select-arrow">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </span>
            </div>
          </div>

          {/* Field: Description */}
          <div className="seller-reg-field">
            <div className="seller-reg-label-row">
              <label className="seller-reg-label" htmlFor="shopDesc">
                {tx("Mô tả ngắn về gian hàng", "Short shop description")}
              </label>
              <span className="seller-reg-counter">
                {shopDesc.length}/300 {tx("ký tự", "chars")}
              </span>
            </div>
            <textarea
              id="shopDesc"
              className="seller-reg-textarea"
              maxLength={300}
              onChange={(e) => setShopDesc(e.target.value)}
              placeholder={tx(
                "Chia sẻ câu chuyện thương hiệu, nguồn gốc sản phẩm và cam kết chất lượng...",
                "Share your brand story, product origin, and quality commitment...",
              )}
              rows={3}
              value={shopDesc}
            />
          </div>
        </div>

        {/* Card 2: Warehouse COD */}
        <div className="seller-reg-card">
          <div className="seller-reg-card-header">
            <div className="seller-reg-icon">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="1" y="3" width="15" height="13" />
                <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                <circle cx="5.5" cy="18.5" r="2.5" />
                <circle cx="18.5" cy="18.5" r="2.5" />
              </svg>
            </div>
            <div className="seller-reg-title-wrap">
              <h2 className="seller-reg-card-title">
                {tx("2. Địa chỉ kho hàng lấy bưu kiện", "2. Pickup warehouse address")}
              </h2>
              <p className="seller-reg-card-subtitle">
                {tx(
                  "Địa chỉ cố định để bưu tá đối tác vận chuyển điều phối xe lấy đơn",
                  "Fixed location where courier partners schedule parcel pickups",
                )}
              </p>
            </div>
          </div>

          {/* Row 1: Warehouse Manager & Phone */}
          <div className="seller-reg-grid-2">
            <div>
              <div className="seller-reg-label-row">
                <label className="seller-reg-label" htmlFor="managerName">
                  {tx("Họ tên người quản lý kho", "Warehouse manager name")}{" "}
                  <span className="req">*</span>
                </label>
              </div>
              <input
                id="managerName"
                className="seller-reg-input"
                onChange={(e) => setManagerName(e.target.value)}
                placeholder={tx("Ví dụ: Nguyễn Văn An", "e.g. Nguyen Van An")}
                required
                type="text"
                value={managerName}
              />
            </div>

            <div>
              <div className="seller-reg-label-row">
                <label className="seller-reg-label" htmlFor="phone">
                  {tx("Số điện thoại nhận bàn giao", "Pickup contact phone")}{" "}
                  <span className="req">*</span>
                </label>
              </div>
              <input
                id="phone"
                className="seller-reg-input"
                onChange={(e) => setPhone(e.target.value)}
                placeholder={tx("Ví dụ: 0912345678", "e.g. 0912345678")}
                required
                type="tel"
                value={phone}
              />
            </div>
          </div>

          {/* Row 2: 3 dropdowns: Province, District, Ward */}
          <div className="seller-reg-grid-3">
            <div>
              <div className="seller-reg-label-row">
                <label className="seller-reg-label" htmlFor="province">
                  {tx("Tỉnh / Thành phố", "Province / City")}{" "}
                  <span className="req">*</span>
                </label>
              </div>
              <div className="seller-reg-select-wrapper">
                <select
                  id="province"
                  className="seller-reg-select"
                  onChange={(e) => setProvince(e.target.value)}
                  value={province}
                >
                  <option value="Hà Nội">{tx("Hà Nội", "Hanoi")}</option>
                  <option value="TP. Hồ Chí Minh">
                    {tx("TP. Hồ Chí Minh", "Ho Chi Minh City")}
                  </option>
                  <option value="Đà Nẵng">{tx("Đà Nẵng", "Da Nang")}</option>
                  <option value="Lâm Đồng">{tx("Lâm Đồng", "Lam Dong")}</option>
                  <option value="Cần Thơ">{tx("Cần Thơ", "Can Tho")}</option>
                  <option value="Hải Phòng">{tx("Hải Phòng", "Hai Phong")}</option>
                </select>
                <span className="seller-reg-select-arrow">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </span>
              </div>
            </div>

            <div>
              <div className="seller-reg-label-row">
                <label className="seller-reg-label" htmlFor="district">
                  {tx("Quận / Huyện", "District")}{" "}
                  <span className="req">*</span>
                </label>
              </div>
              <div className="seller-reg-select-wrapper">
                <select
                  id="district"
                  className="seller-reg-select"
                  onChange={(e) => setDistrict(e.target.value)}
                  value={district}
                >
                  <option value="Quận Cầu Giấy">
                    {tx("Quận Cầu Giấy", "Cau Giay District")}
                  </option>
                  <option value="Quận Đống Đa">
                    {tx("Quận Đống Đa", "Dong Da District")}
                  </option>
                  <option value="Quận Ba Đình">
                    {tx("Quận Ba Đình", "Ba Dinh District")}
                  </option>
                  <option value="Quận 1">{tx("Quận 1", "District 1")}</option>
                  <option value="Quận 3">{tx("Quận 3", "District 3")}</option>
                  <option value="TP. Đà Lạt">
                    {tx("TP. Đà Lạt", "Da Lat City")}
                  </option>
                </select>
                <span className="seller-reg-select-arrow">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </span>
              </div>
            </div>

            <div>
              <div className="seller-reg-label-row">
                <label className="seller-reg-label" htmlFor="ward">
                  {tx("Phường / Xã", "Ward")} <span className="req">*</span>
                </label>
              </div>
              <div className="seller-reg-select-wrapper">
                <select
                  id="ward"
                  className="seller-reg-select"
                  onChange={(e) => setWard(e.target.value)}
                  value={ward}
                >
                  <option value="Phường Dịch Vọng Hậu">
                    {tx("Phường Dịch Vọng Hậu", "Dich Vong Hau Ward")}
                  </option>
                  <option value="Phường Láng Hạ">
                    {tx("Phường Láng Hạ", "Lang Ha Ward")}
                  </option>
                  <option value="Phường Bến Nghé">
                    {tx("Phường Bến Nghé", "Ben Nghe Ward")}
                  </option>
                  <option value="Phường 1">{tx("Phường 1", "Ward 1")}</option>
                  <option value="Phường 3">{tx("Phường 3", "Ward 3")}</option>
                </select>
                <span className="seller-reg-select-arrow">
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </span>
              </div>
            </div>
          </div>

          {/* Row 3: Detail Address */}
          <div className="seller-reg-field">
            <div className="seller-reg-label-row">
              <label className="seller-reg-label" htmlFor="detailAddress">
                {tx("Địa chỉ chi tiết kho hàng", "Detailed warehouse address")}{" "}
                <span className="req">*</span>
              </label>
            </div>
            <input
              id="detailAddress"
              className="seller-reg-input"
              onChange={(e) => setDetailAddress(e.target.value)}
              placeholder={tx(
                "Ví dụ: Số 18 ngõ 86 phố Duy Tân",
                "e.g. No. 18, Alley 86 Duy Tan St.",
              )}
              required
              type="text"
              value={detailAddress}
            />
          </div>

          {/* Carrier info callout */}
          <div className="seller-reg-info-callout">
            <div className="seller-reg-info-icon">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="16" x2="12" y2="12" />
                <line x1="12" y1="8" x2="12.01" y2="8" />
              </svg>
            </div>
            <p className="seller-reg-info-text">
              <strong>{tx("Ghi chú điều phối:", "Dispatch note:")}</strong>{" "}
              {tx(
                "Đối tác vận chuyển sẽ trực tiếp đến địa chỉ này để nhận kiện hàng và cập nhật hành trình chuyển phát.",
                "Our shipping partner will pick up parcels directly at this address and update tracking milestones.",
              )}
            </p>
          </div>
        </div>

        {/* Bottom Agreement Bar */}
        <label className="seller-reg-agreement-box">
          <input
            checked={agreed}
            className="seller-reg-checkbox"
            onChange={(e) => setAgreed(e.target.checked)}
            type="checkbox"
          />
          <p className="seller-reg-agreement-text">
            {tx(
              "Tôi xác nhận thông tin trên là chính xác và cam kết tuân thủ",
              "I confirm the information above is accurate and agree to follow the",
            )}{" "}
            <Link
              className="seller-reg-agreement-link"
              href="/policy"
              onClick={(e) => e.stopPropagation()}
            >
              {tx("Quy chế hoạt động sàn", "Marketplace Operating Rules")}
            </Link>{" "}
            &amp;{" "}
            <Link
              className="seller-reg-agreement-link"
              href="/policy"
              onClick={(e) => e.stopPropagation()}
            >
              {tx(
                "Tiêu chuẩn đóng gói kiểm hàng",
                "Packaging & Inspection Standards",
              )}
            </Link>
            .
          </p>
        </label>

        {submitError && (
          <div
            style={{
              padding: "10px 14px",
              background: "#fef2f2",
              border: "1px solid #fecaca",
              borderRadius: "6px",
              color: "#b91c1c",
              fontSize: "13px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{submitError}</span>
          </div>
        )}

        {/* Bottom Action Buttons */}
        <div className="seller-reg-bottom-actions">
          <Link className="seller-reg-btn-cancel" href="/">
            {tx("Hủy bỏ", "Cancel")}
          </Link>
          <button
            className="seller-reg-btn-submit"
            disabled={isLoading}
            type="submit"
          >
            {isLoading
              ? tx("Đang xử lý hồ sơ...", "Processing application...")
              : tx("Gửi hồ sơ đăng ký gian hàng", "Submit shop application")}
          </button>
        </div>
      </form>
    </div>
  );
}
