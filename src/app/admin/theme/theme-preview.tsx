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
import type { CSSProperties } from "react";
import { themeToCssVariables } from "@/features/user/theme";
import type { ThemeColors } from "@/features/user/types";
import { useI18n } from "@/lib/i18n/client";
import styles from "./theme.module.css";

type ColorKey = keyof ThemeColors;

interface PreviewProps {
  colors: ThemeColors;
  selected: ColorKey;
  labels: Record<string, string>;
  note: string;
  onSelect: (key: ColorKey) => void;
}

export function ThemePreview({ colors, selected, labels, note, onSelect }: PreviewProps) {
  const { tx } = useI18n();
  const highlight = (...keys: ColorKey[]) => keys.includes(selected) || undefined;
  const target = (key: ColorKey, ...related: ColorKey[]) => ({
    type: "button" as const,
    title: labels[key],
    "aria-description": labels[key],
    "data-highlight": highlight(key, ...related),
    onClick: () => onSelect(key),
  });
  const loginHover = selected === "brandPrimaryHover";
  const cartHover = selected === "purchasePrimaryHover";

  return (
    <section className={`admin-card ${styles.preview}`} id="theme-preview">
      <div className="admin-card-header">
        <h2 className="admin-card-title">{tx("Xem trước giao diện", "Storefront preview")}</h2>
        <p>
          {tx(
            "Bấm vào một chi tiết để chỉnh màu tương ứng.",
            "Click a detail to edit its color.",
          )}
        </p>
      </div>
      <div className={styles.shop} style={themeToCssVariables(colors) as CSSProperties}>
        <div className={styles.header} data-highlight={highlight("brandPrimary")}>
          <button {...target("brandPrimary")} data-highlight={undefined} className={styles.logo}>
            HTK
          </button>
          <div className={styles.search} data-highlight={highlight("surface")}>
            <button {...target("surface")} data-highlight={undefined}>
              {tx("Tìm sản phẩm", "Find products")}
            </button>
            <button
              {...target("brandPrimaryHover", "textOnAction")}
              aria-label={tx("Tìm kiếm", "Search")}
            >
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
                <circle cx="10.5" cy="10.5" r="7.5" />
                <path d="m16 16 5 5" />
              </svg>
            </button>
          </div>
        </div>
        <div className={styles.canvas}>
          <button
            {...target("background")}
            className={styles.backdrop}
            aria-label={labels.background}
          />
          <div className={styles.product} data-highlight={highlight("surface", "border")}>
            <button
              {...target("border")}
              data-highlight={undefined}
              className={styles.backdrop}
              aria-label={labels.border}
            />
            <button
              {...target("surface")}
              className={styles.photo}
              data-highlight={undefined}
              aria-label={labels.surface}
            >
              <Image
                src="/images/cart-coffee-arabica.jpg"
                alt={tx("Cà phê Arabica", "Arabica coffee")}
                width={112}
                height={112}
                unoptimized
              />
            </button>
            <div className={styles.details}>
              <button
                {...target("brandSubtle", "border", "brandPrimary")}
                className={styles.badge}
              >
                <span>{tx("Đặc sản", "Specialty")}</span>
              </button>
              <button {...target("textPrimary")} className={styles.name}>
                {tx("Cà phê Arabica", "Arabica coffee")}
              </button>
              <button {...target("textSecondary")} className={styles.sold}>
                {tx("Đã bán 128", "128 sold")}
              </button>
              <button {...target("purchasePrimary")} className={styles.price}>
                185.000₫
              </button>
            </div>
            <div className={styles.buy}>
              <button
                {...target("purchasePrimary", "purchasePrimaryHover")}
                className={cartHover ? styles.darkBuy : undefined}
              >
                {tx("Thêm vào giỏ", "Add to cart")}
                {cartHover && <small>{tx("Khi rê chuột", "On hover")}</small>}
              </button>
              <button {...target("purchasePrimaryHover")} className={styles.darkBuy}>
                {tx("Mua ngay", "Buy now")}
              </button>
            </div>
          </div>
          <div className={styles.account} data-highlight={highlight("surface")}>
            <button
              {...target("brandPrimary", "brandPrimaryHover", "textOnAction")}
              className={loginHover ? styles.loginHover : styles.login}
            >
              {tx("Đăng nhập", "Sign in")}
              {loginHover && <small>{tx("Khi rê chuột", "On hover")}</small>}
            </button>
            <button {...target("success")} className={styles.success}>
              {tx("Thành công", "Success")}
            </button>
            <button {...target("error")} className={styles.error}>
              {tx("Sai mật khẩu", "Wrong password")}
            </button>
          </div>
        </div>
      </div>
      <div className={styles.caption} aria-live="polite">
        <strong>{labels[selected]}</strong>
        <p>{note}</p>
        {(selected === "brandPrimary" || loginHover) && (
          <button type="button" onClick={() => onSelect("textOnAction")}>
            {tx("Chỉnh màu chữ và biểu tượng trên nút", "Edit button text and icons")}
          </button>
        )}
      </div>
    </section>
  );
}
