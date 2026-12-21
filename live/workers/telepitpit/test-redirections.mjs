// Tests des redirections : `node live/workers/telepitpit/test-redirections.mjs`
// telepitpit.com, pitonnes.ca et www.pitonnes.ca renvoient à tu.pitonnes.ca (chemin et requête gardés) :
// 301, sauf /mcp en 308 (un POST garde sa méthode et son corps).
import assert from "node:assert/strict";
import { source } from "./assemble.mjs";
import { charger } from "./lastmod.mjs";

const w = await charger(source());
for (const h of ["telepitpit.com", "pitonnes.ca", "www.pitonnes.ca"]) {
  for (const [chemin, attendu] of [["/", 301], ["/imc?x=1&y=2", 301], ["/robots.txt", 301], ["/sitemap.xml", 301], ["/mcp", 308], ["/mcp/", 308]]) {
    const r = await w.fetch(new Request(`https://${h}${chemin}`, { redirect: "manual" }));
    assert.equal(r.status, attendu, `${h}${chemin}`);
    assert.equal(r.headers.get("location"), `https://tu.pitonnes.ca${chemin}`, `${h}${chemin}`);
  }
  const p = await w.fetch(new Request(`https://${h}/mcp`, { method: "POST", body: "{}", redirect: "manual" }));
  assert.equal(p.status, 308, `POST ${h}/mcp`);
  assert.equal(p.headers.get("location"), "https://tu.pitonnes.ca/mcp");
}
const ok = await w.fetch(new Request("https://tu.pitonnes.ca/imc"));
assert.equal(ok.status, 200);
console.log("redirections : ok");
