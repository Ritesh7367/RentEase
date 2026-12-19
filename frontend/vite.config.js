import process from "node:process";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
const target = process.env.API_TARGET || "http://localhost:8000";
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": { target, changeOrigin: true },
      "/socket.io": { target, ws: true },
    },
  },
});
