import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import {
  consumeRateLimit,
  extractClientIp,
  isValidEmailAddress,
  issueEmailOtp,
  requireAuthenticatedGatewayUser,
} from "@/lib/server/email-otp-security";

type SmtpTransporter = ReturnType<typeof nodemailer.createTransport>;

declare global {
  var __emailOtpTransporterCache:
    | { key: string; transporter: SmtpTransporter }
    | undefined;
}

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

function getSmtpTransporter(
  smtpUser: string,
  smtpPass: string,
): SmtpTransporter {
  const cacheKey = `${smtpUser}:${smtpPass.length}`;
  if (globalThis.__emailOtpTransporterCache?.key === cacheKey) {
    return globalThis.__emailOtpTransporterCache.transporter;
  }
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });
  globalThis.__emailOtpTransporterCache = { key: cacheKey, transporter };
  return transporter;
}

function rateLimitResponse(retryAfterSeconds: number) {
  return NextResponse.json(
    {
      error: `Bạn thao tác quá nhanh. Vui lòng thử lại sau ${retryAfterSeconds} giây.`,
    },
    {
      status: 429,
      headers: {
        ...NO_STORE_HEADERS,
        "Retry-After": String(retryAfterSeconds),
      },
    },
  );
}

export async function POST(req: Request) {
  try {
    const user = await requireAuthenticatedGatewayUser(req);
    if (!user) {
      return NextResponse.json(
        { error: "Vui lòng đăng nhập để thực hiện thao tác này." },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    const body = (await req.json().catch(() => null)) as {
      email?: unknown;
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

    if (!isValidEmailAddress(cleanEmail)) {
      return NextResponse.json(
        { error: "Địa chỉ email không hợp lệ" },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    const ip = extractClientIp(req);
    const ipLimit = consumeRateLimit(`send:ip:${ip}`, 10, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      return rateLimitResponse(ipLimit.retryAfterSeconds);
    }

    const userLimit = consumeRateLimit(
      `send:user:${user.userId}`,
      5,
      15 * 60 * 1000,
    );
    if (!userLimit.allowed) {
      return rateLimitResponse(userLimit.retryAfterSeconds);
    }

    const pairLimit = consumeRateLimit(
      `send:pair:${user.userId}:${cleanEmail}`,
      1,
      60 * 1000,
    );
    if (!pairLimit.allowed) {
      return rateLimitResponse(pairLimit.retryAfterSeconds);
    }

    const smtpUser = process.env.SMTP_USER || process.env.GMAIL_USER;
    const smtpPass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD;

    if (!smtpUser || !smtpPass) {
      console.error(
        "Missing SMTP_USER/GMAIL_USER or SMTP_PASS/GMAIL_APP_PASSWORD environment variables",
      );
      return NextResponse.json(
        { error: "Lỗi cấu hình máy chủ gửi email." },
        { status: 500, headers: NO_STORE_HEADERS },
      );
    }

    const otp = issueEmailOtp(user.userId, cleanEmail);
    const transporter = getSmtpTransporter(smtpUser, smtpPass);

    await transporter.sendMail({
      from: `"HTK Shop" <${smtpUser}>`,
      replyTo: smtpUser,
      to: cleanEmail,
      subject: "Mã xác nhận thay đổi địa chỉ email - HTK",
      text: [
        "Xin chào,",
        "",
        "Bạn vừa yêu cầu thay đổi địa chỉ email cho tài khoản tại HTK.",
        `Mã xác nhận của bạn là: ${otp}`,
        "",
        "Mã có hiệu lực trong 5 phút. Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email này.",
        "",
        "Trân trọng,",
        "Đội ngũ HTK",
      ].join("\n"),
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; color: #334155;">
          <h2 style="color: #0f766e; margin-top: 0;">Xác nhận thay đổi email</h2>
          <p style="font-size: 14px; line-height: 1.6;">
            Xin chào, bạn vừa yêu cầu thay đổi địa chỉ email cho tài khoản tại HTK. Vui lòng nhập mã xác nhận bên dưới để tiếp tục:
          </p>
          <div style="background: #f1f5f9; padding: 16px; text-align: center; border-radius: 6px; margin: 20px 0;">
            <span style="font-size: 30px; font-weight: bold; letter-spacing: 6px; color: #0f766e;">${otp}</span>
          </div>
          <p style="color: #64748b; font-size: 13px; line-height: 1.5;">
            Mã có hiệu lực trong <strong>5 phút</strong>. Nếu bạn không thực hiện yêu cầu này, bạn có thể bỏ qua email này.
          </p>
          <p style="color: #94a3b8; font-size: 12px; margin-bottom: 0;">
            Trân trọng,<br />Đội ngũ HTK
          </p>
        </div>
      `,
    });

    return NextResponse.json(
      {
        success: true,
        message: `Đã gửi mã xác nhận đến hộp thư ${cleanEmail}`,
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch {
    return NextResponse.json(
      { error: "Không thể gửi email OTP. Vui lòng kiểm tra lại địa chỉ email." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
