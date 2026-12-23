// Tests for what makes Bob the site's butler: the page the visitor is on, the
// bench in his prompt, commands written with their slash, and what he says
// when the model is away.
//
//   node --test live/workers/bob-chat/butler.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { extractLinks, awayQuip, pageContext, pageText, pageBlock, lastTurnContent, terminalLinks, buildSystem, groundingDirective, languageDirective } from "./index.js";

const base = { corpus: "", corpusFields: "kind|slug|date|author|title|en", fleet: "", fleetGenerated: "x" };

test("page: shaped, or refused whole", () => {
  assert.deepEqual(pageContext({ page: { path: "/banc/qwen4-35b-a3b/", title: " Le  banc\n" } }), { path: "/banc/qwen4-35b-a3b/", title: "Le banc" });
  for (const bad of [undefined, "x", { path: "banc" }, { path: "//evil.example/" + "a".repeat(200) }, { path: "/a b" }, { path: "/x?c=1" }, { path: 3 }]) {
    assert.equal(pageContext({ page: bad }), null);
  }
  assert.equal(pageContext({ page: { path: "/x/", title: "t".repeat(999) } }).title.length, 160);
});

test("page text: that page's passages, in order, bounded", () => {
  const index = { chunks: [
    { url: "/blog/a/", i: 1, text: "deux" }, { url: "/blog/b/", i: 0, text: "autre" }, { url: "/blog/a/", i: 0, text: "un" },
    { url: "/blog/a/", i: 2, text: "x".repeat(7000) },
  ] };
  assert.equal(pageText(index, { path: "/blog/a/" }), "un\n\ndeux");
  assert.equal(pageText(index, { path: "/nope/" }), "");
  assert.equal(pageText(null, { path: "/blog/a/" }), "");
});

test("no page, no terminal: the last turn is what it always was", () => {
  assert.equal(lastTurnContent("q", { excerpts: "E", english: false }), "E\n\n---\n\nq" + groundingDirective(false) + languageDirective(false, undefined, undefined));
  assert.equal(pageBlock(null, "", false), "");
});

test("page block sits before the question and says when it has no text", () => {
  const turn = lastTurnContent("c'est quoi ici ?", { page: { path: "/inventaire/", title: "Inventaire" }, pageBody: "", english: false });
  assert.ok(turn.indexOf("LA PAGE QUE LE VISITEUR A OUVERTE") < turn.indexOf("c'est quoi ici ?"));
  assert.ok(turn.includes("Tu n'as pas son texte"));
  assert.ok(pageBlock({ path: "/blog/a/", title: "" }, "un", true).includes("Its opening, as published:\n\nun"));
});

test("bench: a section only when published", () => {
  assert.ok(!buildSystem(base).includes("LE BANC D'ESSAI"));
  const s = buildSystem({ ...base, bench: "qwen3-8b|1|60,6", benchGenerated: "2026-12-22" });
  assert.ok(s.includes("LE BANC D'ESSAI") && s.includes("qwen3-8b|1|60,6") && s.includes("2026-12-22"));
});

test("a command with its slash is linked like the bare one", () => {
  const g = { ...base, terminal: { path: "/terminal/", pathEn: "/en/terminal/", commands: ["banc", "console"], help: "/banc|x" } };
  assert.deepEqual(terminalLinks("Tape `/banc qwen3-8b` pour voir.", g).map((l) => l.href), ["/terminal/?c=banc%20qwen3-8b"]);
  assert.deepEqual(terminalLinks("Tape `banc` pour voir.", g).map((l) => l.href), ["/terminal/?c=banc"]);
  assert.deepEqual(terminalLinks("Tape `/rm -rf` pour voir.", g), []);
});

test("away: a published line, else nothing", () => {
  const first = (a) => a[0];
  assert.equal(awayQuip(base, false), null);
  assert.equal(awayQuip({ quips: [12, "", "x".repeat(400)] }, false), null);
  const fr = awayQuip({ quips: ["Uptime : oui, monsieur."], quipsEn: ["Uptime: yes sir."] }, false, first);
  assert.ok(fr.startsWith("Mon modèle est parti") && fr.endsWith("Uptime : oui, monsieur."));
  assert.ok(awayQuip({ quips: ["a"], quipsEn: ["Uptime: yes sir."] }, true, first).endsWith("Uptime: yes sir."));
});

test("a French page is not offered for its English twin", () => {
  const g = { ...base, pagesFields: "path|title", pages: "/banc/flint/|flint au banc — x\n/en/banc/flint/|flint, bench — x\n/banc/|Le banc — x" };
  assert.deepEqual(extractLinks("See /en/banc/flint/ for that.", g).map((l) => l.href), ["/en/banc/flint/"]);
  assert.deepEqual(extractLinks("Va voir /banc/flint/ pour ça.", g).map((l) => l.href), ["/banc/flint/"]);
});
