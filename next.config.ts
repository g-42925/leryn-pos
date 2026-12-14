import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["*.vercel.run"],
  output: "standalone",
  /* config options here */
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb', // atau '5mb', '10mb', dll
    },
  },
};

export default nextConfig;
