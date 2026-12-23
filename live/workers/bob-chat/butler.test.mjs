// Tests for what makes Bob the site's butler: the page the visitor is on, the
// bench in his prompt, commands written with their slash, and what he says
// when the model is away.
//
//   node --test live/workers/bob-chat/butler.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { askLocal, reliefEvents, recordRelief, completionText, localAvailable, withReliefNote, RELIEF_NOTES, benchFacts, unsupportedFigures, cleanSuggestion, storeSuggestion, listSuggestions, extractLinks, awayQuip, pageContext, pageText, pageBlock, lastTurnContent, terminalLinks, buildSystem, groundingDirective, languageDirective } from "./index.js";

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

const bench = { benchFields: "modèle|cartes|j/s|1er jeton s|Gio|tests|date", bench: [
  "flint-v1.1|1x3060|90,0|0,10|3,0|base 7/7, quebecois 6/8|2026-12-01",
  "flint|1x3060|80,5|0,11|3,1|base 5/7, quebecois 3/8|2026-12-02",
  "flint|3x3060|79,0|0,12|3,9|base 5/7, quebecois 3/8|2026-12-02",
  "qwen3.5-4b|1x3060|79,8|0,12|3,5|base 7/7, quebecois 2/8|2026-11-14",
].join("\n") };

test("facts: the rows of the models named, and only those", () => {
  const f = benchFacts("Le flint-v1.1 est plus vite que qwen3.5-4b.", bench);
  assert.deepEqual(f.map((m) => m.model), ["flint-v1.1", "qwen3.5-4b"]);
  assert.equal(f[0].rows.length, 1);
  assert.equal(f[0].href, "/banc/flint-v1.1/");
  assert.deepEqual(benchFacts("flint, lui, fait 80.", bench).map((m) => [m.model, m.rows.length]), [["flint", 2]]);
  assert.deepEqual(benchFacts("rien à voir", bench), []);
  assert.deepEqual(benchFacts("flint", {}), []);
});

test("figures: what is nowhere in the sources is caught", () => {
  const src = bench.bench;
  assert.deepEqual(unsupportedFigures("flint fait 80,5 jetons par seconde, base 5/7.", src), []);
  assert.deepEqual(unsupportedFigures("flint fait 80 j/s.", src), []);
  assert.deepEqual(unsupportedFigures("flint fait 95 jetons par seconde et 4/8 en québécois.", src), ["4/8", "95 jetons par seconde"]);
  assert.deepEqual(unsupportedFigures("publié le 2026-12-02, sur 3 cartes", src), []);
});

test("suggestion: shaped, stored once, capped, listed", async () => {
  assert.equal(cleanSuggestion("trop court"), "trop court");
  assert.equal(cleanSuggestion("court"), null);
  assert.equal(cleanSuggestion("écris-moi à quelqu.un@example.com pour ça"), null);
  assert.equal(cleanSuggestion("va voir https://example.com/x c'est bon"), null);
  assert.equal(cleanSuggestion("x".repeat(501)), null);
  assert.equal(cleanSuggestion(" un  mode\nclair  svp "), "un mode clair svp");
  const store = new Map();
  const kv = { get: async (k) => store.get(k) ?? null, put: async (k, v) => void store.set(k, v) };
  assert.equal(await storeSuggestion(kv, "un mode clair svp", { path: "/blog/x/" }), true);
  assert.equal(await storeSuggestion(kv, "un mode clair svp", null), true);
  let list = await listSuggestions(kv, 2);
  assert.equal(list.length, 1);
  assert.equal(list[0].page, "/blog/x/");
  for (let i = 0; i < 60; i++) await storeSuggestion(kv, `suggestion numéro ${i}`, null);
  assert.equal((await listSuggestions(kv, 2)).length, 40);
  assert.equal(await storeSuggestion(kv, "une de trop pour aujourd'hui", null), false);
});

test("the relief model's answers carry Bob's disclaimer once per conversation", () => {
  const first = (a) => a[0];
  const out = withReliefNote("k3s roule sur cinq nœuds.", {}, false, [{ role: "user", content: "k3s ?" }], first);
  assert.ok(out.startsWith("k3s roule sur cinq nœuds.\n\n"));
  assert.ok(out.endsWith(RELIEF_NOTES.fr[0]));
  // Said already in this conversation, in either language: not again.
  const again = withReliefNote("Oui.", {}, false, [{ role: "assistant", content: `x\n\n${RELIEF_NOTES.en[1]}` }, { role: "user", content: "encore" }], first);
  assert.equal(again, "Oui.");
  // English, and the site's own lines when it publishes some.
  assert.ok(withReliefNote("Yes.", {}, true, [], first).endsWith(RELIEF_NOTES.en[0]));
  assert.ok(withReliefNote("Oui.", { reliefNotes: ["(Bob de poche.)"] }, false, [], first).endsWith("(Bob de poche.)"));
  assert.ok(withReliefNote("Oui.", { reliefNotes: [12, ""] }, false, [], first).endsWith(RELIEF_NOTES.fr[0]));
});

