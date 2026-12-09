import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    server: {
      // Same-origin browser request; server-side forwarding to the Java API.
      proxy: {
        "/ScanInvoice": {
          target: env.INVOICE_API_TARGET || "http://127.0.0.1:8080",
        },
      },
    },
  };
});
