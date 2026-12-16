// likelink.ai, the address the owner bought (6.12: "זה לא הדומיין שקניתי עדיין מופיע תסדר"). These tests pin:
// the API trusts the new address and its www; the address people see in links the site sends (the channel's
// buttons, the Instagram DM bot) is likelink.ai; the passkeys stay on the sign-in address they were made for
// (radar-v2/edge/webauthn.js, frozen until 29.12), so /admin and /v2-account on the new host go there; www goes
// to the bare address. The canonical PRODUCTION_ORIGIN (src/constants/domain.js, pinned) is unchanged until after
// the freeze.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SIGNIN_ORIGIN, SITE_HOSTS, SITE_ORIGIN } from "../src/lib/siteHosts.js";
import { isApprovedOrigin } from "../api/_utils/cors.js";
import { CARD } from "../src/lib/growth/channelCard.js";

test("the two addresses: likelink.ai for people, likelink2.vercel.app for the passkeys", () => {
  assert.equal(SITE_ORIGIN, "https://likelink.ai");
  assert.equal(SIGNIN_ORIGIN, "https://likelink2.vercel.app");
  assert.deepEqual([...SITE_HOSTS].sort(), ["likelink.ai", "likelink2.vercel.app", "www.likelink.ai"]);
  assert.equal(CARD.site, SITE_ORIGIN, "the channel's buttons open the new address");
});

test("the API trusts the new address and its www, and still never a host we do not own", () => {
  for (const o of ["https://likelink.ai", "https://www.likelink.ai", "https://likelink2.vercel.app"]) assert.equal(isApprovedOrigin(o), true, o);
  for (const o of ["https://likelink.com", "https://evil-likelink.ai", "https://likelink.ai.evil.com", "http://likelink.ai"]) assert.equal(isApprovedOrigin(o), false, o);
});

test("on likelink.ai, the passkey pages go to the sign-in address; www goes to the bare address", () => {
  const { redirects = [] } = JSON.parse(readFileSync("vercel.json", "utf8"));
  const on = (host) => redirects.filter((r) => (r.has || []).some((h) => h.type === "host" && h.value === host));
  for (const host of ["likelink.ai", "www.likelink.ai"]) {
    const sources = on(host).map((r) => r.source);
    for (const p of ["/admin", "/admin/:path*", "/v2-account"]) assert.ok(sources.includes(p), `${host}${p}`);
    for (const r of on(host).filter((x) => x.source !== "/:path*")) assert.match(r.destination, /^https:\/\/likelink2\.vercel\.app\//);
  }
  const www = on("www.likelink.ai").find((r) => r.source === "/:path*");
  assert.equal(www?.destination, "https://likelink.ai/:path*");
  // 7.12 (the owner: "כן תעביר לlikelink.ai"): every page of the old address goes to likelink.ai, except the doors the
  // passkeys and the machines need there — /admin, /v2-* (the account and its scripts), /api, /.well-known, /go, /l,
  // /proof, the media and radar files and every file with an extension (scripts, styles, pictures, version.json).
  const old = on("likelink2.vercel.app");
  assert.equal(old.length, 1);
  const [rule] = old;
  assert.equal(rule.destination, "https://likelink.ai/$1");
  assert.equal(rule.permanent, true, "16.12, the owner: a permanent 308 so search engines keep one address");
  const re = new RegExp(`^${rule.source.replace(/^\//, "\\/")}$`);
  for (const p of ["/", "/products", "/radar", "/magic", "/signin", "/p/ae-1", "/studio", "/r", "/v2"]) assert.match(p, re, p);
  for (const p of ["/admin", "/admin/x", "/v2-account", "/v2-account.js", "/api/v2/pulse", "/.well-known/likelink-proof.json", "/go/abc", "/l/cr-1.ig", "/proof/x", "/version.json", "/assets/index-1.js", "/radar/board.json", "/media/reels/index.json"]) assert.doesNotMatch(p, re, p);
});

test("the sign-in page's passkey door and the Instagram DM bot use the right address", () => {
  // 7.12, the owner: the big passkey box left the home; the header's "כניסה / הרשמה" opens /signin, whose passkey
  // door goes to the address the passkeys are bound to.
  const page = readFileSync("src/components/discover/signin.jsx", "utf8");
  assert.match(page, /const passkeyHref = `\$\{SIGNIN_ORIGIN\}\/v2-account`;/);
  assert.doesNotMatch(readFileSync("src/components/discover/radarHome.jsx", "utf8"), /signWithPasskey|<SignIn /);
  const bot = readFileSync("scripts/instagram/comment-bot.mjs", "utf8");
  assert.match(bot, /import \{ SITE_ORIGIN as PRODUCTION_ORIGIN \} from "\.\.\/\.\.\/src\/lib\/siteHosts\.js"/);
});
