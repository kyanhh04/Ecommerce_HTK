import type { NextConfig } from "next";

const gatewayUrl = (process.env.GATEWAY_URL ?? "http://localhost:3000").replace(
  /\/$/,
  "",
);
const s3InternalUrl = (
  process.env.S3_INTERNAL_URL ??
  process.env.S3_ENDPOINT ??
  "http://127.0.0.1:9000"
).replace(/\/$/, "");

const extraImageHosts: NonNullable<NextConfig["images"]>["remotePatterns"] = [];
const publicAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
if (publicAppUrl) {
  try {
    const parsed = new URL(publicAppUrl);
    extraImageHosts.push({
      protocol: parsed.protocol.replace(":", "") as "http" | "https",
      hostname: parsed.hostname,
      ...(parsed.port ? { port: parsed.port } : {}),
      pathname: "/**",
    });
  } catch {
    // Ignore malformed NEXT_PUBLIC_APP_URL
  }
}

const isProd = process.env.NODE_ENV === "production";
const socketOrigin = (() => {
  const raw = process.env.NEXT_PUBLIC_MESSAGING_SOCKET_URL?.trim();
  if (!raw) return "";
  try {
    return new URL(raw).origin;
  } catch {
    return "";
  }
})();

const contentSecurityPolicy = [
  "default-src 'self'",
  "media-src 'self' https: http://localhost:9000 http://127.0.0.1:9000",
  `script-src 'self' 'unsafe-inline'${isProd ? "" : " 'unsafe-eval'"} https://accounts.google.com`,
  "style-src 'self' 'unsafe-inline' https://accounts.google.com",
  `img-src 'self' data: blob: https:${isProd ? "" : " http://localhost:9000 http://127.0.0.1:9000"}`,
  "font-src 'self' data:",
  `connect-src 'self' ws: wss: https://accounts.google.com${isProd ? "" : " http://localhost:3000 ws://localhost:3000 http://127.0.0.1:3000 ws://127.0.0.1:3000"}${socketOrigin ? ` ${socketOrigin}` : ""}`,
  "frame-src 'self' https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
  "form-action 'self'",
].join("; ");

const nextConfig: NextConfig = {
  output: "standalone",
  compress: true,
  poweredByHeader: false,
  images: {
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
        port: "9000",
        pathname: "/**",
      },
      {
        protocol: "http",
        hostname: "127.0.0.1",
        port: "9000",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
      ...extraImageHosts,
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          ...(isProd
            ? [
                {
                  key: "Strict-Transport-Security",
                  value: "max-age=31536000; includeSubDomains",
                },
              ]
            : []),
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/v1/:path*",
        destination: `${gatewayUrl}/v1/:path*`,
      },
      {
        source: "/ecommerce-media/:path*",
        destination: `${s3InternalUrl}/ecommerce-media/:path*`,
      },
    ];
  },
};

export default nextConfig;
