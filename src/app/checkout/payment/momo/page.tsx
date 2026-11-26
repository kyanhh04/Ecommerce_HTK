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

import { cookies } from "next/headers";
import { Suspense } from "react";
import { MomoPaymentView } from "@/features/payment/momo-payment-view";
import "@/styles/payment-gateway.css";

export const metadata = {
  title: "Thanh toán qua Ví MoMo",
  description: "Quét mã QR hoặc thanh toán trực tiếp qua Ví điện tử MoMo.",
};

export default async function MomoPaymentPage() {
  const cookieStore = await cookies();
  const isEn = cookieStore.get("locale")?.value === "en";

  return (
    <Suspense
      fallback={
        <div style={{ padding: 32, textAlign: "center" }}>
          {isEn ? "Loading..." : "Đang tải..."}
        </div>
      }
    >
      <MomoPaymentView />
    </Suspense>
  );
}