test("an absent qwen4 is left alone for a minute, a slow one is asked again", () => {
  const t0 = 1_800_000_000_000;
  assert.equal(localAvailable(t0), true);
  assert.equal(localAvailable(t0, "slow"), true);
  assert.equal(localAvailable(t0, "error"), true);
  assert.equal(localAvailable(t0, "absent"), false); // the failure itself
  assert.equal(localAvailable(t0 + 59_000), false);
  assert.equal(localAvailable(t0 + 60_000), true);
});

test("a streamed answer is read whole, and a plain one still is", () => {
  const sse = [
    'data: {"choices":[{"delta":{"role":"assistant","content":null}}]}',
    "",
    'data: {"choices":[{"delta":{"content":"Bon"}}]}',
    'data: {"choices":[{"delta":{"content":"jour, \\"toi\\"."}}]}',
    "data: {broken",
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}],"timings":{}}',
    "data: [DONE]",
    "",
  ].join("\n");
  assert.equal(completionText(sse), 'Bonjour, "toi".');
  assert.equal(completionText(JSON.stringify({ choices: [{ message: { content: " Allo " } }] })), "Allo");
  assert.equal(completionText("down"), "");
  assert.equal(completionText(""), "");
});

/* A model's server, as fetch sees it: `presence` answers the empty request,
   `answer` the question. "never" hangs until it is aborted. */
function server({ presence, answer, after = 0 }) {
  return async (_url, { body, signal }) => {
    const what = body === "{}" ? presence : answer;
    const wait = what === "never" ? 60_000 : body === "{}" ? 0 : after;
    await new Promise((ok, no) => {
      const t = setTimeout(ok, wait);
      signal.addEventListener("abort", () => { clearTimeout(t); no(new Error("aborted")); }, { once: true });
    });
    return new Response(what === 200 ? '{"choices":[{"message":{"content":"Bonjour."}}]}' : "{}", { status: what });
  };
}
async function askWith(fake, ceiling = 20_000) {
  const real = globalThis.fetch;
  globalThis.fetch = fake;
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ceiling);
  const t0 = Date.now();
  try {
    return { reply: await askLocal({}, base, [{ role: "user", content: "allo" }], c.signal), ms: Date.now() - t0 };
  } catch (e) {
    return { why: e.message, ms: Date.now() - t0 };
  } finally {
    clearTimeout(t);
    globalThis.fetch = real;
  }
}

test("a model that is there may read for longer than three seconds", { concurrency: true }, async () => {
  const r = await askWith(server({ presence: 400, answer: 200, after: 3_600 }));
  assert.equal(r.reply, "Bonjour.");
});

test("a model that is not there is left at once, a slow one at the ceiling", async () => {
  const silent = await askWith(server({ presence: "never", answer: "never" }));
  assert.equal(silent.why, "absent");
  assert.ok(silent.ms > 2_900 && silent.ms < 3_600, String(silent.ms));
  for (const status of [502, 503]) {
    const r = await askWith(server({ presence: status, answer: status }));
    assert.equal(r.why, "absent");
    assert.ok(r.ms < 500);
  }
  assert.equal((await askWith(server({ presence: 400, answer: "never" }), 300)).why, "slow");
  assert.equal((await askWith(server({ presence: 400, answer: 400 }))).why, "error");
});

test("switches to the relief model are kept a day, with nothing of the question", async () => {
  const store = new Map();
  const kv = { get: async (k) => JSON.parse(store.get(k) ?? "null"), put: async (k, v) => void store.set(k, v) };
  const t0 = Date.parse("2026-12-23T16:16:20Z");
  await recordRelief(kv, "slow", t0 - 25 * 3600_000);
  await recordRelief(kv, "slow", t0);
  await recordRelief(kv, "absent", t0 + 1000);
  assert.deepEqual(await reliefEvents(kv, t0 + 2000), [
    { at: "2026-12-23T16:16:20.000Z", why: "slow" },
    { at: "2026-12-23T16:16:21.000Z", why: "absent" },
  ]);
});
