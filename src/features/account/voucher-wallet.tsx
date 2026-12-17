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

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { getPublicShops } from "@/features/catalog/data";
import {
  formatVoucherExpiry,
  formatVoucherHeadline,
  formatVoucherSubtitle,
  loadVoucherWallet,
  walletDiscount,
  walletState,
  type VoucherRecord,
} from "@/features/promotion/voucher-client";

const hour = 3600000;
const pageSize = 12;
type Tab = "AVAILABLE" | "SOON" | "USED" | "OTHER";

function normalize(text: string) {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d");
}

export function VoucherWallet() {
  const { tx, locale } = useI18n();
  const [items, setItems] = useState<VoucherRecord[] | null>(null);
  const [shops, setShops] = useState(new Map<string, string>());
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [tab, setTab] = useState<Tab>("AVAILABLE");
  const [kind, setKind] = useState("");
  const [issuer, setIssuer] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("expiry");
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const detail = items?.find((v) => v.id === detailId);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let loading = false;
    const refresh = () => {
      if (loading) return;
      loading = true;
      void loadVoucherWallet(signal)
        .then((records) => {
          if (signal.aborted) return;
          setItems(records);
          setNow(Date.now());
          setFailed(false);
        })
        .catch(() => {
          if (!signal.aborted) setFailed(true);
        })
        .finally(() => {
          loading = false;
        });
    };
    refresh();
    void getPublicShops().then((rows) => {
      if (!signal.aborted) setShops(new Map(rows.map((s) => [s.id, s.name])));
    });
    const timer = setInterval(() => setNow(Date.now()), 30000);
    const sync = setInterval(() => {
      if (!document.hidden) refresh();
    }, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      clearInterval(sync);
      window.removeEventListener("focus", refresh);
    };
  }, [revision]);

  useEffect(() => {
    if (detail && !dialog.current?.open) dialog.current?.showModal();
    if (!detail) dialog.current?.close();
  }, [detail]);

  const states = {
    AVAILABLE: tx("Khả dụng", "Available"),
    USED: tx("Đã dùng", "Used"),
    PAUSED: tx("Tạm ngưng", "Paused"),
    EXPIRED: tx("Hết hạn", "Expired"),
    INACTIVE: tx("Ngừng hoạt động", "Inactive"),
    UPCOMING: tx("Chưa đến hạn dùng", "Not started"),
    DEPLETED: tx("Hết lượt toàn chương trình", "All redemptions claimed"),
  };
  const tabs: Record<Tab, string> = {
    AVAILABLE: states.AVAILABLE,
    SOON: tx("Sắp hết hạn", "Expiring soon"),
    USED: states.USED,
    OTHER: tx("Hết hiệu lực", "Unavailable"),
  };
  function scope(v: VoucherRecord) {
    const ids = v.shopIds.length
      ? v.shopIds
      : v.ownerShopId
        ? [v.ownerShopId]
        : [];
    if (!ids.length) return tx("Toàn sàn", "Sitewide");
    const names = ids.map((id) => shops.get(id)).filter(Boolean);
    return names.length === ids.length
      ? names.join(", ")
      : tx(ids.length + " shop áp dụng", ids.length + " participating shops");
  }
  function source(v: VoucherRecord) {
    return v.issuer === "SHOP"
      ? tx("Mã shop", "Shop")
      : tx("Mã sàn", "Platform");
  }
  function headline(v: VoucherRecord) {
    const text = formatVoucherHeadline(v, locale);
    return v.type === "SHIPPING"
      ? text.replace(
          /^Freeship /,
          tx("Giảm phí vận chuyển ", "Shipping discount: "),
        )
      : text;
  }
  const needle = normalize(query);
  const groups: Record<Tab, VoucherRecord[]> = {
    AVAILABLE: [],
    SOON: [],
    USED: [],
    OTHER: [],
  };
  for (const v of items ?? []) {
    if (issuer && v.issuer !== issuer) continue;
    if (kind === "shipping" && v.type !== "SHIPPING" && !v.shippingBenefit)
      continue;
    if (kind === "discount" && v.type === "SHIPPING") continue;
    if (
      needle &&
      !normalize(
        [v.code, v.title.vi, v.title.en, scope(v), headline(v)].join(" "),
      ).includes(needle)
    )
      continue;
    const state = walletState(v, now);
    if (state === "AVAILABLE") {
      groups.AVAILABLE.push(v);
      if (Date.parse(v.endsAt) - now < 72 * hour) groups.SOON.push(v);
    } else if (state === "USED") groups.USED.push(v);
    else groups.OTHER.push(v);
  }
  const rows = groups[tab].sort((a, b) => {
    if (sort === "new")
      return (
        Date.parse(b.claimedAt ?? b.createdAt) -
        Date.parse(a.claimedAt ?? a.createdAt)
      );
    if (sort === "value") return walletDiscount(b) - walletDiscount(a);
    if (sort === "min") return a.minSpendVnd - b.minSpendVnd;
    return Date.parse(a.endsAt) - Date.parse(b.endsAt);
  });
  const pages = Math.ceil(rows.length / pageSize);
  const current = Math.max(1, Math.min(page, pages));
  const date = (iso: string) =>
    new Date(iso).toLocaleString(locale === "vi" ? "vi-VN" : "en-US", {
      dateStyle: "short",
      timeStyle: "short",
    });
  function expiry(v: VoucherRecord) {
    const remaining = Date.parse(v.endsAt) - now;
    const state = walletState(v, now);
    if (state !== "AVAILABLE") return <span>{states[state]}</span>;
    if (remaining < 72 * hour) {
      const urgent = remaining < 24 * hour;
      const amount = Math.ceil(remaining / (urgent ? hour : 24 * hour));
      return (
        <strong
          className={urgent ? "wallet-urgent" : "wallet-soon"}
          title={date(v.endsAt)}
        >
          {remaining < hour
            ? tx("Còn dưới 1 giờ", "Less than 1 hour left")
            : tx(
                `Còn ${amount} ${urgent ? "giờ" : "ngày"}`,
                `${amount} ${urgent ? "h" : "d"} left`,
              )}
        </strong>
      );
    }
    return (
      <span>
        {tx("HSD: ", "Exp: ")}
        {formatVoucherExpiry(v.endsAt, locale)}
      </span>
    );
  }
  if (failed && !items)
    return (
      <div role="alert">
        {tx("Không tải được kho voucher.", "Could not load vouchers.")}{" "}
        <button
          type="button"
          className="voucher-btn-claim"
          onClick={() => {
            setFailed(false);
            setItems(null);
            setRevision((r) => r + 1);
          }}
        >
          {tx("Thử lại", "Retry")}
        </button>
      </div>
    );
  if (!items)
    return <p role="status">{tx("Đang tải voucher…", "Loading vouchers…")}</p>;

  return (
    <section
      className="wallet-browser"
      aria-label={tx("Voucher của tôi", "My vouchers")}
    >
      {failed && (
        <p role="alert">
          {tx(
            "Chưa cập nhật được trạng thái mới nhất.",
            "Could not refresh voucher status.",
          )}
        </p>
      )}
      <div className="vouchers-tabs-bar">
        {(Object.keys(tabs) as Tab[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            className={"vouchers-tab-btn" + (tab === key ? " is-active" : "")}
            onClick={() => {
              setTab(key);
              setPage(1);
            }}
          >
            {tabs[key]} ({groups[key].length})
          </button>
        ))}
      </div>
      <div className="wallet-tools" onChange={() => setPage(1)}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tx(
            "Tìm mã, tên voucher hoặc shop",
            "Search code, voucher or shop",
          )}
          aria-label={tx("Tìm voucher", "Search vouchers")}
        />
        <select
          aria-label={tx("Loại voucher", "Voucher type")}
          value={kind}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="">{tx("Tất cả loại", "All types")}</option>
          <option value="discount">{tx("Giảm giá", "Discount")}</option>
          <option value="shipping">{tx("Vận chuyển", "Shipping")}</option>
        </select>
        <select
          aria-label={tx("Nguồn voucher", "Issuer")}
          value={issuer}
          onChange={(e) => setIssuer(e.target.value)}
        >
          <option value="">{tx("Tất cả nguồn", "All issuers")}</option>
          <option value="SHOP">{tx("Mã shop", "Shop")}</option>
          <option value="PLATFORM">{tx("Mã sàn", "Platform")}</option>
        </select>
        <select
          aria-label={tx("Sắp xếp", "Sort")}
          value={sort}
          onChange={(e) => setSort(e.target.value)}
        >
          <option value="expiry">
            {tx("Hết hạn sớm nhất", "Earliest expiry")}
          </option>
          <option value="new">{tx("Mới nhận nhất", "Recently saved")}</option>
          <option value="value">
            {tx("Giảm nhiều nhất", "Highest savings")}
          </option>
          <option value="min">
            {tx("Đơn tối thiểu thấp nhất", "Lowest minimum")}
          </option>
        </select>
      </div>
      {!rows.length && (
        <div className="wallet-empty" role="status">
          {tx(
            "Không có voucher phù hợp trong mục này.",
            "No matching vouchers here.",
          )}
          {(query || kind || issuer) && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setKind("");
                setIssuer("");
                setPage(1);
              }}
            >
              {tx("Xóa bộ lọc", "Clear filters")}
            </button>
          )}
        </div>
      )}
      <div className="voucher-rich-grid">
        {rows.slice((current - 1) * pageSize, current * pageSize).map((v) => {
          const usable = !failed && walletState(v, now) === "AVAILABLE";
          return (
            <article
              key={v.id}
              className="voucher-ticket-box"
              data-usable={usable}
            >
              <div className="voucher-col-content">
                <div className="voucher-content-top">
                  <div className="wallet-meta">
                    <span className="voucher-badge-chip">{v.code}</span>
                    {expiry(v)}
                  </div>
                  <h3 className="voucher-rich-title">{headline(v)}</h3>
                  <span>{formatVoucherSubtitle(v, locale)}</span>
                  <span>
                    {source(v)} · {scope(v)}
                  </span>
                  {usable && v.perUserLimit > 1 && (
                    <span>
                      {tx("Còn ", "Remaining: ")}
                      {v.perUserLimit - (v.usedByMeCount ?? 0)}/{v.perUserLimit}{" "}
                      {tx("lượt", "uses")}
                    </span>
                  )}
                  {v.claimNote && (
                    <span>
                      {tx("Lời nhắn: ", "Note: ")}
                      {v.claimNote}
                    </span>
                  )}
                </div>
                <div className="voucher-content-bottom">
                  <button
                    type="button"
                    className="wallet-link"
                    onClick={() => setDetailId(v.id)}
                  >
                    {tx("Điều kiện", "Conditions")}
                  </button>
                  {usable && (
                    <Link className="voucher-btn-claim" href="/checkout">
                      {tx("Dùng ngay", "Use now")}
                    </Link>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {pages > 1 && (
        <nav
          className="wallet-pages"
          aria-label={tx("Trang voucher", "Voucher pages")}
        >
          <button
            type="button"
            disabled={current === 1}
            onClick={() => setPage(current - 1)}
          >
            {tx("Trước", "Previous")}
          </button>
          <span>
            {current} / {pages}
          </span>
          <button
            type="button"
            disabled={current === pages}
            onClick={() => setPage(current + 1)}
          >
            {tx("Sau", "Next")}
          </button>
        </nav>
      )}
      <dialog
        className="wallet-dialog"
        ref={dialog}
        aria-labelledby="voucher-conditions"
        onClose={() => setDetailId(null)}
      >
        {detail && (
          <>
            <h2 id="voucher-conditions">
              {tx("Điều kiện sử dụng", "Conditions")} · {detail.code}
            </h2>
            <strong>{headline(detail)}</strong>
            <p>{formatVoucherSubtitle(detail, locale)}</p>
            <p>
              {source(detail)} · {scope(detail)}
            </p>
            <p>
              {date(detail.startsAt)} – {date(detail.endsAt)}
            </p>
            <p>
              {states[walletState(detail, now)]} · {tx("Đã dùng", "Used")}{" "}
              {detail.usedByMeCount ?? 0}/{detail.perUserLimit}
            </p>
            <p>{detail.description[locale] || detail.description.vi}</p>
            <form method="dialog">
              <button className="voucher-btn-claim">
                {tx("Đóng", "Close")}
              </button>
            </form>
          </>
        )}
      </dialog>
    </section>
  );
}
