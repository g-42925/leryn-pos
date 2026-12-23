import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  allowedDevOrigins: ["*.vercel.run", "127.0.0.1"],
  output: "standalone",
  /* config options here */
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb', // atau '5mb', '10mb', dll
    },
  },
};

export default nextConfig;
