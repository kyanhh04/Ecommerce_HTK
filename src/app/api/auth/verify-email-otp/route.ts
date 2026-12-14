import { NextResponse } from "next/server";
import {
  consumeRateLimit,
  extractClientIp,
  isValidEmailAddress,
  requireAuthenticatedGatewayUser,
  verifyStoredEmailOtp,
} from "@/lib/server/email-otp-security";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function POST(req: Request) {
  try {
    const user = await requireAuthenticatedGatewayUser(req);
    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để thực hiện thao tác này." },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    const ip = extractClientIp(req);
    const ipLimit = consumeRateLimit(`verify:ip:${ip}`, 20, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          error: `Bạn thử quá nhiều lần. Vui lòng đợi ${ipLimit.retryAfterSeconds} giây.`,
        },
        {
          status: 429,
          headers: {
            ...NO_STORE_HEADERS,
            "Retry-After": String(ipLimit.retryAfterSeconds),
          },
        },
      );
    }

    const userLimit = consumeRateLimit(
      `verify:user:${user.userId}`,
      15,
      15 * 60 * 1000,
    );
    if (!userLimit.allowed) {
      return NextResponse.json(
        {
          error: `Bạn thử quá nhiều lần. Vui lòng đợi ${userLimit.retryAfterSeconds} giây.`,
        },
        {
          status: 429,
          headers: {
            ...NO_STORE_HEADERS,
            "Retry-After": String(userLimit.retryAfterSeconds),
          },
        },
      );
    }

    const body = (await req.json().catch(() => null)) as {
      email?: unknown;
      otp?: unknown;
    } | null;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Dữ liệu yêu cầu không hợp lệ." },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const cleanEmail = String(body.email || "")
      .toLowerCase()
      .trim();
    const cleanOtp = String(body.otp || "").trim();

    if (!isValidEmailAddress(cleanEmail) || !/^\d{6}$/.test(cleanOtp)) {
      return NextResponse.json(
        { error: "Email hoặc mã OTP 6 chữ số không hợp lệ." },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const result = verifyStoredEmailOtp(user.userId, cleanEmail, cleanOtp);
    if (!result.ok) {
      if (result.reason === "EXPIRED") {
        return NextResponse.json(
          { error: "Mã OTP đã hết hạn (sau 5 phút). Vui lòng gửi lại mã mới." },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
      if (result.reason === "LOCKED") {
        return NextResponse.json(
          {
            error:
              "Bạn đã nhập sai quá 5 lần. Mã OTP đã bị hủy, vui lòng yêu cầu mã mới.",
          },
          { status: 429, headers: NO_STORE_HEADERS },
        );
      }
      if (result.reason === "INVALID") {
        return NextResponse.json(
          {
            error: `Mã OTP không chính xác (còn ${result.attemptsRemaining} lần thử).`,
          },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
      return NextResponse.json(
        {
          error:
            "Mã OTP không tồn tại hoặc đã hết hạn. Vui lòng bấm gửi lại mã mới.",
        },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: "Xác thực mã OTP thành công!",
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { error: "Lỗi xác thực mã OTP. Vui lòng thử lại sau." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
