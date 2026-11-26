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

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/client";

export interface CartToastData {
  productName: string;
  variantName: string;
  quantity: number;
}

export function useCartToast(durationMs = 2200) {
  const [cartToast, setCartToast] = useState<CartToastData | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showCartToast = useCallback(
    (data: CartToastData) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setCartToast(data);
      timerRef.current = setTimeout(() => {
        setCartToast(null);
        timerRef.current = null;
      }, durationMs);
    },
    [durationMs],
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  return { cartToast, showCartToast };
}

export function CartAddedToast({ toast }: { toast: CartToastData | null }) {
  const { tx } = useI18n();
  if (!toast) return null;

  return (
    <div aria-live="polite" className="shopee-center-toast" role="status">
      <div className="shopee-toast-icon">
        <svg
          fill="none"
          height="24"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.5"
          viewBox="0 0 24 24"
          width="24"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
      <div className="shopee-toast-content">
        <span className="shopee-toast-text">
          {tx("Đã thêm vào giỏ hàng", "Added to cart")}
        </span>
        <span className="shopee-toast-subtext">
          {toast.quantity} × {toast.productName} ({toast.variantName})
        </span>
      </div>
    </div>
  );
}

