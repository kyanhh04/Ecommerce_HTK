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
