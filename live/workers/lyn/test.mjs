// Tests du Worker lyn (lyn.cx) : `node live/workers/lyn/test.mjs`
// Aucun réseau : fetch (DNS familial, Turnstile, Safe Browsing, ntfy) est simulé.
import assert from "node:assert/strict";
import worker from "./index.js";

const T = worker._t;
let n = 0;
const t = async (nom, f) => { await f(); n++; console.log("ok  " + nom); };

class KV {
  constructor() { this.m = new Map(); }
  async get(k) { return this.m.has(k) ? this.m.get(k) : null; }
  async put(k, v) { this.m.set(k, v); }
}
const env = (extra = {}) => ({ LYN_LIENS: new KV(), TURNSTILE_SECRET: "ts", ADMIN_SECRET: "admin-secret", NTFY_URL: "https://ntfy.exemple/", NTFY_TOKEN: "tk", ...extra });

// fetch simulé : dns[hote] = ["1.2.3.4"] | ["0.0.0.0"] | [] ; Turnstile : jeton "bon" ; Safe Browsing : url contenant "malveillant"
function faux({ dns = {}, sb = false, ntfy = [] } = {}) {
  return async (url, init = {}) => {
    const u = String(url);
    const rep = (o, status = 200) => new Response(JSON.stringify(o), { status });
    if (u.startsWith("https://family.cloudflare-dns.com/")) {
      const q = new URL(u), nom = q.searchParams.get("name"), type = q.searchParams.get("type");
      const d = dns[nom] ?? ["93.184.216.34"];
      if (d === "panne") return new Response("", { status: 500 });
      const bloque = d.includes("0.0.0.0");
      const rr = d.filter((x) => (type === "AAAA") === x.includes(":")).map((x) => ({ type: type === "AAAA" ? 28 : 1, data: x }));
      return rep({ Status: 0, Answer: rr, ...(bloque ? { Comment: ["EDE(17): Filtered"] } : {}) });
    }
    if (u.startsWith("https://challenges.cloudflare.com/")) return rep({ success: String(init.body.get("response")) === "bon" });
    if (u.startsWith("https://safebrowsing.googleapis.com/")) {
      if (sb === "panne") return new Response("", { status: 503 });
      return rep(JSON.parse(init.body).threatInfo.threatEntries[0].url.includes("malveillant") ? { matches: [{}] } : {});
    }
    if (u.startsWith("https://ntfy.exemple")) { ntfy.push(JSON.parse(init.body)); return rep({}); }
    throw new Error("appel inattendu : " + u);
  };
}
const appel = (e, chemin, init = {}, f = faux(), headers = {}) =>
  worker.fetch(new Request("https://lyn.cx" + chemin, { ...init, headers: { "CF-Connecting-IP": "203.0.113.7", ...headers, ...(init.headers || {}) } }), e, {}, f);
const creerJson = (e, url, token = "bon", f = faux()) =>
  appel(e, "/api/creer", { method: "POST", headers: { Origin: "https://tu.pitonnes.ca", "Content-Type": "application/json" }, body: JSON.stringify({ url, token }) }, f);

