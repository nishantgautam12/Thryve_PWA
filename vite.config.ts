import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, process.cwd(), "");
  const read = (...keys: string[]) => {
    for (const key of keys) {
      const value = process.env[key] ?? fileEnv[key];
      if (value && value.trim()) return value.trim();
    }
    return "";
  };

  // Expose ONLY public Firebase Web App client config keys (never Admin secrets).
  // Supports both VITE_FIREBASE_* and non-prefixed FIREBASE_* variable names.
  return {
    plugins: [react()],
    server: { host: "0.0.0.0", port: 5173 },
    define: {
      "import.meta.env.VITE_FIREBASE_API_KEY": JSON.stringify(
        read("VITE_FIREBASE_API_KEY", "FIREBASE_API_KEY"),
      ),
      "import.meta.env.VITE_FIREBASE_AUTH_DOMAIN": JSON.stringify(
        read("VITE_FIREBASE_AUTH_DOMAIN", "FIREBASE_AUTH_DOMAIN"),
      ),
      "import.meta.env.VITE_FIREBASE_PROJECT_ID": JSON.stringify(
        read("VITE_FIREBASE_PROJECT_ID", "FIREBASE_PROJECT_ID"),
      ),
      "import.meta.env.VITE_FIREBASE_STORAGE_BUCKET": JSON.stringify(
        read("VITE_FIREBASE_STORAGE_BUCKET", "FIREBASE_STORAGE_BUCKET"),
      ),
      "import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID": JSON.stringify(
        read("VITE_FIREBASE_MESSAGING_SENDER_ID", "FIREBASE_MESSAGING_SENDER_ID"),
      ),
      "import.meta.env.VITE_FIREBASE_APP_ID": JSON.stringify(
        read("VITE_FIREBASE_APP_ID", "FIREBASE_APP_ID"),
      ),
      "import.meta.env.VITE_FIREBASE_VAPID_KEY": JSON.stringify(
        read("VITE_FIREBASE_VAPID_KEY", "FIREBASE_VAPID_KEY", "FIREBASE_VAPID"),
      ),
    },
  };
});
