// 🔤 The open naming model on the runner (radar-v3/lib/naming.js NAMER): an open instruction model through
// transformers.js on the runner's CPU, no key, nothing paid. One narrow question a story: the product's
// own name and its headline in another language in, two to five plain English store words out.
import { NAMER, namerMessages, tidyName } from "../../radar-v3/lib/naming.js";

/**
 * The model as one function, or null when it is not on this runner:
 *   name({ own, title }) → the store words, or null when the model gave no name.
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
    if (asked >= rules.perRun) return null;
    asked++;
    try {
      const out = await gen(namerMessages({ own, title }, { rules }), { max_new_tokens: rules.maxNew, do_sample: false });
      const last = out?.[0]?.generated_text;
      return tidyName(Array.isArray(last) ? last.at(-1)?.content : last);
    } catch { return null; }
  };
}
