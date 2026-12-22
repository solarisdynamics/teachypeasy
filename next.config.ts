import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: {
    serverActions: {
      bodySizeLimit: "95mb",
    },
  },
  outputFileTracingRoot: process.cwd(),
};

initOpenNextCloudflareForDev();

export default nextConfig;