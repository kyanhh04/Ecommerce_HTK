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

import { useCallback } from "react";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

export interface CartToastData {
  skuId: string;
  productName: string;
  variantName: string;
  quantity: number;
}

export function useCartToast(durationMs = 3000) {
  const { tx } = useI18n();

  const showCartToast = useCallback(
    (data: CartToastData) => {
      const detailParts = [
        `${data.quantity} × ${data.productName}`,
        data.variantName && data.variantName !== "Mặc định"
          ? `(${data.variantName})`
          : "",
      ].filter(Boolean);

      toast.success(tx("Đã thêm vào giỏ", "Added to cart"), {
        description: detailParts.join(" "),
        durationMs,
        action: {
          label: tx("Xem giỏ hàng", "View cart"),
          href: `/cart?skuId=${encodeURIComponent(data.skuId)}`,
        },
      });
    },
    [durationMs, tx],
  );

  return { cartToast: null as CartToastData | null, showCartToast };
}

export function CartAddedToast({
  toast: _toast,
}: {
  toast: CartToastData | null;
}) {
  void _toast;
  // Rendered globally by <ToastHost /> in RootLayout for unified site-wide notifications.
  return null;
}
