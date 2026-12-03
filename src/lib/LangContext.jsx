import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from "react";
import { storage } from "./storage.js";
import { translations, categoryLabels } from "./i18n.js";

const LangContext = createContext(null);
const LANG_KEY = "ui:lang";

export function LangProvider({ children }) {
  const [lang, setLangState] = useState("he");
  // Once a page or the visitor chose a language, the saved choice read later never overrides it.
  const chosen = useRef(false);

  useEffect(() => {
    (async () => {
      const res = await storage.get(LANG_KEY, false);
      if (!chosen.current && res && (res.value === "he" || res.value === "en")) setLangState(res.value);
    })();
  }, []);

  useEffect(() => {
    document.documentElement.dir = lang === "he" ? "rtl" : "ltr";
    document.documentElement.lang = lang;
  }, [lang]);

  // `persist: false`: a page whose address names its language (/radar, /en/radar) sets it for itself
  // and leaves the visitor's saved choice as it was.
  const setLang = useCallback((l, { persist = true } = {}) => {
    chosen.current = true;
    setLangState(l);
    if (persist) storage.set(LANG_KEY, l, false);
  }, []);

  const dict = translations[lang];

  const t = useCallback(
    (key, varsOrFallback) => {
      const parts = key.split(".");
      let node = dict;
      for (const p of parts) node = node?.[p];
      // Second string argument = default value: t("cart.title", "עגלה")
      const fallback =
        typeof varsOrFallback === "string" ? varsOrFallback : undefined;
      if (typeof node !== "string") {
        return fallback ?? node ?? key;
      }
      if (varsOrFallback && typeof varsOrFallback === "object") {
        let out = node;
        for (const [k, v] of Object.entries(varsOrFallback))
          out = out.replaceAll(`{${k}}`, String(v));
        return out;
      }
      return node;
    },
    [dict]
  );

  const categoryLabel = useCallback((cat) => categoryLabels[lang]?.[cat] || cat, [lang]);

  const value = useMemo(
    () => ({ lang, setLang, t, dir: lang === "he" ? "rtl" : "ltr", categoryLabel }),
    [lang, setLang, t, categoryLabel]
  );

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useI18n must be used within LangProvider");
  return ctx;
}
