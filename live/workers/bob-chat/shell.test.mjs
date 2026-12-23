// Tests for what the site's terminal hands Bob with a question.
//
//   node --test live/workers/bob-chat/shell.test.mjs
//
// What has to be true:
//
//   * a request WITHOUT `terminal` builds the very same last turn as before:
//     the palette and the author page's widget send none.
//   * the text is bounded here, whatever the page says it bounded, and loses
//     its control characters.
//   * it sits after the excerpts and BEFORE the question, and the two steers
//     still close the turn: they are the last thing read.
//   * anything that is not a string is ignored whole.
import { test } from "node:test";
import assert from "node:assert/strict";
import { terminalContext, terminalBlock, lastTurnContent, groundingDirective, languageDirective } from "./index.js";

test("no terminal: the last turn is what it always was", () => {
  const before = "EXTRAITS\n\n---\n\n" + "c'est quoi k3s ?" + groundingDirective(false) + languageDirective(false, undefined, false);
  assert.equal(lastTurnContent("c'est quoi k3s ?", { excerpts: "EXTRAITS", shell: "", english: false, pointer: false }), before);
  assert.equal(terminalBlock("", false), "");
});

test("not a string: ignored", () => {
  for (const v of [undefined, null, 12, ["> /banc"], { a: 1 }]) assert.equal(terminalContext({ terminal: v }), "");
  assert.equal(terminalContext(undefined), "");
});

test("bounded and cleaned", () => {
  const long = terminalContext({ terminal: "x".repeat(40000) });
  assert.equal(long.length, 12000);
  const dirty = terminalContext({ terminal: "> /banc\r\nmodèle\tj/s\u001b[31m\n\n\n\n\nqwen4  60,9   \n" });
  assert.equal(dirty, "> /banc\nmodèle j/s [31m\n\nqwen4  60,9");
});

test("after the excerpts, before the question, steers last", () => {
  const shell = terminalContext({ terminal: "> /banc\nqwen4-35b-a3b  60,9" });
  const turn = lastTurnContent("lequel est le plus rapide ?", { excerpts: "EXTRAITS", shell, english: false, pointer: false });
  const at = (s) => turn.indexOf(s);
  assert.ok(at("EXTRAITS") < at("LE TERMINAL DU SITE"));
  assert.ok(at("LE TERMINAL DU SITE") < at("qwen4-35b-a3b  60,9"));
  assert.ok(at("qwen4-35b-a3b  60,9") < at("lequel est le plus rapide ?"));
  assert.ok(turn.endsWith(languageDirective(false, undefined, false)));
  assert.ok(lastTurnContent("which is fastest?", { shell, english: true }).includes("THE SITE'S TERMINAL"));
});
