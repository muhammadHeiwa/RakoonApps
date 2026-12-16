// Konfigurasi pm2. Dijalankan oleh deploy/activate.sh dari folder rilis.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- pm2 membaca CommonJS
const path = require("node:path");

const release = path.resolve(__dirname, "..");

module.exports = {
  apps: [
    {
      name: "rakoonapps",
      cwd: release,
      script: "server.js",
      // .env berada di luar folder rilis: <app>/shared/.env
      node_args: `--env-file=${path.resolve(release, "../../shared/.env")}`,
      // Wajib 1 instance: rate limit disimpan di memori proses.
      exec_mode: "fork",
      instances: 1,
      max_memory_restart: "800M",
      env: {
        NODE_ENV: "production",
        HOSTNAME: "127.0.0.1", // hanya bisa diakses lewat Nginx
        PORT: "3000",
      },
    },
  ],
};
