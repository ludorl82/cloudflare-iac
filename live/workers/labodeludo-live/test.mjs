// node live/workers/labodeludo-live/test.mjs
//
// The Worker with a fake bucket and a fake origin: what it serves from R2,
// and everything it must hand to the origin untouched.
import assert from "node:assert/strict";
import worker, { KEYS } from "./index.js";

const BODY = '{"ok":true}';
function bucket(objects, { fail = false } = {}) {
  return {
    async get(key, opts) {
      if (fail) throw new Error("r2 down");
      if (!(key in objects)) return null;
      const meta = { httpEtag: '"abc"', uploaded: new Date("2026-12-15T08:00:00Z"), size: BODY.length };
      const inm = opts?.onlyIf?.get?.("If-None-Match");
      if (inm === meta.httpEtag) return meta; // precondition failed: no body
      return { ...meta, body: objects[key] };
    },
  };
}

const realFetch = globalThis.fetch;
let passed = [];
globalThis.fetch = async (req) => {
  passed.push(new URL(req.url).pathname);
  return new Response("origin", { status: 200, headers: { "X-From": "origin" } });
};
const req = (path, init) => new Request(`https://labodeludo.dev${path}`, init);
const both = { "banc/resultats.json": BODY, "banc/voix.json": BODY, "console/instantane.json": BODY };

// 1. Every path is served from R2, as JSON, cacheable five minutes.
for (const path of Object.keys(KEYS)) {
  const res = await worker.fetch(req(path), { LIVE: bucket(both) });
  assert.equal(res.status, 200, path);
  assert.equal(await res.text(), BODY);
  assert.equal(res.headers.get("Content-Type"), "application/json; charset=utf-8");
  assert.equal(res.headers.get("Cache-Control"), "public, max-age=300");
  assert.equal(res.headers.get("ETag"), '"abc"');
}
assert.deepEqual(passed, [], "nothing went to the origin");

// 1b. A query string changes nothing: the writers read back with ?v=<time>.
{
  const res = await worker.fetch(req("/banc/resultats.json?v=123"), { LIVE: bucket(both) });
  assert.equal(await res.text(), BODY);
  assert.deepEqual(passed, []);
}

// 2. A matching If-None-Match is a 304 with no body.
{
  const res = await worker.fetch(req("/banc/resultats.json", { headers: { "If-None-Match": '"abc"' } }), { LIVE: bucket(both) });
  assert.equal(res.status, 304);
  assert.equal(await res.text(), "");
}

// 3. HEAD answers the headers and no body.
{
  const res = await worker.fetch(req("/banc/resultats.json", { method: "HEAD" }), { LIVE: bucket(both) });
  assert.equal(res.status, 200);
  assert.equal(await res.text(), "");
  assert.equal(res.headers.get("Content-Length"), String(BODY.length));
}

// 4. Not in R2 yet: the origin answers (the transition, and a missing file).
{
  passed = [];
  const res = await worker.fetch(req("/console/instantane.json"), { LIVE: bucket({}) });
  assert.equal(res.headers.get("X-From"), "origin");
  assert.deepEqual(passed, ["/console/instantane.json"]);
}

// 5. R2 failing: the origin answers.
{
  const res = await worker.fetch(req("/banc/resultats.json"), { LIVE: bucket(both, { fail: true }) });
  assert.equal(res.headers.get("X-From"), "origin");
}

// 6. Any other path or method goes to the origin, even if the key exists.
{
  passed = [];
  const env = { LIVE: bucket({ ...both, "banc/autre.json": BODY }) };
  for (const [path, init] of [["/banc/autre.json"], ["/banc/resultats.jsonx"], ["/banc/"], ["/"], ["/banc/resultats.json", { method: "POST" }]]) {
    const res = await worker.fetch(req(path, init), env);
    assert.equal(res.headers.get("X-From"), "origin", path);
  }
  assert.equal(passed.length, 5);
}

globalThis.fetch = realFetch;
console.log("labodeludo-live: 7 cases pass");
