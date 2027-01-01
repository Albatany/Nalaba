import type { NextConfig } from "next";

// Halaman dibuat statis, jadi skrip awal Next.js tidak bisa memakai nonce. Skrip dari luar tetap ditolak.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Saat lokal tanpa `vercel dev`, teruskan /api ke uvicorn. Di Vercel aturan ini ada di vercel.json.
  async rewrites() {
    return process.env.VERCEL ? [] : [{ source: "/api/:jalur*", destination: "http://127.0.0.1:8000/api/:jalur*" }];
  },
  async headers() {
    return [
      {
        source: "/:jalur*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        source: "/huruf/:berkas*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};

export default nextConfig;
