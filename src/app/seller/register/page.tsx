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

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  getStoredSession,
  hasAuthSession,
  setStoredSession,
} from "@/features/user/auth-client";
import {
  getCategories,
  getMyShop,
  registerShop,
  type CategoryItem,
} from "@/features/seller/seller-api";
import {
  SELLER_POLICY_DOCUMENTS,
  type SellerPolicyKey,
} from "@/features/seller/seller-policies";
import {
  loadVietnamLocations,
  VIETNAM_PROVINCES,
  type VietnamProvinceNode,
} from "@/features/shipping/shipping-client";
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
  const [shopDesc, setShopDesc] = useState("");

  // Warehouse & Contact (defaults to current user info if logged in)
  const [managerName, setManagerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [vnLocations, setVnLocations] = useState<VietnamProvinceNode[]>([]);
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [ward, setWard] = useState("");
  const [detailAddress, setDetailAddress] = useState("");

  // Agreement & Status
  const [agreed, setAgreed] = useState(false);
  const [activePolicyModal, setActivePolicyModal] =
    useState<SellerPolicyKey | null>(null);
  const [isAdminBlocked, setIsAdminBlocked] = useState(false);
  const [isCheckingShop, setIsCheckingShop] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [registeredStatus, setRegisteredStatus] = useState<string>("PENDING");
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    let active = true;
    void loadVietnamLocations().then((data) => {
      if (active && data.length > 0) {
        setVnLocations(data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const provinceOptions = useMemo(
    () =>
      vnLocations.length > 0
        ? vnLocations.map((p) => p.name)
        : [...VIETNAM_PROVINCES],
    [vnLocations],
  );

  const selectedProvinceNode = useMemo(() => {
    const target = province.trim().toLowerCase();
    if (!target) return null;
    return (
      vnLocations.find((p) => p.name.toLowerCase() === target) ??
      vnLocations.find(
        (p) =>
          p.name.toLowerCase().includes(target) ||
          target.includes(p.name.toLowerCase()),
      ) ??
      null
    );
  }, [vnLocations, province]);

  const districtOptions = useMemo(
    () => selectedProvinceNode?.districts ?? [],
    [selectedProvinceNode],
  );

  const selectedDistrictNode = useMemo(() => {
    const target = district.trim().toLowerCase();
    if (!target) return null;
    return (
      districtOptions.find((d) => d.name.toLowerCase() === target) ??
      districtOptions.find(
        (d) =>
          d.name.toLowerCase().includes(target) ||
          target.includes(d.name.toLowerCase()),
      ) ??
      null
    );
  }, [districtOptions, district]);

  const wardOptions = useMemo(
    () => selectedDistrictNode?.wards ?? [],
    [selectedDistrictNode],
  );

  useEffect(() => {
    if (!activePolicyModal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActivePolicyModal(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activePolicyModal]);

  // Load user session & check if already a shop owner
  useEffect(() => {
    let active = true;
    const session = getStoredSession();

    const initRegistration = async () => {
      await Promise.resolve();
      if (!active) return;

      if (session?.user?.role === "ADMIN") {
        setIsAdminBlocked(true);
        setIsCheckingShop(false);
        return;
      }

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
      if (hasAuthSession(session)) {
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

  const trimmedEmail = email.trim();
  const isEmailInvalid =
    trimmedEmail.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");

    const session = getStoredSession();
    if (!session || !hasAuthSession(session)) {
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

    if (!trimmedEmail || isEmailInvalid) {
      setSubmitError(
        tx(
          "Email liên hệ gian hàng chưa hợp lệ. Ví dụ: shop@domain.vn.",
          "Please enter a valid shop contact email (e.g. shop@domain.com).",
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

    if (!province || !district || !ward) {
      setSubmitError(
        tx(
          "Vui lòng chọn đầy đủ Tỉnh / Thành phố, Quận / Huyện và Phường / Xã.",
          "Please select Province / City, District, and Ward.",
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
        description:
          shopDesc.trim() ||
          (selectedCategory
            ? tx(
              `Gian hàng ngành ${selectedCategory}`,
              `Shop in ${translateCategoryName(selectedCategory, locale)}`,
            )
            : undefined),
        phone: phone.trim(),
        email: trimmedEmail || session.user.email,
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

  if (isAdminBlocked) {
    return (
      <div className="seller-reg-page">
        <div className="seller-reg-container" style={{ maxWidth: "600px" }}>
          <div className="seller-reg-card" style={{ textAlign: "center", padding: "48px 24px" }}>
            <h1 style={{ fontSize: "20px", fontWeight: 600, color: "#18181b", marginBottom: "10px" }}>
              {tx(
                "Tài khoản quản trị viên không thể mở gian hàng",
                "Admin accounts cannot register a shop",
              )}
            </h1>
            <p style={{ color: "#71717a", fontSize: "14px", lineHeight: 1.5, marginBottom: "24px" }}>
              {tx(
                "Để đảm bảo tách bạch quyền quản trị và kinh doanh, vui lòng đăng nhập bằng tài khoản người mua riêng nếu bạn muốn đăng ký bán hàng trên sàn.",
                "To keep admin and seller duties separated, please sign in with a separate buyer account to register a shop.",
              )}
            </p>
            <div style={{ display: "flex", gap: "12px", justifyContent: "center", flexWrap: "wrap" }}>
              <Link
                href="/admin"
                className="seller-reg-btn-submit"
                style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", minHeight: "44px" }}
              >
                {tx("Về trang Quản trị", "Go to Admin")}
              </Link>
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
            </div>
          </div>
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
                  "Tên gian hàng và email liên hệ dùng để hiển thị công khai và nhận thông báo đơn hàng",
                  "Your shop name and contact email are used for your storefront and order notifications",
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
              onChange={(e) => setShopName(e.target.value)}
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

          {/* Field: Shop Contact Email */}
          <div className="seller-reg-field">
            <div className="seller-reg-label-row">
              <label className="seller-reg-label" htmlFor="shopEmail">
                {tx("Email liên hệ gian hàng", "Shop contact email")}{" "}
                <span className="req">*</span>
              </label>
            </div>
            <input
              aria-invalid={isEmailInvalid}
              autoComplete="email"
              className={`seller-reg-input ${isEmailInvalid ? "is-invalid" : ""}`}
              id="shopEmail"
              maxLength={120}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={tx(
                "Ví dụ: cskh@gomsumocmien.vn",
                "e.g. support@mocmienceramics.com",
              )}
              required
              type="email"
              value={email}
            />
            {isEmailInvalid ? (
              <div className="seller-reg-error-msg" role="alert">
                {tx(
                  "Email chưa đúng định dạng. Ví dụ: shop@domain.vn.",
                  "Invalid email format. Example: shop@domain.com.",
                )}
              </div>
            ) : (
              <span className="seller-reg-hint">
                {tx(
                  "Dùng để nhận thông báo đơn hàng, đối soát và hỗ trợ khách hàng. Mặc định điền sẵn theo tài khoản của bạn.",
                  "Used for order alerts, payout statements, and customer support. Pre-filled from your account.",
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
                  onChange={(e) => {
                    setProvince(e.target.value);
                    setDistrict("");
                    setWard("");
                  }}
                  required
                  value={province}
                >
                  <option value="">
                    {tx("-- Chọn Tỉnh / Thành phố --", "-- Select Province / City --")}
                  </option>
                  {provinceOptions.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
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
                  disabled={!province || districtOptions.length === 0}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    setWard("");
                  }}
                  required
                  value={district}
                >
                  <option value="">
                    {!province
                      ? tx("Chọn Tỉnh/TP trước", "Select Province first")
                      : tx("-- Chọn Quận / Huyện --", "-- Select District --")}
                  </option>
                  {districtOptions.map((item) => (
                    <option key={item.name} value={item.name}>
                      {item.name}
                    </option>
                  ))}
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
                  disabled={!district || wardOptions.length === 0}
                  onChange={(e) => setWard(e.target.value)}
                  required
                  value={ward}
                >
                  <option value="">
                    {!district
                      ? tx("Chọn Quận/Huyện trước", "Select District first")
                      : tx("-- Chọn Phường / Xã --", "-- Select Ward --")}
                  </option>
                  {wardOptions.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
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
              href="/policy?doc=operating-rules"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActivePolicyModal("operating-rules");
              }}
            >
              {tx("Quy chế hoạt động sàn", "Marketplace Operating Rules")}
            </Link>{" "}
            &amp;{" "}
            <Link
              className="seller-reg-agreement-link"
              href="/policy?doc=packaging-standards"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setActivePolicyModal("packaging-standards");
              }}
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

      {activePolicyModal && (
        <div
          aria-modal="true"
          className="seller-policy-modal-backdrop"
          onClick={() => setActivePolicyModal(null)}
          role="dialog"
        >
          {(() => {
            const doc = SELLER_POLICY_DOCUMENTS[activePolicyModal];
            const lang = locale === "en" ? "en" : "vi";
            return (
              <div
                className="seller-policy-modal"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="seller-policy-modal-top">
                  <div className="seller-policy-tabs" role="tablist">
                    <button
                      aria-selected={activePolicyModal === "operating-rules"}
                      className={`seller-policy-tab ${activePolicyModal === "operating-rules" ? "is-active" : ""}`}
                      onClick={() => setActivePolicyModal("operating-rules")}
                      role="tab"
                      type="button"
                    >
                      {tx("Quy chế hoạt động sàn", "Marketplace Operating Rules")}
                    </button>
                    <button
                      aria-selected={activePolicyModal === "packaging-standards"}
                      className={`seller-policy-tab ${activePolicyModal === "packaging-standards" ? "is-active" : ""}`}
                      onClick={() => setActivePolicyModal("packaging-standards")}
                      role="tab"
                      type="button"
                    >
                      {tx(
                        "Tiêu chuẩn đóng gói kiểm hàng",
                        "Packaging & Inspection Standards",
                      )}
                    </button>
                  </div>
                  <button
                    aria-label={tx("Đóng", "Close")}
                    className="seller-policy-modal-close"
                    onClick={() => setActivePolicyModal(null)}
                    type="button"
                  >
                    ✕
                  </button>
                </div>

                <div className="seller-policy-modal-body">
                  <header className="seller-policy-header">
                    <span className="seller-policy-badge">
                      {doc.updatedAt[lang]}
                    </span>
                    <h2 className="seller-policy-title">{doc.title[lang]}</h2>
                    <p className="seller-policy-subtitle">
                      {doc.subtitle[lang]}
                    </p>
                  </header>

                  <div className="seller-policy-sections">
                    {doc.sections.map((section) => (
                      <section
                        className="seller-policy-section"
                        key={section.heading.vi}
                      >
                        <h3>{section.heading[lang]}</h3>
                        <ul>
                          {section.points.map((point) => (
                            <li key={point.vi}>{point[lang]}</li>
                          ))}
                        </ul>
                      </section>
                    ))}
                  </div>
                </div>

                <div className="seller-policy-modal-footer">
                  <Link
                    className="seller-policy-external-link"
                    href={`/policy?doc=${activePolicyModal}`}
                    rel="noreferrer"
                    target="_blank"
                  >
                    {tx("Mở ở tab mới ↗", "Open in new tab ↗")}
                  </Link>
                  <div className="seller-policy-modal-actions">
                    <button
                      className="seller-reg-btn-cancel"
                      onClick={() => setActivePolicyModal(null)}
                      type="button"
                    >
                      {tx("Đóng", "Close")}
                    </button>
                    <button
                      className="seller-reg-btn-submit"
                      onClick={() => {
                        setAgreed(true);
                        setActivePolicyModal(null);
                      }}
                      type="button"
                    >
                      {tx("Tôi đã đọc và đồng ý", "I have read and agree")}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
