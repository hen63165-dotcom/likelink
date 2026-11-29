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
- Format 2 (from the first seal, 30.11.2026): the root's book order is `radar-v2/lib/registry.js` `BOOKS` —
  `g3 g7 g14 g30 a7 a14 a30 t3 t7 t14 w v1 k i m r` — under the header `v2root|<d>|v2`. Book `m` holds the day's
  Merkle root over every claim as a salted leaf (`radar-v2/lib/merkle.js`: leaf `v2leaf|d|book|salt|line`, node
  `v2node|left|right`); book `r` the release and the core registry's SHA-256 (`releaseOfText`).
- One day or one graded claim, offline: `curl -sO https://likelink2.vercel.app/api/v2/bundle/<d>` (or
  `/api/v2/proof/<d>/<leaf>`, listed at `/api/v2/proofs/<d>`), then `node scripts/radar-v2/verify-bundle.mjs <file> --ots-out ots`
  and `ots verify ots/<file>.ots` (opentimestamps-client) for the Bitcoin step. Every step must print PASS.
- The existing radar's (V1's) anchors: its board's `anchors.list[].b64` walks, with the reference library
  (`npm i opentimestamps@0.4.9`), to the block's Merkle root; compare it byte-reversed with two explorers
  (mempool.space, blockstream.info). 29.11: 27.11's root `3a94117b…` → block 977,779, Merkle root `5e22732c…be6f`, both agree.
- Recompute with `radar-v2/lib/ledger.js` (pure; pass Node's SHA-256):
  - `rootText(d, {book: sha})` → SHA-256 = `root`.
  - `chainText(d, root, prev)` → SHA-256 = `chain`; `prev` of the first day = `GENESIS` (64 zeros).
  - A revealed book: SHA-256 of its text = `books[book].sha256` (`?book=g7` returns the text after its reveal day).
  - `verifyLedger(publicLedger, sha256)` does all of it for a whole ledger file.
- Signature: Ed25519 over `signMessage(d, chain)` = `likelink2-radar-v2|chain|v1|<d>|<chain>`, with the key in the genesis day's `k` book (`keyOfLedger`). The browser does the same in `public/v2-verify.js`.
- Timestamps: each `ots_b64` is a detached OpenTimestamps proof of the chain digest; check it at opentimestamps.org (`/api/v2/ots/<day>/<n>.ots` downloads it as a file). A pending proof proves nothing yet; say so.
- The input book `i` (10th, after `k`, revealed at once): `i|LOCK`, or `i|NO_LOCK|partial_input|stale_input` for a day sealed with no sheet (lib/gate.js). A NO_LOCK day is a sealed day, never an edited one: it holds no forecast and no grade.
- The manifest `/.well-known/likelink-proof.json` (= `/api/v2/manifest`): key, newest root/chain/lock, `chain_ok`, `tampered_records_count`, the newest `.ots`, and the two graded measures (null until a record carries them). Recompute it from the rows; never quote it alone.

## 2. The running code = the repository

- `node -e 'import("./radar-v2/edge/fingerprint.js").then(async m=>{const c=await import("node:crypto");console.log(await m.codeFingerprint(async t=>c.createHash("sha256").update(t).digest("hex")))})'`
  must equal `build` on the live pulse and `build` in `radar-v2/edge/deployed.json`.
- `node --test tests/v2Edge.test.mjs` checks the pinned file hashes, that every imported file is deployed, and the fingerprint.
- After any change under `radar-v2/edge/` or `radar-v2/lib/{ledger,config,gate}.js`: push the commit, then deploy (Supabase MCP `deploy_edge_function`, `verify_jwt: false`) either every file (entry `edge/index.js`) or, from version 11, the one-line loader `import "https://raw.githubusercontent.com/hen63165-dotcom/likelink/<commit>/radar-v2/edge/index.js";` (entry `loader.js`; the commit goes in `deployed.json` `source`). Then compare the live `build` with the local one **before** re-pinning. A difference means the wrong code runs: deploy again, never pin a mismatch.

## 3. What may be said

- "Sealed on <day>" only for a day whose chain recomputes and whose signature checks.
- "Inside Bitcoin" only for a proof whose block was checked; otherwise "sent to the OpenTimestamps calendars".
- Never "cannot be hacked". The claim is narrower and true: a change to any sealed day breaks every later link, and the signature and the timestamps show who sealed what and when.
