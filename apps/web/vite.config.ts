import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src")
    }
  },
  server: {
    host: true,
    port: Number(process.env.WEB_PORT ?? 45179),
    allowedHosts: true
  },
  preview: {
    host: true,
    port: Number(process.env.WEB_PORT ?? 45179),
    allowedHosts: true
  }
});
