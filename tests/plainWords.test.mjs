// The owner, 3.12: the radar page says its machinery in words anyone understands ("השער פותח קריאה",
// "קבלת הריצה" were programmers' words), and never "the trial has ended" beside "N days free".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { plainWords } from "../src/lib/radar/plainWords.js";

test("Hebrew: the run receipt, the run, the gate, books and roots in plain words", () => {
  assert.equal(plainWords("קבלת הריצה"), "יומן הסריקה היומית");
  assert.equal(plainWords("מה ענה בכל ריצה: בקבלת הריצה."), "מה ענה בכל סריקה: ביומן הסריקה היומית.");
  assert.equal(plainWords("3 ריצות: 90% תשובות"), "3 סריקות: 90% תשובות");
  assert.equal(plainWords("ב־1.12: 5 סוגים עלו, 1 עברו את השער."), "ב־1.12: 5 סוגים עלו, 1 עברו את הסינון.");
  assert.equal(plainWords("17 ספרים תחת שורש אחד"), "17 רשימות תחת חותם אחד");
  assert.equal(plainWords("🎯 קביעת צלף"), "🎯 קביעה מלאה");
  assert.equal(plainWords("ציון Brier 0.12"), "ציון דיוק (Brier) 0.12");
});

test("Hebrew words that only look alike stay as they are", () => {
  assert.equal(plainWords("הפכו לפריצה בתוך 26 שבועות"), "הפכו לפריצה בתוך 26 שבועות");
  assert.equal(plainWords("המספרים של אליאקספרס"), "המספרים של אליאקספרס");
  assert.equal(plainWords("משווה את שורש המרקל לשורש של הבלוק"), "משווה את שורש המרקל לשורש של הבלוק");
  assert.equal(plainWords(7), 7);
});

test("English: the same plain words", () => {
  assert.equal(plainWords("The run receipt"), "The daily scan log");
  assert.equal(plainWords("1 passed the gate."), "1 passed every check.");
  assert.equal(plainWords("17 books under one root"), "17 lists under one seal");
  assert.equal(plainWords("the Merkle root of the block"), "the Merkle root of the block");
  assert.equal(plainWords("Facebook"), "Facebook");
  assert.equal(plainWords("book light"), "book light", "a product word stays");
  assert.equal(plainWords("sealed in Bitcoin with the other books"), "sealed in Bitcoin with the other lists");
});

test("the radar page draws every sentence through the plain words, and the trial line only while it runs", () => {
  const disp = readFileSync("src/components/discover/radarDisplay.jsx", "utf8");
  assert.match(disp, /plainWords\(/);
  const radar = readFileSync("src/components/discover/radar.jsx", "utf8");
  assert.match(radar, /if \(a\.state !== "TRIAL"\) return null;/);
  assert.doesNotMatch(radar, /תקופת הניסיון הסתיימה\. הרדאר נשאר פתוח/);
  const sig = readFileSync("src/lib/radar/signals.js", "utf8");
  assert.doesNotMatch(sig, /השער פותח קריאה|שער הקריאה/);
});
