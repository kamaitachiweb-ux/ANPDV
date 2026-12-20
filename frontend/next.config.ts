import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // O sistema é autenticado e todos os dados vêm da API em tempo real.
  // Cache Components não agrega neste cenário e conflita com filtros que usam
  // a data atual no primeiro render.
  turbopack: {
    root: import.meta.dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
