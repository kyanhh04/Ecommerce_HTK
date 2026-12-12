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

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";

export function SiteFooter() {
  const pathname = usePathname();
  const { locale, t, tx } = useI18n();

  // Hide footer on login, register, admin portal, and dedicated checkout screens
  if (
    pathname === "/login" ||
    pathname === "/register" ||
    pathname?.startsWith("/login/") ||
    pathname?.startsWith("/register/") ||
    pathname?.startsWith("/admin") ||
    pathname === "/checkout" ||
    pathname?.startsWith("/checkout/") ||
    pathname?.startsWith("/checkouts/") ||
    (pathname?.startsWith("/seller") && pathname !== "/seller/register")
  ) {
    return null;
  }

  return (
    <footer aria-label={t("footer.aria")} className="craft-footer">
      <div className="craft-footer-main">
        <div className="craft-footer-inner">
          {/* Column 1: Brand Info (Góc trái bên dưới) */}
          <div className="craft-footer-col craft-footer-brand-col">
            <h3 className="craft-footer-brand-title">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="craft-brand-store-icon"
              >
                <path d="m2 7 4.41-4.41A2 2 0 0 1 7.83 2h8.34a2 2 0 0 1 1.42.59L22 7" />
                <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                <path d="M15 22v-4a2 2 0 0 0-2-2h-2a2 2 0 0 0-2 2v4" />
                <path d="M2 7h20" />
              </svg>
              <span>HTK SHOP</span>
            </h3>
            <p className="craft-footer-brand-desc">{t("footer.brand_desc")}</p>
            <div className="craft-footer-carrier-row">
              <span className="carrier-label">{t("footer.carrier_label")}</span>
              <div className="carrier-pills-wrap">
                <span className="carrier-pill-tag">VNPost</span>
                <span className="carrier-pill-tag">Viettel Post</span>
              </div>
            </div>
          </div>

          {/* Column 2: Liên kết hữu ích */}
          <div className="craft-footer-col">
            <h4 className="craft-footer-col-title">{t("footer.useful_links")}</h4>
            <ul className="craft-footer-links">
              <li>
                <Link href="/policy?doc=about-us">{t("footer.about_us")}</Link>
              </li>
              <li>
                <Link href="/policy?doc=review-policy">{t("footer.review_policy")}</Link>
              </li>
              <li>
                <Link href="/policy?doc=operating-rules">{t("footer.operating_rules")}</Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Khách hàng & Đối tác */}
          <div className="craft-footer-col">
            <h4 className="craft-footer-col-title">{t("footer.customers_partners")}</h4>
            <ul className="craft-footer-links">
              <li>
                <Link href="/policy?doc=cod-support">{t("footer.cod_support")}</Link>
              </li>
              <li>
                <Link href="/seller">{t("footer.for_sellers")}</Link>
              </li>
              <li>
                <Link href="/policy?doc=contact-support">{t("footer.contact_support")}</Link>
              </li>
            </ul>
          </div>

          {/* Column 4: Cam kết đồng kiểm */}
          <div className="craft-footer-col">
            <h4 className="craft-footer-col-title">{t("footer.inspection_title")}</h4>
            <p
              className="craft-footer-brand-desc"
              style={{ marginBottom: "12px" }}
            >
              {t("footer.inspection_desc")}
            </p>
            <div className="craft-inspection-commit-badge">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10" />
                <path d="m9 12 2 2 4-4" />
              </svg>
              <span>{t("footer.buyer_protection_badge")}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Copyright Strip */}
      <div className="craft-footer-bottom">
        <div className="craft-footer-bottom-inner">
          <p className="craft-copyright-text">
            {tx(
              "© 2026 HTK SHOP. Nền tảng thương mại điện tử đa người bán uy tín tại Việt Nam. Hỗ trợ COD toàn quốc.",
              "© 2026 HTK SHOP. Trusted multi-seller e-commerce marketplace in Vietnam. Nationwide COD supported.",
            )}
          </p>
          <div className="craft-footer-bottom-links">
            <span>
              {locale === "en"
                ? "Vietnam e-Commerce Standard"
                : "Tiêu chuẩn e-Commerce Việt Nam"}
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
