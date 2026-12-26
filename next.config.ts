import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Mark prisma/client as server-only so it's never bundled client-side
  serverExternalPackages: ["@prisma/client", "prisma"],

  // Compression and security headers
  compress: true,
  poweredByHeader: false,

  // Strict mode for better React development
  reactStrictMode: true,

  // Allow dev origins for ngrok tunnels & production domain
  allowedDevOrigins: [
    "geosales.colorhutbd.xyz",
    "*.colorhutbd.xyz",
    "localhost:3010",
    "localhost:3000",
  ],

  // Allow production domain and local origins for Server Actions
  experimental: {
    // Let `next dev` point out security upgrades for Next.js
    agentUpgrade: "security",
    serverActions: {
      allowedOrigins: [
        "geosales.colorhutbd.xyz",
        "*.colorhutbd.xyz",
        "localhost:3010",
        "localhost:3000",
      ],
    },
  },

  // Image optimization domains (add map providers here in Phase 4/5)
  images: {
    remotePatterns: [],
  },
};

export default nextConfig;