await t("codes : 6 caractères de l'alphabet sans voyelle, 5 000 tirages, aucun vulgaire", () => {
  assert.ok(!/[aeiouyl01]/.test(T.ALPHABET));
  for (let i = 0; i < 5000; i++) {
    const c = T.genererCode();
    assert.match(c, /^[bcdfghjkmnpqrstvwxz2-9]{6}$/);
    assert.ok(!T.codeVulgaire(c), c);
  }
});
await t("codes vulgaires rejetés, y compris en « leet »", () => {
  for (const c of ["xxxbcd", "bfckdm", "b5htbd", "kkkbcd", "bcdwtf", "bd4ssm"]) assert.ok(T.codeVulgaire(c), c);
  assert.ok(!T.codeVulgaire("bcdfgh"));
});
await t("URL : acceptées et normalisées", () => {
  assert.equal(T.validerUrl("exemple.ca/a?b=1").url, "https://exemple.ca/a?b=1");
  assert.equal(T.validerUrl("  http://Exemple.CA:80/x ").ok, true);
  assert.equal(T.validerUrl("https://exemple.ca:443").ok, true);
});
await t("URL : refus (schémas, IP, ports, identifiants, internes, raccourcisseurs, taille)", () => {
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "ftp://exemple.ca", "file:///etc/passwd", "mailto:a@b.ca",
    "http://127.0.0.1/", "http://192.168.1.1", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "https://[2001:db8::1]/",
    "https://exemple.ca:8080/", "https://u:p@exemple.ca", "https://localhost/", "https://monnas.local/", "https://x.internal/", "https://exemple", "https://a b.ca",
    "https://bit.ly/abc", "https://www.tinyurl.com/x", "https://lyn.cx/abcdef", "https://sous.lyncx.com", "https://exemple.ca/" + "a".repeat(2100), "", "   "]) {
    assert.equal(T.validerUrl(bad).ok, false, bad);
  }
  assert.equal(T.validerUrl("https://notbit.ly.exemple.ca").ok, true, "un domaine qui contient un raccourcisseur n'est pas un raccourcisseur");
});
await t("DNS : adresse privée et 0.0.0.0 refusées, valide acceptée, panne = exception", async () => {
  assert.equal((await T.verifierDns("ok.ca", faux())).ok, true);
  assert.equal((await T.verifierDns("adulte.ca", faux({ dns: { "adulte.ca": ["0.0.0.0"] } }))).ok, false);
  assert.equal((await T.verifierDns("interne.ca", faux({ dns: { "interne.ca": ["10.0.0.5"] } }))).ok, false);
  assert.equal((await T.verifierDns("vide.ca", faux({ dns: { "vide.ca": [] } }))).ok, false);
  await assert.rejects(T.verifierDns("x.ca", faux({ dns: { "x.ca": "panne" } })));
});
await t("création : succès, KV ne garde ni IP ni jeton", async () => {
  const e = env();
  const r = await creerJson(e, "https://exemple.ca/page");
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.match(j.code, /^[bcdfghjkmnpqrstvwxz2-9]{6}$/);
  assert.equal(j.lien, "https://lyn.cx/" + j.code);
  const garde = JSON.parse(e.LYN_LIENS.m.get("l:" + j.code));
  assert.deepEqual(Object.keys(garde).sort(), ["c", "r", "u", "x"]);
  assert.ok(![...e.LYN_LIENS.m.keys(), ...e.LYN_LIENS.m.values()].some((x) => x.includes("203.0.113.7") || x === "bon"));
  assert.equal(r.headers.get("access-control-allow-origin"), "https://tu.pitonnes.ca");
});
await t("création : Turnstile refusé, secret absent, mauvaise origine", async () => {
  assert.equal((await creerJson(env(), "https://exemple.ca", "mauvais")).status, 403);
  assert.equal((await creerJson(env({ TURNSTILE_SECRET: undefined }), "https://exemple.ca")).status, 503);
  const r = await appel(env(), "/api/creer", { method: "POST", headers: { Origin: "https://evil.example" }, body: "{}" });
  assert.equal(r.status, 403);
});
await t("création : adulte, Safe Browsing, DNS en panne, Safe Browsing en panne → refus, rien n'est gardé", async () => {
  let e = env();
  assert.equal((await creerJson(e, "https://adulte.ca", "bon", faux({ dns: { "adulte.ca": ["0.0.0.0"] } }))).status, 422);
  assert.equal((await creerJson(e, "https://malveillant.ca/x", "bon", faux({ sb: true }))).status, 200, "sans clé, Safe Browsing est ignoré");
  e = env({ SAFE_BROWSING_KEY: "k" });
  assert.equal((await creerJson(e, "https://malveillant.ca/x", "bon", faux())).status, 422);
  assert.equal((await creerJson(e, "https://ok.ca", "bon", faux({ sb: "panne" }))).status, 503);
  assert.equal((await creerJson(e, "https://ok.ca", "bon", faux({ dns: { "ok.ca": "panne" } }))).status, 503);
  assert.ok(![...e.LYN_LIENS.m.keys()].some((k) => k.startsWith("l:")));
});
await t("création : plafond quotidien par IP", async () => {
  const e = env();
  for (let i = 0; i < 20; i++) assert.equal((await creerJson(e, "https://exemple.ca/" + i)).status, 200);
  assert.equal((await creerJson(e, "https://exemple.ca/z")).status, 429);
  const autre = await appel(e, "/api/creer", { method: "POST", headers: { Origin: "https://tu.pitonnes.ca", "CF-Connecting-IP": "198.51.100.9" }, body: JSON.stringify({ url: "https://exemple.ca/y", token: "bon" }) });
  assert.equal(autre.status, 200);
});
await t("création : limite de rafale (binding) → 429", async () => {
  const e = env({ LYN_RL: { limit: async () => ({ success: false }) } });
  assert.equal((await creerJson(e, "https://exemple.ca")).status, 429);
});
await t("aperçu : montre la destination, ne redirige pas, lien Signaler ; échappement HTML", async () => {
  const e = env();
  await e.LYN_LIENS.put("l:bcdfgh", JSON.stringify({ u: 'https://exemple.ca/?a="><script>x</script>', c: "2026-11-12", r: 0, x: 0 }));
  const r = await appel(e, "/BCDFGH");
  assert.equal(r.status, 200);
  const h = await r.text();
  assert.match(h, /class="hote">exemple\.ca</);
  assert.ok(h.includes("/signaler/bcdfgh") && !h.includes("<script>x") && !h.includes('"><script'));
  assert.match(r.headers.get("content-security-policy"), /default-src 'none'/);
  assert.equal(r.headers.get("cache-control"), "no-store");
  assert.ok(h.includes("Continuer vers exemple.ca"));
  assert.equal(r.headers.get("location"), null);
  assert.equal((await appel(e, "/zzzzzz")).status, 404);
});
await t("aperçu : redirection automatique à 5 s (meta refresh, sans JS), compte à rebours, Continuer, Signaler", async () => {
  const e = env();
  const dest = "https://exemple.ca/a?x=1&y=2";
  await e.LYN_LIENS.put("l:bcdfgh", JSON.stringify({ u: dest, c: "2026-11-12", r: 0, x: 0 }));
  const r = await appel(e, "/bcdfgh");
  const h = await r.text();
  assert.match(h, /<meta http-equiv="refresh" content="5;url=https:\/\/exemple\.ca\/a\?x=1&amp;y=2">/);
  assert.match(h, /dans <strong id="n">5<\/strong> secondes/);
  assert.ok(h.includes('href="https://exemple.ca/a?x=1&amp;y=2" rel="noopener noreferrer nofollow">Continuer'));
  assert.ok(h.includes("/signaler/bcdfgh"));
  assert.equal(r.headers.get("location"), null, "pas de redirection HTTP : c'est la page qui redirige");
  const csp = r.headers.get("content-security-policy");
  assert.match(csp, /script-src 'unsafe-inline'/); assert.match(csp, /default-src 'none'/); assert.doesNotMatch(csp, /connect-src|\*/);
  // le script du compte à rebours : décrémente de 5 à 0 sans jamais toucher à l'adresse
  const m = h.match(/<script>([\s\S]*?)<\/script>/);
  assert.doesNotMatch(m[1], /location|href|fetch/);
  assert.equal([...h.matchAll(/<script/g)].length, 1);
  // une destination piégée ne sort pas de l'attribut du meta
  await e.LYN_LIENS.put("l:bcdfgj", JSON.stringify({ u: 'https://exemple.ca/"><meta http-equiv="refresh" content="0;url=https://evil.example', c: "2026-11-12", r: 0, x: 0 }));
  const p = await (await appel(e, "/bcdfgj")).text();
  assert.equal([...p.matchAll(/http-equiv="refresh"/g)].length, 1);
});
await t("lien suspendu : 410, AUCUNE redirection (ni meta, ni script, ni lien vers la destination)", async () => {
  const e = env();
  await e.LYN_LIENS.put("l:bcdfgh", JSON.stringify({ u: "https://exemple.ca/", c: "2026-11-12", r: 3, x: 1 }));
  const r = await appel(e, "/bcdfgh");
  const h = await r.text();
  assert.equal(r.status, 410);
  assert.doesNotMatch(h, /refresh|<script|exemple\.ca/);
  assert.equal(r.headers.get("location"), null);
  assert.doesNotMatch(r.headers.get("content-security-policy"), /script-src/);
});
await t("signalement : alerte ntfy à CHAQUE signalement, suspension automatique à 3 personnes", async () => {
  const e = env(), ntfy = [], f = faux({ ntfy });
  await e.LYN_LIENS.put("l:bcdfgh", JSON.stringify({ u: "https://exemple.ca/", c: "2026-11-12", r: 0, x: 0 }));
  const signaler = (ip) => appel(e, "/signaler/bcdfgh", { method: "POST", headers: { "CF-Connecting-IP": ip, "Content-Type": "application/x-www-form-urlencoded" }, body: "motif=adulte" }, f);
  assert.equal((await signaler("198.51.100.1")).status, 200);
  assert.equal((await signaler("198.51.100.1")).status, 200); // même personne : alerte quand même, mais un seul compte
  assert.equal(ntfy.length, 2);
  assert.equal(JSON.parse(e.LYN_LIENS.m.get("l:bcdfgh")).r, 1);
  await signaler("198.51.100.2"); await signaler("198.51.100.3");
  assert.equal(JSON.parse(e.LYN_LIENS.m.get("l:bcdfgh")).x, 1);
  assert.equal((await appel(e, "/bcdfgh")).status, 410);
  assert.match(ntfy[0].actions[0].url, /^https:\/\/lyn\.cx\/x\/bcdfgh\/[A-Za-z0-9_-]{20,}$/);
  assert.equal(ntfy[0].topic, "lyn-cx");
});
await t("désactivation signée : mauvaise signature = 404 ; GET ne change rien ; POST désactive / réactive", async () => {
  const e = env(), ntfy = [], f = faux({ ntfy });
  await e.LYN_LIENS.put("l:bcdfgh", JSON.stringify({ u: "https://exemple.ca/", c: "2026-11-12", r: 0, x: 0 }));
  await appel(e, "/signaler/bcdfgh", { method: "POST", body: "motif=autre", headers: { "Content-Type": "application/x-www-form-urlencoded" } }, f);
  const chemin = new URL(ntfy[0].actions[0].url).pathname;
  assert.equal((await appel(e, chemin.slice(0, -1) + "A")).status, 404);
  assert.equal((await appel(e, "/x/bcdfgh/" + "A".repeat(43), { method: "POST", body: "action=desactiver", headers: { "Content-Type": "application/x-www-form-urlencoded" } })).status, 404);
  assert.equal((await appel(e, chemin)).status, 200);
  assert.equal(JSON.parse(e.LYN_LIENS.m.get("l:bcdfgh")).x, 0, "un simple GET (aperçu de lien d'une messagerie) ne désactive rien");
  await appel(e, chemin, { method: "POST", body: "action=desactiver", headers: { "Content-Type": "application/x-www-form-urlencoded" } });
  assert.equal((await appel(e, "/bcdfgh")).status, 410);
  await appel(e, chemin, { method: "POST", body: "action=reactiver", headers: { "Content-Type": "application/x-www-form-urlencoded" } });
  assert.equal((await appel(e, "/bcdfgh")).status, 200);
});
await t("lyncx.com renvoie au formulaire ; racine de lyn.cx aussi ; conditions ; robots", async () => {
  const r = await worker.fetch(new Request("https://lyncx.com/n-importe"), env(), {}, faux());
  assert.equal(r.status, 302); assert.equal(r.headers.get("location"), "https://tu.pitonnes.ca/lien-court");
  assert.equal((await appel(env(), "/")).headers.get("location"), "https://tu.pitonnes.ca/lien-court");
  const c = await (await appel(env(), "/conditions")).text();
  assert.match(c, /Conditions d'utilisation/);
  assert.match(await (await appel(env(), "/robots.txt")).text(), /Disallow: \//);
});
await t("repli formulaire HTML (/creer) : lien affiché ; refus affiché", async () => {
  const e = env(), corps = (u, tk) => new URLSearchParams({ url: u, "cf-turnstile-response": tk });
  const ok = await appel(e, "/creer", { method: "POST", body: corps("https://exemple.ca", "bon") });
  assert.match(await ok.text(), /https:\/\/lyn\.cx\/[a-z0-9]{6}/);
  const non = await appel(e, "/creer", { method: "POST", body: corps("http://127.0.0.1", "bon") });
  assert.equal(non.status, 400);
});
console.log(`\n${n} contrôles passés`);
