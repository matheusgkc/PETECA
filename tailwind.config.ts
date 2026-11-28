import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        // Nature palette
        bark: "#5C3D1E",        // dark brown – primary actions, text
        soil: "#7B4A2D",        // medium brown – secondary
        clay: "#A06030",        // warm brown – expense accent
        moss: "#5F7A3A",        // olive green – income
        amber: "#C47A35",       // amber – highlights
        pebble: "#D4C4B0",      // borders / dividers
        stone: "#9C8B7A",       // muted text
        sand: "#EDE0D4",        // alt surface
        cream: "#FBF6F0",       // card surface
        earth: "#F2E8DC",       // main background
        "dark-bark": "#3D2314", // very dark – bottom nav
        income: "#5F7A3A",
        expense: "#A06030",
      },
      fontFamily: {
        sans: [
          "var(--font-sans)",
          "-apple-system",
          "BlinkMacSystemFont",
          "SF Pro Text",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        display: [
          "var(--font-display)",
          "Georgia",
          "serif",
        ],
      },
    },
  },
  plugins: [],
};

export default config;
