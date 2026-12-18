import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { ChatbotWidget } from "@/components/chatbot-widget";
import { NotificationStream } from "@/features/notification/notification-stream";
import { ToastHost } from "@/components/toast-host";
import { generateThemeCss, getPublicTheme } from "@/features/user/theme";
import { ThemeProvider } from "@/features/user/theme-provider";
import "./globals.css";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700", "800", "900"],
  style: ["normal", "italic"],
  display: "swap",
  variable: "--font-sans",
});

export const metadata: Metadata = {
  title: "HTK · Sàn thương mại điện tử",
  description: "Bộ khung giao diện cho sàn thương mại điện tử nhiều người bán HTK.",
};

export default async function RootLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const { theme } = await getPublicTheme();
  const themeCss = generateThemeCss(theme.colors);

  return (
    <html
      lang="vi"
      className={`${beVietnamPro.className} ${beVietnamPro.variable}`}
    >
      <head>
        <style
          id="dynamic-ui-theme"
          dangerouslySetInnerHTML={{ __html: themeCss }}
        />
      </head>
      <body>
        <ThemeProvider initialTheme={theme}>
          <SiteHeader />
          <main className="site-main">{children}</main>
          <SiteFooter />
          <ChatbotWidget />
          <NotificationStream />
          <ToastHost />
        </ThemeProvider>
      </body>
    </html>
  );
}
