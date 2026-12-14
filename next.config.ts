import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pm2 menjalankan `next start` dari output standalone (lihat .claude/rules/deploy.md)
  output: "standalone",
  poweredByHeader: false,
  serverExternalPackages: ["mysql2"],
};

export default nextConfig;
