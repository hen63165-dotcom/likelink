// 💳 The live checkout, walked by a real browser up to PayPal's own page and never past it: an account with a
// (virtual) passkey, each plan's button, PayPal's approval page, back without paying, then the account is deleted.
// Nothing is charged: nobody signs in to PayPal and no plan is approved. Prints states only, never an id or a link.
//   node scripts/audit/checkout-probe.mjs            (Actions → "Checkout probe")
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const START = process.env.PROBE_START || "https://likelink.ai/v2-account";
const PLANS = [["pro", "m", 149], ["pro", "y", 1390], ["biz", "m", 399], ["biz", "y", 3790]];
const rest = (ms) => new Promise((r) => setTimeout(r, ms));
let bad = 0;
const say = (ok, what) => { if (!ok) bad += 1; console.log(`${ok ? "OK  " : "FAIL"} ${what}`); };

const browser = await chromium.launch();
const page = await (await browser.newContext({ locale: "he-IL", viewport: { width: 390, height: 844 } })).newPage();
page.on("dialog", (d) => d.accept());
const cdp = await page.context().newCDPSession(page);
await cdp.send("WebAuthn.enable");
await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
const text = (s) => page.locator(s).first().innerText().catch(() => "");
let account = false;
try {
  await page.goto(START, { waitUntil: "networkidle", timeout: 60_000 });
  const home = `${new URL(page.url()).origin}/v2-account`;
  console.log(`page: ${home}`);
  console.log(`note for a visitor: ${await text("[data-billing-note]")}`);
  say(/פתוח/.test(await text("[data-billing-note]")), "the page tells a visitor that payment is open");
  await page.locator('[data-signup] input[name="goal"]').first().check({ force: true });
  await page.locator('[data-signup] input[name="terms"]').check();
  await page.locator('[data-signup] button[type="submit"]').click();
  await page.locator("[data-in]").waitFor({ state: "visible", timeout: 30_000 }).catch(() => {});
  account = await page.locator("[data-in]").isVisible();
  say(account, `sign-up with a passkey (${await text("[data-msg]")})`);
  for (const [plan, period, price] of account ? PLANS : []) {
    await page.locator(`[data-period="${period}"]`).click();
    const buy = page.locator(`[data-plan="${plan}"] [data-buy]`);
    if (!(await buy.isVisible())) { say(false, `${plan}_${period}: the payment button is hidden`); continue; }
    await buy.click();
    await page.waitForURL(/^https:\/\/www\.paypal\.com\//, { timeout: 45_000 }).catch(() => {});
    const at = new URL(page.url());
    say(at.hostname === "www.paypal.com", `${plan}_${period} (₪${price}): ${at.hostname === "www.paypal.com" ? "reached PayPal" : await text("[data-msg]")}`);
    await page.waitForLoadState("domcontentloaded").catch(() => {});
    await page.waitForFunction(() => (document.body?.innerText || "").length > 80, null, { timeout: 25_000 }).catch(() => {});
    const body = await page.locator("body").innerText().catch(() => "");
    console.log(`     PayPal's page: title "${(await page.title()).slice(0, 60)}", ${body.length} characters, error words: ${/something went wrong|can.t process|not available|לא ניתן|שגיאה/i.test(body)}`);
    await page.goto(`${home}?paypal=cancel`, { waitUntil: "networkidle", timeout: 60_000 });
    await rest(3000);
    say(/לא הושלם/.test(await text("[data-msg]")), `${plan}_${period}: back without paying, ${await text("[data-sub]")}`);
    await rest(35_000); // the sign-in and billing doors allow 12 requests a minute
  }
} catch (e) { say(false, `stopped: ${String(e?.message || e).split("\n")[0].slice(0, 160)}`); } finally {
  if (account) {
    await page.locator("[data-delete]").click().catch(() => {});
    await page.locator("[data-out]").waitFor({ state: "visible", timeout: 30_000 }).catch(() => {});
    say(await page.locator("[data-out]").isVisible(), "the test account is deleted");
  }
  await browser.close();
}
console.log(bad ? `CHECKOUT: ${bad} failed` : "CHECKOUT: OK");
process.exit(bad ? 1 : 0);
