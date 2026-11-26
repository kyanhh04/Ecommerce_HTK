import { NextResponse } from "next/server";
import nodemailer from "nodemailer";

declare global {
  var __emailOtpStore:
      | Map<string, { otp: string; expiresAt: number }>
      | undefined;
}

if (!globalThis.__emailOtpStore) {
  globalThis.__emailOtpStore = new Map();
}

const otpStore = globalThis.__emailOtpStore;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string };
    const cleanEmail = String(body.email || "")
        .toLowerCase()
        .trim();

    if (!cleanEmail || !cleanEmail.includes("@")) {
      return NextResponse.json(
          { error: "Địa chỉ email không hợp lệ" },
          { status: 400 },
      );
    }

    // Generate random 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    otpStore.set(cleanEmail, {
      otp,
      expiresAt: Date.now() + 5 * 60 * 1000, // 5 mins
    });

    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;

    if (!smtpUser || !smtpPass) {
      console.error("Missing SMTP_USER or SMTP_PASS environment variables");
      return NextResponse.json(
          { error: "Lỗi cấu hình máy chủ gửi email." },
          { status: 500 },
      );
    }

    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from: `"HTK E-Commerce" <${smtpUser}>`,
      to: cleanEmail,
      subject: `[HTK] Mã xác thực OTP cập nhật email: ${otp}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #0f766e; margin-top: 0;">Xác thực thay đổi Email tại HTK</h2>
          <p style="color: #334155; font-size: 14px; line-height: 1.6;">
            Bạn vừa yêu cầu thay đổi địa chỉ email trên hệ thống sàn thương mại điện tử HTK. Vui lòng nhập mã xác thực OTP dưới đây:
          </p>
          <div style="background: #f1f5f9; padding: 16px; text-align: center; border-radius: 6px; margin: 24px 0;">
            <span style="font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #0f766e;">${otp}</span>
          </div>
          <p style="color: #64748b; font-size: 13px;">
            Mã này có hiệu lực trong vòng <strong>5 phút</strong>. Tuyệt đối không chia sẻ mã này cho bất kỳ ai.
          </p>
        </div>
      `,
    });

    return NextResponse.json({
      success: true,
      message: `Đã gửi mã xác nhận đến hộp thư ${cleanEmail}`,
    });
  } catch (err) {
    console.error("Error sending email OTP:", err);
    return NextResponse.json(
        { error: "Không thể gửi email OTP. Vui lòng kiểm tra lại địa chỉ email." },
        { status: 500 },
    );
  }
}