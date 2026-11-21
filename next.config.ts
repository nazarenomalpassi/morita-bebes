import type { NextConfig } from "next";

// Store images are served by the Supabase instance the app points to (Supabase
// cloud before the move, the Railway instance after it).
const storageHosts = new Set(["hhymxkuvtcgabaeekplc.supabase.co"]);
try {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) storageHosts.add(new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname);
} catch {
  // Invalid URL: keep the default host only.
}

const nextConfig: NextConfig = {
  devIndicators: false,
  images: {
    remotePatterns: [...storageHosts].map((hostname) => ({
      protocol: "https" as const,
      hostname,
      pathname: "/storage/v1/object/public/store-media/**",
    })),
  },
  outputFileTracingIncludes: {
    "/api/ventas/**": [
      "./public/brand/**/*",
    ],
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }],
      },
    ];
  },
};

export default nextConfig;
