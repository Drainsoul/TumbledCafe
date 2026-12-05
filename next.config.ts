import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

/** Product photos are served from the R2 public URL (or the dev upload route locally). */
const r2PublicUrl = process.env.NEXT_PUBLIC_R2_PUBLIC_URL ? new URL(process.env.NEXT_PUBLIC_R2_PUBLIC_URL) : null;

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // PGlite ships WebAssembly; load it from node_modules at runtime instead of bundling it.
  serverExternalPackages: ["@electric-sql/pglite"],
  images: {
    remotePatterns: [
      ...(r2PublicUrl
        ? [{ protocol: r2PublicUrl.protocol.replace(":", "") as "https" | "http", hostname: r2PublicUrl.hostname, pathname: "/products/**" }]
        : []),
      { protocol: "https", hostname: "images.unsplash.com", pathname: "/photo-*" },
    ],
    localPatterns: [{ pathname: "/api/dev-uploads/**" }],
  },
  turbopack: {
    // Pin the project root: a stray lockfile in a parent folder must not be picked up.
    root: fileURLToPath(new URL(".", import.meta.url)),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
