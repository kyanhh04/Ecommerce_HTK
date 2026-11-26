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

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/client";
import { AccountSidebar } from "./account-sidebar";
import {
  createAddress,
  deleteAddress,
  getAddresses,
  updateAddress,
} from "./data";
import { getStoredSession } from "./auth-client";
import { useMockData } from "@/lib/api/data-source";

export interface UserAddressItem {
  id: string;
  name: string;
  phone: string;
  detail: string;
  ward: string;
  district: string;
  province: string;
  isDefault: boolean;
  type: "HOME" | "OFFICE";
}

const STORAGE_KEY_ADDRESSES = "craft_user_addresses_v1";

const DEFAULT_ADDRESSES: UserAddressItem[] = [
  {
    id: "addr-1",
    name: "Trần Mộc Miên",
    phone: "(+84) 987 654 321",
    detail: "Tầng 5, Tòa nhà HTK Tower, Số 123 Đường Nguyễn Huệ",
    ward: "Phường Bến Nghé",
    district: "Quận 1",
    province: "TP. Hồ Chí Minh",
    isDefault: true,
    type: "OFFICE",
  },
  {
    id: "addr-2",
    name: "Trần Mộc Miên",
    phone: "(+84) 987 654 321",
    detail: "Số 45/12 Đường Lê Lợi",
    ward: "Phường 1",
    district: "Thành phố Đà Lạt",
    province: "Lâm Đồng",
    isDefault: false,
    type: "HOME",
  },
];

