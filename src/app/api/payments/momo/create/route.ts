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

import { createHmac, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

interface CreateMomoPaymentBody {
  paymentId?: string;
  amountVnd?: number;
  orderCode?: string;
  orderInfo?: string;
  requestType?: "captureWallet" | "payWithMethod" | "payWithATM";
}

interface MomoCreateResponse {
  resultCode?: number;
  message?: string;
  payUrl?: string;
  deeplink?: string;
  qrCodeUrl?: string;
}

function hmacSha256(secret: string, raw: string): string {
  return createHmac("sha256", secret).update(raw, "utf8").digest("hex");
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as CreateMomoPaymentBody;
    const rawAmount = Math.round(Number(body.amountVnd ?? 0));

    if (!Number.isFinite(rawAmount) || rawAmount < 1000) {
      return NextResponse.json(
        { message: "Số tiền thanh toán MoMo tối thiểu là 1.000₫." },
        { status: 400 }
      );
    }

    if (rawAmount > 50_000_000) {
      return NextResponse.json(
        { message: "Số tiền thanh toán MoMo Sandbox tối đa là 50.000.000₫." },
        { status: 400 }
      );
    }

    const endpoint =
      process.env.MOMO_ENDPOINT?.trim().replace(/\/$/, "") ||
      "https://test-payment.momo.vn";
    const partnerCode = process.env.MOMO_PARTNER_CODE?.trim() || "MOMO";
    const accessKey = process.env.MOMO_ACCESS_KEY?.trim() || "F8BBA842ECF85";
    const secretKey =
      process.env.MOMO_SECRET_KEY?.trim() || "K951B6PE1waDMi640xX08PD3vg6EkVlz";

    const origin =
      request.headers.get("origin") ||
      process.env.NEXT_PUBLIC_APP_URL?.trim() ||
      "http://localhost:5173";

    const orderCode =
      body.orderCode?.trim() || `HTK-${Math.floor(10000 + Math.random() * 90000)}`;
    const paymentId = body.paymentId?.trim();
    const orderId = paymentId || `${orderCode}-${Date.now()}`;
    const requestId = randomUUID();
    const amount = String(rawAmount);
    const orderInfo =
      body.orderInfo?.trim() || `Thanh toan don hang ${orderCode}`;
    const redirectUrl = paymentId
      ? `${origin.replace(/\/$/, "")}/checkout/result?paymentId=${encodeURIComponent(paymentId)}&provider=MOMO&status=SUCCEEDED`
      : `${origin.replace(/\/$/, "")}/checkout/result?provider=MOMO&status=SUCCEEDED`;
    const ipnUrl = `${origin.replace(/\/$/, "")}/api/payments/momo/create`;
    const requestType = body.requestType || "captureWallet";
    const extraData = "";

    const rawSignature =
      `accessKey=${accessKey}&amount=${amount}&extraData=${extraData}` +
      `&ipnUrl=${ipnUrl}&orderId=${orderId}&orderInfo=${orderInfo}` +
      `&partnerCode=${partnerCode}&redirectUrl=${redirectUrl}` +
      `&requestId=${requestId}&requestType=${requestType}`;

    const signature = hmacSha256(secretKey, rawSignature);

    const momoResponse = await fetch(`${endpoint}/v2/gateway/api/create`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        partnerCode,
        accessKey,
        requestId,
        amount: rawAmount,
        orderId,
        orderInfo,
        redirectUrl,
        ipnUrl,
        lang: "vi",
        extraData,
        requestType,
        signature,
      }),
    });

    const data = (await momoResponse.json()) as MomoCreateResponse;

    if (!momoResponse.ok || data.resultCode !== 0 || !data.payUrl) {
      return NextResponse.json(
        {
          message:
            data.message ||
            "Không thể khởi tạo giao dịch MoMo Sandbox. Vui lòng thử lại.",
          resultCode: data.resultCode,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      payUrl: data.payUrl,
      orderId,
      orderCode,
      requestId,
      resultCode: data.resultCode,
    });
  } catch {
    return NextResponse.json(
      { message: "Lỗi kết nối đến cổng thanh toán MoMo Sandbox." },
      { status: 500 }
    );
  }
}
