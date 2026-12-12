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

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  SELLER_POLICY_DOCUMENTS,
  type SellerPolicyKey,
} from "@/features/seller/seller-policies";
import { useI18n } from "@/lib/i18n/client";
import "@/styles/seller-register.css";

const POLICY_TAB_LABELS: Array<{ key: SellerPolicyKey; vi: string; en: string }> = [
  { key: "operating-rules", vi: "Quy chế hoạt động", en: "Operating Rules" },
  { key: "packaging-standards", vi: "Đóng gói & kiểm hàng", en: "Packaging" },
  { key: "cod-support", vi: "Hỗ trợ COD", en: "COD Support" },
  { key: "review-policy", vi: "Kiểm duyệt & đánh giá", en: "Moderation" },
  { key: "terms-of-service", vi: "Điều khoản dịch vụ", en: "Terms" },
  { key: "privacy-policy", vi: "Quyền riêng tư", en: "Privacy" },
  { key: "about-us", vi: "Về HTK", en: "About Us" },
  { key: "contact-support", vi: "Liên hệ hỗ trợ", en: "Support" },
];

function resolvePolicyKey(raw: string | null): SellerPolicyKey {
  if (raw && raw in SELLER_POLICY_DOCUMENTS) {
    return raw as SellerPolicyKey;
  }
  return "operating-rules";
}

function PolicyPageContent() {
  const { locale, tx } = useI18n();
  const searchParams = useSearchParams();
  const initialDoc = resolvePolicyKey(searchParams.get("doc"));
  const [activeDoc, setActiveDoc] = useState<SellerPolicyKey>(initialDoc);

  const doc = SELLER_POLICY_DOCUMENTS[activeDoc];
  const lang = locale === "en" ? "en" : "vi";

  return (
    <div className="seller-reg-page">
      <div className="seller-reg-container">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Link className="seller-reg-btn-cancel" href="/">
              {tx("← Trang chủ", "← Home")}
            </Link>
            <Link className="seller-reg-btn-cancel" href="/seller/register">
              {tx("Đăng ký gian hàng", "Shop registration")}
            </Link>
          </div>
          <div className="seller-policy-tabs" role="tablist">
            {POLICY_TAB_LABELS.map((tab) => (
              <button
                aria-selected={activeDoc === tab.key}
                className={`seller-policy-tab ${activeDoc === tab.key ? "is-active" : ""}`}
                key={tab.key}
                onClick={() => setActiveDoc(tab.key)}
                role="tab"
                type="button"
              >
                {tab[lang]}
              </button>
            ))}
          </div>
        </div>

        <article className="seller-reg-card seller-policy-article">
          <header className="seller-policy-header">
            <span className="seller-policy-badge">{doc.updatedAt[lang]}</span>
            <h1 className="seller-policy-title">{doc.title[lang]}</h1>
            <p className="seller-policy-subtitle">{doc.subtitle[lang]}</p>
          </header>

          <div className="seller-policy-sections">
            {doc.sections.map((section) => (
              <section
                className="seller-policy-section"
                key={section.heading.vi}
              >
                <h2>{section.heading[lang]}</h2>
                <ul>
                  {section.points.map((point) => (
                    <li key={point.vi}>{point[lang]}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </article>
      </div>
    </div>
  );
}

export default function PolicyPage() {
  return (
    <Suspense fallback={<div className="seller-reg-page" />}>
      <PolicyPageContent />
    </Suspense>
  );
}
