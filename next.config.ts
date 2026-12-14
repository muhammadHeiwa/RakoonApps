import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pm2 menjalankan `next start` dari output standalone (lihat .claude/rules/deploy.md)
  output: "standalone",
  poweredByHeader: false,
  serverExternalPackages: ["mysql2", "sharp"],
  experimental: {
    // Bukti pembayaran maks. 10 MB (divalidasi persis di server) + overhead multipart.
    serverActions: { bodySizeLimit: "11mb" },
    // proxy.ts membaca body; tanpa ini body > 10 MB terpotong diam-diam.
    proxyClientMaxBodySize: "11mb",
  },
};

export default nextConfig;
