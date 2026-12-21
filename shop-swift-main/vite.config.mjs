import { defineConfig } from "vite";
import { catalogueSnapshotPlugin } from "./scripts/catalogue-snapshot.mjs";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  plugins: [react(), catalogueSnapshotPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    host: "localhost",
    port: 5173,
    strictPort: false,
    proxy: {
      "/api": {
        target: "http://localhost:9001",
        changeOrigin: true,
      },
      "/uploads": {
        target: "http://localhost:9001",
        changeOrigin: true,
      },
    },
  },
});
