import type { NextConfig } from "next";

const server = process.env.NEXT_GAME_SERVER === "1" || process.env.NODE_ENV === "development";

const nextConfig: NextConfig = {
  ...(server ? {} : { output: "export" }),
  // Server-only APIs are excluded from the static game bundle; opt in with NEXT_GAME_SERVER=1.
  pageExtensions: server ? ["tsx", "ts", "jsx", "js", "server.ts"] : ["tsx", "ts", "jsx", "js"],
  images: { unoptimized: true },
  assetPrefix: "./",
};

export default nextConfig;
