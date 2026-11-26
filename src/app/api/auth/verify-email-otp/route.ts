import { NextResponse } from "next/server";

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
    const body = (await req.json()) as { email?: string; otp?: string };
    const cleanEmail = String(body.email || "")
      .toLowerCase()
      .trim();
    const cleanOtp = String(body.otp || "").trim();

    const record = otpStore.get(cleanEmail);
    if (!record) {
      return NextResponse.json(
        {
          error:
            "Mã OTP không tồn tại hoặc đã hết hạn. Vui lòng bấm gửi lại mã mới.",
        },
        { status: 400 },
      );
    }

    if (Date.now() > record.expiresAt) {
      otpStore.delete(cleanEmail);
      return NextResponse.json(
        { error: "Mã OTP đã hết hạn (sau 5 phút). Vui lòng gửi lại mã mới." },
        { status: 400 },
      );
    }

    if (record.otp !== cleanOtp) {
      return NextResponse.json(
        {
          error:
            "Mã OTP không chính xác. Vui lòng kiểm tra lại email nhận mã.",
        },
        { status: 400 },
      );
    }

    // OTP correct -> remove consumed OTP
    otpStore.delete(cleanEmail);

    return NextResponse.json({
      success: true,
      message: "Xác thực mã OTP thành công!",
    });
  } catch (err) {
    console.error("Error verifying email OTP:", err);
    return NextResponse.json(
      { error: "Lỗi xác thực mã OTP. Vui lòng thử lại sau." },
      { status: 500 },
    );
  }
}
