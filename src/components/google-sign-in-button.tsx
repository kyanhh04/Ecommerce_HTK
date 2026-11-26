"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import Script from "next/script";
import { useRouter } from "next/navigation";
import { loginGoogle } from "@/features/user/auth-client";
import { useI18n } from "@/lib/i18n/client";

interface GoogleSignInButtonProps {
  text?: "signin_with" | "signup_with" | "continue_with";
  onSuccess?: () => void;
  onError?: (error: string) => void;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              type?: "standard" | "icon";
              theme?: "outline" | "filled_blue" | "filled_black";
              size?: "large" | "medium" | "small";
              text?: "signin_with" | "signup_with" | "continue_with" | "signin";
              shape?: "rectangular" | "pill" | "circle" | "square";
              logo_alignment?: "left" | "center";
              width?: number | string;
              locale?: string;
            },
          ) => void;
          prompt: (notification?: (notification: unknown) => void) => void;
        };
      };
    };
  }
}

export function GoogleSignInButton({
  text = "continue_with",
  onSuccess,
  onError,
}: GoogleSignInButtonProps) {
  const router = useRouter();
  const { locale, tx } = useI18n();
  const buttonContainerRef = useRef<HTMLDivElement>(null);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [internalError, setInternalError] = useState<string | null>(null);

  // Lưu callback qua ref để tránh re-render kích hoạt lại initialize() của Google
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
    onErrorRef.current = onError;
  });

  const clientId =
    process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    "421172554031-5aqf54sjgmetbv94s642u9rjfo7eie6m.apps.googleusercontent.com";

  const handleCredentialResponse = useCallback(
    async (response: { credential: string }) => {
      if (!response.credential) {
        const msg = tx(
          "Không nhận được mã xác thực Google hợp lệ.",
          "Did not receive a valid Google credential.",
        );
        setInternalError(msg);
        onErrorRef.current?.(msg);
        return;
      }

      setLoading(true);
      setInternalError(null);
      try {
        await loginGoogle(response.credential);
        if (onSuccessRef.current) {
          onSuccessRef.current();
        } else {
          router.push("/");
          router.refresh();
        }
      } catch (err: unknown) {
        const msg =
          err instanceof Error
            ? err.message
            : tx(
                "Đăng nhập Google thất bại trên máy chủ.",
                "Google sign-in failed on the server.",
              );
        setInternalError(msg);
        onErrorRef.current?.(msg);
      } finally {
        setLoading(false);
      }
    },
    [router, tx],
  );

  const initializeGoogle = useCallback(() => {
    if (!window.google || !buttonContainerRef.current) return;

    try {
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: handleCredentialResponse,
        cancel_on_tap_outside: true,
      });

      // Clear previous button element if any
      buttonContainerRef.current.innerHTML = "";

      // Render official Google button
      window.google.accounts.id.renderButton(buttonContainerRef.current, {
        type: "standard",
        theme: "outline",
        size: "large",
        text,
        shape: "rectangular",
        logo_alignment: "left",
        width: 320,
        locale,
      });
    } catch (err) {
      console.error("Failed to initialize Google Identity Services:", err);
    }
  }, [clientId, text, locale, handleCredentialResponse]);

  // Khởi tạo Google button khi script sẵn sàng hoặc đã có sẵn trên window
  useEffect(() => {
    if (typeof window !== "undefined" && window.google) {
      initializeGoogle();
    }
  }, [scriptLoaded, initializeGoogle]);

  return (
    <>
      <Script
        id="google-identity-services"
        onLoad={() => {
          setScriptLoaded(true);
        }}
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
      />

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          width: "100%",
          gap: "8px",
        }}
      >
        {loading && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "0.86rem",
              color: "var(--brand)",
              fontWeight: 600,
            }}
          >
            <span
              className="spinner"
              style={{
                borderColor: "var(--brand)",
                borderTopColor: "transparent",
              }}
            />
            <span>
              {tx(
                "Đang xác thực tài khoản Google với hệ thống...",
                "Verifying your Google account...",
              )}
            </span>
          </div>
        )}

        {internalError && (
          <div
            style={{
              padding: "8px 12px",
              background: "#fef2f2",
              border: "1px solid #fecaca",
              borderRadius: "8px",
              color: "#b91c1c",
              fontSize: "0.82rem",
              textAlign: "center",
              width: "100%",
            }}
          >
            {internalError}
          </div>
        )}

        {/* Official Google Button Render Target */}
        <div
          id="google-signin-target"
          ref={buttonContainerRef}
          style={{
            minHeight: "44px",
            display: "flex",
            justifyContent: "center",
            width: "100%",
          }}
        />
      </div>
    </>
  );
}
