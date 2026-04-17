import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@libsql/client", "drizzle-orm"],
  turbopack: {
    root: __dirname,
    resolveAlias: {
      "@libsql/client": "@libsql/client",
    },
  },
};

export default nextConfig;