export function AccountAddressView() {
  const { tx } = useI18n();
  const [addresses, setAddresses] = useState<UserAddressItem[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Form states
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formProvince, setFormProvince] = useState("TP. Hồ Chí Minh");
  const [formDistrict, setFormDistrict] = useState("Quận 1");
  const [formWard, setFormWard] = useState("Phường Bến Nghé");
  const [formDetail, setFormDetail] = useState("");
  const [formType, setFormType] = useState<"HOME" | "OFFICE">("HOME");
  const [formIsDefault, setFormIsDefault] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  useEffect(() => {
    let mounted = true;
    async function load() {
      try {
        if (useMockData) {
          const raw = localStorage.getItem(STORAGE_KEY_ADDRESSES);
          if (raw) {
            try {
              const stored = JSON.parse(raw) as UserAddressItem[];
              if (mounted) setAddresses(stored);
            } catch {
              if (mounted) setAddresses(DEFAULT_ADDRESSES);
            }
          } else {
            if (mounted) setAddresses(DEFAULT_ADDRESSES);
            localStorage.setItem(
              STORAGE_KEY_ADDRESSES,
              JSON.stringify(DEFAULT_ADDRESSES),
            );
          }
          return;
        }

        const token = getStoredSession()?.tokens.accessToken;
        if (!token) throw new Error("Vui lòng đăng nhập để tải địa chỉ.");
        const response = await getAddresses(token);
        if (mounted) {
          setAddresses(
            response.map((address) => ({
              id: address.addressId,
              name: address.recipientName,
              phone: address.phone,
              detail: address.addressLine,
              ward: address.ward,
              district: address.district ?? "",
              province: address.province,
              isDefault: Boolean(address.isDefault),
              type: "HOME",
            })),
          );
        }
      } catch (error) {
        if (mounted) {
          showToast(
            error instanceof Error ? error.message : "Không thể tải địa chỉ.",
          );
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    void load();
    return () => {
      mounted = false;
    };
  }, []);

  const saveList = (list: UserAddressItem[]) => {
    setAddresses(list);
    localStorage.setItem(STORAGE_KEY_ADDRESSES, JSON.stringify(list));
  };

  const refreshApiAddresses = async () => {
    const token = getStoredSession()?.tokens.accessToken;
    if (!token) throw new Error("Vui lòng đăng nhập để cập nhật địa chỉ.");
    const response = await getAddresses(token);
    setAddresses(
      response.map((address) => ({
        id: address.addressId,
        name: address.recipientName,
        phone: address.phone,
        detail: address.addressLine,
        ward: address.ward,
        district: address.district ?? "",
        province: address.province,
        isDefault: Boolean(address.isDefault),
        type: "HOME",
      })),
    );
    return token;
  };

  const handleSetDefault = async (id: string) => {
    if (!useMockData) {
      try {
        const token = await refreshApiAddresses();
        await updateAddress(id, { isDefault: true }, token);
        await refreshApiAddresses();
        showToast("Đã đặt làm địa chỉ mặc định!");
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : "Không thể cập nhật địa chỉ.",
        );
      }
      return;
    }
    const updated = addresses.map((a) => ({
      ...a,
      isDefault: a.id === id,
    }));
    saveList(updated);
    showToast(tx("Đã đặt làm địa chỉ mặc định!", "Set as default address!"));
  };

  const handleDelete = async (id: string) => {
    if (addresses.length <= 1) {
      alert(
        tx(
          "Bạn cần giữ lại ít nhất 1 địa chỉ giao hàng.",
          "You must keep at least 1 delivery address.",
        ),
      );
      return;
    }
    if (!useMockData) {
      try {
        const token = await refreshApiAddresses();
        await deleteAddress(id, token);
        await refreshApiAddresses();
        showToast("Đã xóa địa chỉ thành công!");
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : "Không thể xóa địa chỉ.",
        );
      }
      return;
    }
    const updated = addresses.filter((a) => a.id !== id);
    if (!updated.some((a) => a.isDefault)) {
      updated[0].isDefault = true;
    }
    saveList(updated);
    showToast(tx("Đã xóa địa chỉ thành công!", "Address removed!"));
  };

  const handleSubmitNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName || !formPhone || !formDetail) {
      alert(
        tx(
          "Vui lòng nhập đầy đủ thông tin.",
          "Please fill in all required fields.",
        ),
      );
      return;
    }

    const newAddr: UserAddressItem = {
      id: `addr-${Date.now()}`,
      name: formName,
      phone: formPhone,
      detail: formDetail,
      ward: formWard,
      district: formDistrict,
      province: formProvince,
      isDefault: formIsDefault || addresses.length === 0,
      type: formType,
    };

    if (!useMockData) {
      try {
        const token = getStoredSession()?.tokens.accessToken;
        if (!token) throw new Error("Vui lòng đăng nhập để thêm địa chỉ.");
        await createAddress(
          {
            recipientName: formName,
            phone: formPhone,
            addressLine: formDetail,
            ward: formWard,
            district: formDistrict,
            province: formProvince,
            isDefault: formIsDefault || addresses.length === 0,
          },
          token,
        );
        await refreshApiAddresses();
        setIsModalOpen(false);
        setFormName("");
        setFormPhone("");
        setFormDetail("");
        setFormIsDefault(false);
        showToast("Thêm địa chỉ mới thành công!");
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : "Không thể thêm địa chỉ.",
        );
      }
      return;
    }

    const nextList = formIsDefault
      ? [newAddr, ...addresses.map((a) => ({ ...a, isDefault: false }))]
      : [newAddr, ...addresses];

    saveList(nextList);
    setIsModalOpen(false);
    // Reset form
    setFormName("");
    setFormPhone("");
    setFormDetail("");
    setFormIsDefault(false);
    showToast(tx("Thêm địa chỉ mới thành công!", "New address added!"));
  };

  return (
    <div className="account-profile-page-wrapper">
      <div className="account-profile-container">
        {loading && <p role="status">Đang tải địa chỉ…</p>}
        {toastMessage && (
          <div className="profile-toast">
            <span>✓</span>
            <span>{toastMessage}</span>
          </div>
        )}

        <nav aria-label="Breadcrumb" className="profile-breadcrumb">
          <Link href="/">{tx("Trang chủ", "Home")}</Link>
          <span className="crumb-sep">/</span>
          <Link href="/account">{tx("Tài Khoản Của Tôi", "My Account")}</Link>
          <span className="crumb-sep">/</span>
          <span className="crumb-current">
            {tx("Địa Chỉ Nhận Hàng", "Shipping Addresses")}
          </span>
        </nav>

        <div className="profile-main-layout">
          <AccountSidebar activeTab="address" />

          <main className="profile-card">
            <div
              className="profile-card-header"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div>
                <h1 className="profile-main-title">
                  {tx("Địa Chỉ Của Tôi", "My Addresses")}
                </h1>
                <p className="profile-sub-desc">
                  {tx(
                    "Quản lý địa chỉ giao nhận hàng và nơi nhận trả hàng",
                    "Manage your delivery and return pickup addresses",
                  )}
                </p>
              </div>

              <button
                className="btn-profile-save"
                onClick={() => setIsModalOpen(true)}
                style={{ padding: "9px 18px", fontSize: 13.5 }}
                type="button"
              >
                {tx("+ Thêm Địa Chỉ Mới", "+ Add New Address")}
              </button>
            </div>

            <div style={{ padding: "16px 24px" }}>
              <h2
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  color: "#0f172a",
                  marginBottom: 16,
                }}
              >
                {tx("Địa chỉ", "Addresses")}
              </h2>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 16,
                }}
              >
                {addresses.map((addr) => (
                  <div
                    key={addr.id}
                    style={{
                      borderBottom: "1px solid #f1f5f9",
                      paddingBottom: 16,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 20,
                    }}
                  >
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          flexWrap: "wrap",
                        }}
                      >
                        <span
                          style={{
                            fontWeight: 700,
                            fontSize: 15,
                            color: "#0f172a",
                          }}
                        >
                          {addr.name}
                        </span>
                        <span style={{ color: "#cbd5e1" }}>|</span>
                        <span style={{ color: "#64748b", fontSize: 14 }}>
                          {addr.phone}
                        </span>
                        {addr.type === "OFFICE" && (
                          <span
                            style={{
                              fontSize: 11,
                              background: "#f1f5f9",
                              color: "#475569",
                              padding: "2px 6px",
                              borderRadius: 4,
                            }}
                          >
                            {tx("Văn phòng", "Office")}
                          </span>
                        )}
                        {addr.type === "HOME" && (
                          <span
                            style={{
                              fontSize: 11,
                              background: "#f1f5f9",
                              color: "#475569",
                              padding: "2px 6px",
                              borderRadius: 4,
                            }}
                          >
                            {tx("Nhà riêng", "Home")}
                          </span>
                        )}
                      </div>

                      <div style={{ fontSize: 13.5, color: "#334155" }}>
                        {addr.detail}
                      </div>

                      <div style={{ fontSize: 13, color: "#64748b" }}>
                        {addr.ward}, {addr.district}, {addr.province}
                      </div>

                      {addr.isDefault && (
                        <div style={{ marginTop: 4 }}>
                          <span
                            style={{
                              fontSize: 11.5,
                              color: "#ee4d2d",
                              border: "1px solid #ee4d2d",
                              padding: "2px 8px",
                              borderRadius: 4,
                              fontWeight: 600,
                            }}
                          >
                            {tx("Mặc định", "Default")}
                          </span>
                        </div>
                      )}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "flex-end",
                        gap: 8,
                        flexShrink: 0,
                      }}
                    >
                      <div style={{ display: "flex", gap: 12 }}>
                        <button
                          onClick={() => {
                            setFormName(addr.name);
                            setFormPhone(addr.phone);
                            setFormDetail(addr.detail);
                            setIsModalOpen(true);
                          }}
                          style={{
                            background: "none",
                            border: "none",
                            color: "#0f746c",
                            cursor: "pointer",
                            fontSize: 13,
                          }}
                          type="button"
                        >
                          {tx("Cập nhật", "Edit")}
                        </button>
                        {!addr.isDefault && (
                          <button
                            onClick={() => handleDelete(addr.id)}
                            style={{
                              background: "none",
                              border: "none",
                              color: "#dc2626",
                              cursor: "pointer",
                              fontSize: 13,
                            }}
                            type="button"
                          >
                            {tx("Xóa", "Delete")}
                          </button>
                        )}
                      </div>

                      {!addr.isDefault && (
                        <button
                          onClick={() => handleSetDefault(addr.id)}
                          style={{
                            background: "#ffffff",
                            border: "1px solid #cbd5e1",
                            padding: "4px 10px",
                            borderRadius: 4,
                            fontSize: 12.5,
                            cursor: "pointer",
                            color: "#334155",
                          }}
                          type="button"
                        >
                          {tx("Thiết lập mặc định", "Set as default")}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </main>
        </div>

        {/* Modal Thêm địa chỉ mới */}
        {isModalOpen && (
          <div className="account-modal-backdrop">
            <div className="account-modal-card">
              <div className="modal-header">
                <h3 className="modal-title">{tx("Địa Chỉ Mới", "New Address")}</h3>
                <button
                  aria-label={tx("Đóng", "Close")}
                  className="modal-close-btn"
                  onClick={() => setIsModalOpen(false)}
                  type="button"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSubmitNewAddress}>
                <div className="modal-body">
                  <div className="form-row-2">
                    <div className="form-group">
                      <label className="form-label" htmlFor="addr-name">
                        {tx("Họ và tên", "Full name")}
                      </label>
                      <input
                        className="form-input"
                        id="addr-name"
                        onChange={(e) => setFormName(e.target.value)}
                        placeholder={tx("Họ và tên", "Full name")}
                        required
                        type="text"
                        value={formName}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="addr-phone">
                        {tx("Số điện thoại", "Phone number")}
                      </label>
                      <input
                        className="form-input"
                        id="addr-phone"
                        onChange={(e) => setFormPhone(e.target.value)}
                        placeholder={tx("Số điện thoại", "Phone number")}
                        required
                        type="tel"
                        value={formPhone}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="addr-province">
                      {tx("Tỉnh/Thành phố", "Province / City")}
                    </label>
                    <select
                      className="form-select"
                      id="addr-province"
                      onChange={(e) => setFormProvince(e.target.value)}
                      value={formProvince}
                    >
                      <option value="TP. Hồ Chí Minh">
                        {tx("TP. Hồ Chí Minh", "Ho Chi Minh City")}
                      </option>
                      <option value="Hà Nội">{tx("Hà Nội", "Hanoi")}</option>
                      <option value="Đà Nẵng">{tx("Đà Nẵng", "Da Nang")}</option>
                      <option value="Lâm Đồng">{tx("Lâm Đồng", "Lam Dong")}</option>
                      <option value="Cần Thơ">{tx("Cần Thơ", "Can Tho")}</option>
                    </select>
                  </div>

                  <div className="form-row-2">
                    <div className="form-group">
                      <label className="form-label" htmlFor="addr-district">
                        {tx("Quận/Huyện", "District")}
                      </label>
                      <input
                        className="form-input"
                        id="addr-district"
                        onChange={(e) => setFormDistrict(e.target.value)}
                        placeholder={tx("Quận/Huyện", "District")}
                        required
                        type="text"
                        value={formDistrict}
                      />
                    </div>
                    <div className="form-group">
                      <label className="form-label" htmlFor="addr-ward">
                        {tx("Phường/Xã", "Ward")}
                      </label>
                      <input
                        className="form-input"
                        id="addr-ward"
                        onChange={(e) => setFormWard(e.target.value)}
                        placeholder={tx("Phường/Xã", "Ward")}
                        required
                        type="text"
                        value={formWard}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="addr-detail">
                      {tx(
                        "Địa chỉ cụ thể (Số nhà, tên đường, tòa nhà)",
                        "Street address (House no., street, building)",
                      )}
                    </label>
                    <input
                      className="form-input"
                      id="addr-detail"
                      onChange={(e) => setFormDetail(e.target.value)}
                      placeholder={tx(
                        "Số nhà, tên đường, tòa nhà...",
                        "House number, street, building...",
                      )}
                      required
                      type="text"
                      value={formDetail}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">
                      {tx("Loại địa chỉ", "Address type")}
                    </label>
                    <div style={{ display: "flex", gap: 20 }}>
                      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13.5 }}>
                        <input
                          checked={formType === "HOME"}
                          name="addr-type"
                          onChange={() => setFormType("HOME")}
                          type="radio"
                        />
                        {tx("Nhà riêng", "Home")}
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13.5 }}>
                        <input
                          checked={formType === "OFFICE"}
                          name="addr-type"
                          onChange={() => setFormType("OFFICE")}
                          type="radio"
                        />
                        {tx("Văn phòng", "Office")}
                      </label>
                    </div>
                  </div>

                  <label className="form-checkbox-label">
                    <input
                      checked={formIsDefault}
                      onChange={(e) => setFormIsDefault(e.target.checked)}
                      type="checkbox"
                    />
                    <span>{tx("Đặt làm địa chỉ mặc định", "Set as default address")}</span>
                  </label>
                </div>

                <div className="modal-footer">
                  <button
                    className="btn-modal-cancel"
                    onClick={() => setIsModalOpen(false)}
                    type="button"
                  >
                    {tx("Trở lại", "Back")}
                  </button>
                  <button className="btn-modal-submit" type="submit">
                    {tx("Hoàn thành", "Done")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

