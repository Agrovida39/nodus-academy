import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        cian: "#19E3FF",
        azul: "#2D3BFF",
        violeta: "#8B2BE2",
        magenta: "#FF4FD8",
        noche: { 700: "#22105C", 800: "#160A42", 900: "#0C0526", 950: "#07031A" },
      },
      fontFamily: {
        sans: ["var(--font-montserrat)", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
