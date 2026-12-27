import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Statischer Export: `npm run build` schreibt die fertige Seite als reines
  // HTML, CSS und JS in den Ordner `out/`. Es wird kein Server gebraucht.
  output: "export",

  // /impressum wird zu /impressum/index.html. So funktionieren die Unterseiten
  // auf jedem einfachen Webspace.
  trailingSlash: true,

  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
