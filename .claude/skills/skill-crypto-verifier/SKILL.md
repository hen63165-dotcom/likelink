---
name: skill-crypto-verifier
description: Check, by hand and with the repository's own code, that Radar V2's sealed ledger is what it claims — every book's SHA-256, the day's root, the hash chain back to the genesis, the Ed25519 signature with the key sealed in the genesis book, the OpenTimestamps proofs, and that the deployed radar-v2 function runs exactly the repository's code (the build fingerprint). Use before saying anything public about a sealed day, when the owner or an outside audit asks "is it really locked?", after any change under radar-v2/, and when the sentinel reports fn_pulse_build_drift.
---

# Crypto verifier (Radar V2)

Nothing here is trusted because it is written; each step recomputes.

## 1. The ledger (public, no key needed)

- `GET https://likelink2.vercel.app/api/v2/pulse` → `sealedDays`, `latest`, `chainOk`, `build`.
  `chainOk` is the server's recomputation; recompute it yourself too.
- `GET /api/v2/verify/<YYYY-MM-DD>` → `root`, `prev`, `chain`, `books{sha256, lines}`, `signature`, `timestamps`.
- Recompute with `radar-v2/lib/ledger.js` (pure; pass Node's SHA-256):
  - `rootText(d, {book: sha})` → SHA-256 = `root`.
  - `chainText(d, root, prev)` → SHA-256 = `chain`; `prev` of the first day = `GENESIS` (64 zeros).
  - A revealed book: SHA-256 of its text = `books[book].sha256` (`?book=g7` returns the text after its reveal day).
  - `verifyLedger(publicLedger, sha256)` does all of it for a whole ledger file.
- Signature: Ed25519 over `signMessage(d, chain)` = `likelink2-radar-v2|chain|v1|<d>|<chain>`, with the key in the genesis day's `k` book (`keyOfLedger`). The browser does the same in `public/v2-verify.js`.
- Timestamps: each `ots_b64` is a detached OpenTimestamps proof of the chain digest; check it at opentimestamps.org. A pending proof proves nothing yet; say so.

## 2. The running code = the repository

- `node -e 'import("./radar-v2/edge/fingerprint.js").then(async m=>{const c=await import("node:crypto");console.log(await m.codeFingerprint(async t=>c.createHash("sha256").update(t).digest("hex")))})'`
  must equal `build` on the live pulse and `build` in `radar-v2/edge/deployed.json`.
- `node --test tests/v2Edge.test.mjs` checks the pinned file hashes, that every imported file is deployed, and the fingerprint.
- After any change under `radar-v2/edge/` or `radar-v2/lib/{ledger,config}.js`: deploy every file (Supabase MCP `deploy_edge_function`, entry `edge/index.js`, `verify_jwt: false`), then compare the live `build` with the local one **before** re-pinning. A difference means a file was deployed wrong: deploy again, never pin a mismatch.

## 3. What may be said

- "Sealed on <day>" only for a day whose chain recomputes and whose signature checks.
- "Inside Bitcoin" only for a proof whose block was checked; otherwise "sent to the OpenTimestamps calendars".
- Never "cannot be hacked". The claim is narrower and true: a change to any sealed day breaks every later link, and the signature and the timestamps show who sealed what and when.
