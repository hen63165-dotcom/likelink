import plugin from "tailwindcss/plugin.js";

// AURA design tokens (phase 1): one name for every value of the public site's editorial look.
// Each maps to the --lx-* variable public.css already defines (light and dark), so a class here
// and the site's own CSS always agree. Tailwind writes only the classes a file uses: adding a
// token changes nothing on any page until something uses it.
const AURA_COLORS = {
  paper: "var(--lx-paper)",
  surface: "var(--lx-surface)",
  sunk: "var(--lx-sunk)",
  ink: "var(--lx-ink)",
  "ink-2": "var(--lx-ink-2)",
  mute: "var(--lx-mute)",
  line: "var(--lx-line)",
  "line-strong": "var(--lx-line-strong)",
  obsidian: "var(--lx-obsidian, #09090b)",
  "on-ink": "var(--lx-on-ink, #ffffff)",
  cta: "var(--lx-cta, #09090b)",
  live: "var(--lx-live, #10b981)",
  glass: "var(--lx-top-bg)",
};

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        canvas: "var(--bg)",
        elevated: "var(--bg-elevated)",
        subtle: "var(--bg-subtle)",
        ink: "var(--text)",
        muted: "var(--text-muted)",
        accent: "var(--accent)",
        border: "var(--border)",
        aura: AURA_COLORS,
      },
      boxShadow: {
        card: "var(--shadow-md)",
        elevated: "var(--shadow-lg)",
        aura: "var(--lx-shadow)",
        "aura-lift": "var(--lx-shadow-lift)",
        "aura-drawer": "0 24px 80px -24px rgba(9, 9, 11, 0.45)",
      },
      fontFamily: {
        aura: ["Heebo", "Inter", "system-ui", "-apple-system", "sans-serif"],
        "aura-num": ["Inter", "Heebo", "system-ui", "sans-serif"],
      },
      backdropBlur: {
        aura: "22px",
      },
      transitionTimingFunction: {
        aura: "cubic-bezier(0.16, 1, 0.3, 1)",
      },
      zIndex: {
        "aura-header": "60",
        "aura-drawer": "90",
      },
      borderRadius: {
        card: "var(--radius-lg)",
      },
      maxWidth: {
        app: "640px",
        content: "1200px",
      },
      animation: {
        "fade-in": "fadeIn 0.3s ease-out",
        "slide-up": "slideUp 0.35s cubic-bezier(0.16, 1, 0.3, 1)",
        "aura-reveal": "auraReveal 0.6s cubic-bezier(0.16, 1, 0.3, 1) both",
        "aura-fade": "auraFade 0.24s ease-out both",
        "aura-drawer-rtl": "auraDrawerRtl 0.32s cubic-bezier(0.16, 1, 0.3, 1) both",
        "aura-drawer-ltr": "auraDrawerLtr 0.32s cubic-bezier(0.16, 1, 0.3, 1) both",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        auraReveal: {
          "0%": { opacity: "0", transform: "translateY(16px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        auraFade: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        // A drawer from the end side: the left edge in Hebrew (RTL), the right edge in English.
        auraDrawerRtl: {
          "0%": { transform: "translateX(-100%)" },
          "100%": { transform: "translateX(0)" },
        },
        auraDrawerLtr: {
          "0%": { transform: "translateX(100%)" },
          "100%": { transform: "translateX(0)" },
        },
      },
    },
  },
  plugins: [
    // Frosted glass: the header's own recipe (a translucent ground over a blur) as two utilities.
    // Put them on a layer that has no fixed children: a backdrop-filter makes an element the box
    // of its fixed descendants (the menu sheet shrank to the header on 6.12 for that reason).
    plugin(({ addUtilities }) => {
      addUtilities({
        ".aura-glass": {
          "background-color": "var(--lx-top-bg)",
          "-webkit-backdrop-filter": "saturate(180%) blur(22px)",
          "backdrop-filter": "saturate(180%) blur(22px)",
        },
        ".aura-glass-dark": {
          "background-color": "rgba(9, 9, 11, 0.72)",
          "-webkit-backdrop-filter": "saturate(160%) blur(22px)",
          "backdrop-filter": "saturate(160%) blur(22px)",
        },
      });
    }),
  ],
};
