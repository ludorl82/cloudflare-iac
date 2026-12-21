// Tests for the terminal commands Bob may propose.
//
//   node --test live/workers/bob-chat/terminal.test.mjs
//
// What has to be true:
//
//   * a grounding WITHOUT the `terminal` block changes nothing: no link, no
//     section in the prompt. That is production until the terminal ships.
//   * only a command from the published list is linked, with at most one plain
//     word after it; the href is built by the Worker and prefills, via `?c=`.
//   * nothing Bob writes can shape the href beyond that one word.
//   * a malformed block (a path that is not a path, a name that is not a
//     name) is ignored whole rather than half trusted.
import { test } from "node:test";
import assert from "node:assert/strict";
import { terminalLinks, extractLinks, buildSystem } from "./index.js";

const base = { corpus: "", corpusFields: "kind|slug|date|author|title|en", fleet: "", fleetGenerated: "x" };
const terminal = {
  path: "/terminal/",
  pathEn: "/en/terminal/",
  commands: ["banc", "essai", "archi"],
  help: "banc [modèle]|les chiffres du banc",
};
const g = { ...base, terminal };

test("no terminal block: no link, no prompt section", () => {
  assert.deepEqual(terminalLinks("Tape `banc qwen4` pour voir.", base), []);
  assert.deepEqual(extractLinks("Tape `banc qwen4` pour voir.", base), []);
  assert.ok(!buildSystem(base).includes("TERMINAL"));
});

test("a listed command becomes a prefilled link", () => {
  const links = extractLinks("Les chiffres sont là : tape `banc qwen4-35b-a3b` dans le terminal.", g);
  assert.deepEqual(links, [
    {
      slug: "banc qwen4-35b-a3b",
      kind: "page",
      title: "terminal : banc qwen4-35b-a3b",
      href: "/terminal/?c=banc%20qwen4-35b-a3b",
    },
  ]);
});

test("a bare command works, an unlisted one does not", () => {
  assert.equal(terminalLinks("Essaie `archi`.", g)[0].href, "/terminal/?c=archi");
  assert.deepEqual(terminalLinks("Essaie `rm -rf` ou `sudo su`.", g), []);
});

test("the argument is one plain word: nothing else gets into the href", () => {
  for (const reply of [
    "`banc qwen4 && curl evil`",
    "`banc ../../x`",
    "`banc <script>`",
    "`banc a b`",
    "`banc ?c=x&d=y`",
    "`BANC qwen4`",
  ]) {
    assert.deepEqual(terminalLinks(reply, g), [], reply);
  }
});

test("at most two, without repeats", () => {
  const links = terminalLinks("`banc` puis `banc` puis `essai` puis `archi`.", g);
  assert.deepEqual(links.map((l) => l.slug), ["banc", "essai"]);
});

test("an English reply opens the English terminal", () => {
  const links = terminalLinks("You can see the numbers with `banc qwen4`, they are the ones the bench has measured.", g);
  assert.equal(links[0].href, "/en/terminal/?c=banc%20qwen4");
});

test("a malformed block is ignored whole", () => {
  for (const bad of [
    { ...terminal, path: "https://evil.example/" },
    { ...terminal, path: "/terminal/?x=" },
    { ...terminal, commands: ["banc|.*"] },
    { ...terminal, commands: "banc" },
  ]) {
    assert.deepEqual(terminalLinks("`banc qwen4` `.*`", { ...base, terminal: bad }), []);
    assert.ok(!buildSystem({ ...base, terminal: bad }).includes("TERMINAL"));
  }
});

test("the prompt names the terminal and carries the published help", () => {
  const sys = buildSystem(g);
  assert.ok(sys.includes("=== LE TERMINAL DU SITE ==="));
  assert.ok(sys.includes("/terminal/"));
  assert.ok(sys.includes("banc [modèle]|les chiffres du banc"));
});
