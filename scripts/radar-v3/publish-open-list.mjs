#!/usr/bin/env node
// Publish a safe COPY of the existing release. No store calls, no changes to historical evidence.
import { readFileSync, writeFileSync } from "node:fs";
import { publicOpenList } from "../../src/lib/growth/openListEligibility.js";
const [source, destination] = process.argv.slice(2);
if (!source || !destination || source === destination) throw new Error("Distinct source and destination required");
const raw = JSON.parse(readFileSync(source, "utf8"));
const safe = publicOpenList(raw);
writeFileSync(destination, JSON.stringify(safe));
console.log(`open-list: ${safe.open.length} recommendations published; ${safe.excludedNonProduct} non-products excluded`);
