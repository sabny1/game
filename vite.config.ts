import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  // Some tests walk and drive through the whole town, which slow computers need time for.
  test: { testTimeout: 60_000 },
  // Loaded only when someone signs in. Left to be found at that moment, the dev server
  // would prepare them then and reload the page in the middle of it.
  optimizeDeps: {
    include: [
      "@privy-io/react-auth",
      "@privy-io/react-auth/extended-chains",
      "@creit.tech/stellar-wallets-kit/sdk",
      "@creit.tech/stellar-wallets-kit/types",
      ...["albedo", "freighter", "hana", "lobstr", "rabet", "xbull"].map((app) => `@creit.tech/stellar-wallets-kit/modules/${app}`),
    ],
  },
  server: {
    port: 5173,
    strictPort: true,
    watch: {
      // Wait for a file to be fully written before reading it again.
      awaitWriteFinish: { stabilityThreshold: 250, pollInterval: 50 },
      ignored: ["**/assets/**", "**/contracts/**", "**/docs/**", "**/.secrets/**"],
    },
  },
});
