import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { loadEnv, type Plugin } from "vite";
import { defineConfig } from "vitest/config";

const DEFAULT_SITE_URL = "http://localhost:3001";

// The public pages a crawler may visit, relative to the site address.
const PUBLIC_PATHS = ["/", "/sign-up", "/sign-in"];

/** Writes robots.txt and sitemap.xml at build time from the one public address. */
function crawlerFiles(siteUrl: string): Plugin {
  return {
    name: "crawler-files",
    apply: "build",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "robots.txt",
        source: [
          "User-agent: *",
          "Allow: /$",
          "Allow: /sign-in",
          "Allow: /sign-up",
          "Disallow: /",
          "",
          `Sitemap: ${siteUrl}/sitemap.xml`,
          "",
        ].join("\n"),
      });
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...PUBLIC_PATHS.map(
            (path) => `  <url><loc>${siteUrl}${path}</loc></url>`,
          ),
          "</urlset>",
          "",
        ].join("\n"),
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // VITE_SITE_URL: the public address, no trailing slash. index.html reads it through %VITE_SITE_URL%.
  const fromEnv = loadEnv(mode, process.cwd(), "VITE_").VITE_SITE_URL;
  const siteUrl = (fromEnv || DEFAULT_SITE_URL).replace(/\/+$/, "");
  process.env.VITE_SITE_URL = siteUrl;

  return {
    plugins: [react(), tailwindcss(), crawlerFiles(siteUrl)],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    test: {
      environment: "jsdom",
      include: ["src/**/*.spec.{ts,tsx}", "test/**/*.test.tsx"],
    },
  };
});
