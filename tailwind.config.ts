import type { Config } from "tailwindcss";

// Paleta extraída da logo da Núcleo: verde-petróleo escuro (texto/logotipo),
// teal (espiral), azul-claro e verde-folha (detalhes).
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#eef7f7", 100: "#d8eceb", 200: "#b0d9d8", 300: "#7fbac8", 400: "#46a0a3",
          500: "#2a8c8d", 600: "#1f7e80", 700: "#1a6466", 800: "#145250", 900: "#0f4746", 950: "#0a3231",
        },
        leaf: { 400: "#5aa586", 500: "#439070", 600: "#367a5e" },
        ink: { 50: "#f7f8f8", 100: "#eceeee", 300: "#c3cbcb", 500: "#5f6f6f", 700: "#2f3d3d", 900: "#10201f" },
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
      },
      boxShadow: { card: "0 1px 2px rgba(15,71,70,.06), 0 4px 16px rgba(15,71,70,.06)" },
    },
  },
  plugins: [],
};
export default config;
