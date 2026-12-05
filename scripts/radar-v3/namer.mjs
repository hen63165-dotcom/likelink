// 🔤 The open naming model on the runner (radar-v3/lib/naming.js NAMER): a model trained only to translate
// between Japanese and English, through transformers.js on the runner's CPU, no key, nothing paid. One
// narrow thing a story: the product's own Japanese name in, its English words out.
import { NAMER, isJapanese, namerMessages, tidyName } from "../../radar-v3/lib/naming.js";

/**
 * The model as one function, or null when it is not on this runner:
 *   name({ own, title }) → the store words, or null (not Japanese, or the model gave no name).
 */
export async function loadNamer({ log = () => {}, rules = NAMER } = {}) {
  let lib;
  try { lib = await import("@huggingface/transformers"); } catch { return null; }
  lib.env.allowLocalModels = false;
  let gen = null;
  for (const dtype of rules.dtypes) {
    try { gen = await lib.pipeline("text-generation", rules.model, { dtype }); break; } catch (e) { log(`naming model (${dtype}) did not load (${String(e?.message || e).slice(0, 80)})`); }
  }
  if (!gen) return null;
  let asked = 0;
  return async ({ own = null, title = "" } = {}) => {
    // Japanese only: no model was shown to name a product from Korean or Chinese, so those wait.
    if (asked >= rules.perRun || !isJapanese(own || title)) return null;
    asked++;
    try {
      const out = await gen(namerMessages({ own, title }, { rules }), { max_new_tokens: rules.maxNew, do_sample: false });
      const last = out?.[0]?.generated_text;
      return tidyName(Array.isArray(last) ? last.at(-1)?.content : last);
    } catch { return null; }
  };
}
