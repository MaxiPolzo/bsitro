import type { Config } from "tailwindcss"

const config: Config = {
  darkMode: "class",
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-dm-sans)", "system-ui", "sans-serif"],
        serif: ["var(--font-playfair)", "Georgia", "serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      colors: {
        espresso: "var(--color-espresso)",
        charcoal: "var(--color-charcoal)",
        cream: "var(--color-cream)",
        ivory: "var(--color-ivory)",
        sand: "var(--color-sand)",
        terracotta: "var(--color-terracotta)",
        copper: "var(--color-copper)",
        clay: "var(--color-clay)",
        olive: "var(--color-olive)",
        wine: "var(--color-wine)",
      },
    },
  },
  plugins: [],
}

export default config
