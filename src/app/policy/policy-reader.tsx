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
import type {
  SellerPolicyDocument,
  SellerPolicyKey,
} from "@/features/seller/seller-policies";
import { useI18n } from "@/lib/i18n/client";
import styles from "./policy.module.css";

export function PolicyReader({ doc }: { doc: SellerPolicyDocument }) {
  const { locale, t, tx } = useI18n();
  const groups: { title: string; links: [SellerPolicyKey, string][] }[] = [
    {
      title: t("footer.useful_links"),
      links: [
        ["about-us", t("footer.about_us")],
        ["review-policy", t("footer.review_policy")],
        ["operating-rules", t("footer.operating_rules")],
        ["terms-of-service", t("footer.terms")],
        ["privacy-policy", t("footer.privacy_policy")],
      ],
    },
    {
      title: t("footer.customers_partners"),
      links: [
        ["cod-support", t("footer.cod_support")],
        [
          "packaging-standards",
          tx("Đóng gói và kiểm hàng", "Packing and inspection"),
        ],
        ["for-sellers", t("footer.for_sellers")],
        ["contact-support", t("footer.contact_support")],
      ],
    },
  ];
  const actions: Partial<Record<SellerPolicyKey, [string, string][]>> = {
    "about-us": [["/shops", tx("Khám phá gian hàng", "Explore shops")]],
    "contact-support": [
      ["tel:19006868", tx("Gọi 1900 6868", "Call 1900 6868")],
      ["/messages", tx("Mở tin nhắn", "Open messages")],
      ["/account/orders", tx("Xem đơn mua", "View orders")],
    ],
    "cod-support": [
      ["/account/orders", tx("Xem đơn mua", "View orders")],
      [
        "/policy/packaging-standards",
        tx("Quy định kiểm hàng", "Inspection rules"),
      ],
    ],
    "for-sellers": [
      ["/seller/register", tx("Đăng ký gian hàng", "Register your shop")],
      ["/seller", tx("Kênh người bán", "Seller Center")],
    ],
    "review-policy": [["/policy/contact-support", t("footer.contact_support")]],
    "operating-rules": [["/policy/for-sellers", t("footer.for_sellers")]],
  };
  const links = actions[doc.key];
  return (
    <div className={styles.page} lang={locale}>
      <nav
        className={styles.menu}
        aria-label={tx("Thông tin và hỗ trợ", "Information and support")}
      >
        {groups.map((group) => (
          <div key={group.title}>
            <h2>{group.title}</h2>
            {group.links.map(([key, label]) => (
              <Link
                key={key}
                href={`/policy/${key}`}
                aria-current={doc.key === key ? "page" : undefined}
              >
                {label}
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <article className={styles.article}>
        <header>
          <h1>{doc.title[locale]}</h1>
          <p>{doc.subtitle[locale]}</p>
        </header>
        {doc.sections.map((section) => (
          <section key={section.heading.vi}>
            <h2>{section.heading[locale]}</h2>
            <ul>
              {section.points.map((point) => (
                <li key={point.vi}>{point[locale]}</li>
              ))}
            </ul>
          </section>
        ))}
        {links && (
          <div className={styles.actions}>
            {links.map(([href, label]) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
          </div>
        )}
      </article>
    </div>
  );
}
