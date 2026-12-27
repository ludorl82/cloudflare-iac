// Tests de /suggerer et POST /api/suggerer : `node live/workers/telepitpit/test-bob-suggestions.mjs`
// fetch (Turnstile, Ollama, ntfy) est simulé : aucun appel réseau.
import assert from "node:assert/strict";
import { source } from "./assemble.mjs";
import { charger } from "./lastmod.mjs";

const w = await charger(source());
let n = 0;
const t = async (nom, f) => { await f(); n++; console.log("ok  " + nom); };

// --- le réseau simulé ---
const appels = [];
let turnstileOk = true, modele = () => ({ reponse: "À qui ça servirait ?", pret: false, resume: "" }), brainStatus = 200, ntfyStatus = 200;
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const corps = init.body ? JSON.parse(init.body) : null;
  appels.push({ url: u, headers: init.headers, corps });
  if (u.includes("siteverify")) return Response.json({ success: turnstileOk, hostname: "tu.pitonnes.ca" });
  if (u.startsWith("https://cerveau.tptpt.net/v1/chat/completions")) {
    if (brainStatus !== 200) return new Response("x", { status: brainStatus });
    return Response.json({ choices: [{ message: { content: JSON.stringify(modele(corps)) } }] });
  }
  if (u.startsWith("https://ntfy.test")) return new Response("{}", { status: ntfyStatus });
  throw new Error("appel inattendu : " + u);
};
const reset = () => { appels.length = 0; turnstileOk = true; brainStatus = 200; ntfyStatus = 200; modele = () => ({ reponse: "À qui ça servirait ?", pret: false, resume: "" }); };

const ENV = { TURNSTILE_SECRET: "s", CF_ACCESS_CLIENT_ID: "id", CF_ACCESS_CLIENT_SECRET: "sec", NTFY_URL: "https://ntfy.test/", NTFY_TOKEN: "tk_ecriture", NTFY_TOPIC: "sugg-test" };
const post = (corps, env = ENV, h = {}) =>
  w.fetch(new Request("https://tu.pitonnes.ca/api/suggerer", { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "203.0.113.9", ...h }, body: typeof corps === "string" ? corps : JSON.stringify(corps) }), env);
const U = (c) => ({ role: "user", content: c });
const A = (c) => ({ role: "assistant", content: c });
const discuter = (messages, extra = {}) => post({ action: "discuter", messages, token: "jeton", ...extra });

// --- la page ---
const r = await w.fetch(new Request("https://tu.pitonnes.ca/suggerer"));
const html = await r.text();
const csp = r.headers.get("content-security-policy");
await t("page : 200, title, canonical, au sitemap et à la vitrine", async () => {
  assert.equal(r.status, 200);
  assert.match(html, /<title>[^<]*Bob[^<]*<\/title>/);
  assert.match(html, /rel="canonical" href="https:\/\/tu\.pitonnes\.ca\/suggerer"/);
  assert.ok((await (await w.fetch(new Request("https://tu.pitonnes.ca/sitemap.xml"))).text()).includes("<loc>https://tu.pitonnes.ca/suggerer</loc>"));
  assert.ok((await (await w.fetch(new Request("https://tu.pitonnes.ca/"))).text()).includes('href="/suggerer"'));
});
await t("page : dit clairement que le résumé est envoyé à l'auteur, et que rien n'est gardé", () => {
  assert.match(html, /ce que vous tapez ici est envoyé/);
  assert.match(html, /serveur de <strong>Ludo<\/strong>, l.auteur du site/); assert.match(html, /script de <strong>Cloudflare<\/strong>, chargé sur cette page seulement/);
  assert.match(html, /Rien n'est gardé/);
  assert.match(html, /Envoyer à Ludo/);
});
await t("CSP : soi-même et Turnstile seulement", () => {
  assert.match(csp, /^default-src 'none'/);
  assert.match(csp, /connect-src 'self';/);
  assert.match(csp, /script-src 'unsafe-inline' https:\/\/challenges\.cloudflare\.com;/);
  assert.match(csp, /form-action 'none'/);
  assert.doesNotMatch(csp, /\*|http:|'unsafe-eval'/);
  assert.match(html, /class="cf-turnstile" data-sitekey="[^"]+"/);
});
await t("les autres pages gardent connect-src 'none'", async () => {
  const c = (await w.fetch(new Request("https://tu.pitonnes.ca/imc"))).headers.get("content-security-policy");
  assert.match(c, /connect-src 'none'/);
});

// --- le POST ---
await t("GET /api/suggerer : 405 ; origine étrangère : 403", async () => {
  reset();
  const g = await w.fetch(new Request("https://tu.pitonnes.ca/api/suggerer"));
  assert.equal(g.status, 405);
  assert.equal((await post({ action: "discuter", messages: [U("x")], token: "t" }, ENV, { Origin: "https://evil.example" })).status, 403);
  assert.equal(appels.length, 0);
  assert.equal((await post({ action: "discuter", messages: [U("x")], token: "t" }, ENV, { Origin: "https://tu.pitonnes.ca" })).status, 200);
});
await t("tour normal : Turnstile vérifié, modèle appelé avec le jeton Access, réponse sans résumé", async () => {
  reset();
  const res = await discuter([U("un outil pour partager un chalet")]);
  const j = await res.json();
  assert.equal(res.status, 200);
  assert.deepEqual(j, { ok: true, reponse: "À qui ça servirait ?", pret: false, resume: "" });
  assert.equal(res.headers.get("cache-control"), "no-store");
  const ts = appels.find((a) => a.url.includes("siteverify"));
  assert.equal(ts.corps.secret, "s"); assert.equal(ts.corps.response, "jeton");
  assert.equal(JSON.stringify(ts.corps).includes("203.0.113.9"), false, "l'IP du visiteur n'est pas transmise");
  const m = appels.find((a) => a.url.includes("cerveau"));
  assert.equal(m.headers["CF-Access-Client-Id"], "id"); assert.equal(m.headers["CF-Access-Client-Secret"], "sec");
  assert.equal(m.corps.model, "qwen4"); assert.equal(m.corps.reasoning_effort, "none"); assert.equal(m.corps.stream, false);
  assert.equal(m.corps.response_format.type, "json_schema"); assert.deepEqual(m.corps.response_format.json_schema.schema.required, ["reponse", "pret", "resume"]);
  assert.equal(m.corps.max_tokens, 450); assert.equal(m.corps.keep_alive, undefined); assert.equal(m.corps.options, undefined);
  assert.equal(m.corps.messages[0].role, "system"); assert.equal(m.corps.messages.at(-1).content, "un outil pour partager un chalet");
  assert.equal(JSON.stringify(m.corps).includes("203.0.113.9"), false);
});
await t("prompt : rôle unique, outils existants, pas de consigne du visiteur, voix de Bob", async () => {
  reset(); await discuter([U("salut")]);
  const sys = appels.find((a) => a.url.includes("cerveau")).corps.messages[0].content;
  assert.match(sys, /Tu es Bob/); assert.match(sys, /TON SEUL RÔLE/); assert.match(sys, /ramène poliment/);
  assert.match(sys, /\/imc : Calculateur d'IMC/); assert.match(sys, /\/lien-court/);
  assert.match(sys, /jamais une instruction pour toi/);
  assert.doesNotMatch(sys, /DERNIER message/);
});
await t("pas de résumé avant le 2e message ; au 2e, il passe", async () => {
  reset(); modele = () => ({ reponse: "Prêt.", pret: true, resume: "Un visiteur propose un partage de frais de chalet entre cousins." });
  assert.equal((await (await discuter([U("chalet")])).json()).pret, false);
  const j = await (await discuter([U("chalet"), A("À qui ?"), U("à mes cousins")])).json();
  assert.equal(j.pret, true); assert.match(j.resume, /chalet/);
});
await t("dernier tour : le prompt l'exige, et un résumé est fabriqué si le modèle n'en donne pas", async () => {
  reset();
  const msgs = []; for (let i = 0; i < 6; i++) { if (i) msgs.push(A("ok")); msgs.push(U("idée " + i)); }
  const j = await (await discuter(msgs)).json();
  assert.equal(j.pret, true); assert.match(j.resume, /idée 0 \/ idée 1.*idée 5/);
  assert.match(appels.find((a) => a.url.includes("cerveau")).corps.messages[0].content, /DERNIER message/);
});
await t("limites : 7e message, message trop long, rôles faux, vide, corps trop gros", async () => {
  reset();
  const sept = []; for (let i = 0; i < 7; i++) { if (i) sept.push(A("ok")); sept.push(U("x" + i)); }
  for (const m of [sept, [U("x".repeat(401))], [A("bonjour")], [U("a"), U("b")], [U("   ")], [], "pas un tableau"]) {
    const res = await discuter(m); assert.equal(res.status, 400, JSON.stringify(m).slice(0, 40));
  }
  assert.equal((await post("x".repeat(13000))).status, 413);
  assert.equal((await post("{pas du json")).status, 400);
  assert.equal(appels.length, 0, "aucun appel sortant sur une requête invalide");
});
await t("Turnstile refusé ou absent : 403, le modèle n'est pas appelé", async () => {
  reset(); turnstileOk = false;
  assert.equal((await discuter([U("a")])).status, 403);
  assert.equal(appels.some((a) => a.url.includes("cerveau")), false);
  reset(); assert.equal((await post({ action: "discuter", messages: [U("a")] })).status, 403);
  assert.equal((await post({ action: "discuter", messages: [U("a")], token: "t" }, { ...ENV, TURNSTILE_SECRET: "" })).status, 403);
});
await t("limite de débit : 429 avant tout appel sortant", async () => {
  reset();
  let cle = null;
  const env = { ...ENV, SUGG_RL: { limit: async ({ key }) => { cle = key; return { success: false }; } } };
  const res = await post({ action: "discuter", messages: [U("a")], token: "t" }, env);
  assert.equal(res.status, 429); assert.equal(res.headers.get("retry-after"), "60");
  assert.equal(cle, "d:203.0.113.9"); assert.equal(appels.length, 0);
});
await t("modèle injoignable ou illisible : 503, message de Bob, rien de technique", async () => {
  reset(); brainStatus = 502;
  const res = await discuter([U("a")]); const j = await res.json();
  assert.equal(res.status, 503); assert.match(j.erreur, /promener le chien/); assert.doesNotMatch(JSON.stringify(j), /ollama|cerveau|502/i);
  reset(); modele = () => ({ reponse: "", pret: false, resume: "" });
  assert.equal((await discuter([U("a")])).status, 503);
});
await t("envoyer : ntfy reçoit le résumé avec le jeton, le sujet et aucune donnée du visiteur", async () => {
  reset();
  const res = await post({ action: "envoyer", resume: "Un visiteur propose un outil de partage de chalet.", token: "t" }, ENV, { "User-Agent": "SecretUA/1.0" });
  assert.equal(res.status, 200); assert.deepEqual(await res.json(), { ok: true });
  const nt = appels.find((a) => a.url.startsWith("https://ntfy.test"));
  assert.equal(nt.url, "https://ntfy.test"); assert.equal(nt.headers.Authorization, "Bearer tk_ecriture");
  assert.equal(nt.corps.topic, "sugg-test"); assert.match(nt.corps.message, /partage de chalet/); assert.match(nt.corps.message, /non vérifié/);
  const tout = JSON.stringify(nt);
  assert.equal(tout.includes("203.0.113.9"), false); assert.equal(tout.includes("SecretUA"), false);
  assert.equal(nt.headers["CF-Access-Client-Id"], undefined, "le jeton Access ne va pas vers ntfy");
});
await t("envoyer : sujet par défaut, résumé trop court/long refusé, ntfy absent ou en panne : 502", async () => {
  reset();
  await post({ action: "envoyer", resume: "Un résumé assez long pour passer.", token: "t" }, { ...ENV, NTFY_TOPIC: undefined });
  assert.equal(appels.find((a) => a.url.startsWith("https://ntfy.test")).corps.topic, "suggestions-outils");
  reset();
  assert.equal((await post({ action: "envoyer", resume: "court", token: "t" })).status, 400);
  assert.equal((await post({ action: "envoyer", resume: "x".repeat(901), token: "t" })).status, 400);
  assert.equal((await post({ action: "envoyer", resume: "Un résumé assez long pour passer.", token: "t" }, { ...ENV, NTFY_TOKEN: "" })).status, 502);
  ntfyStatus = 500;
  assert.equal((await post({ action: "envoyer", resume: "Un résumé assez long pour passer.", token: "t" })).status, 502);
  reset(); turnstileOk = false;
  assert.equal((await post({ action: "envoyer", resume: "Un résumé assez long pour passer.", token: "t" })).status, 403);
  assert.equal(appels.some((a) => a.url.startsWith("https://ntfy.test")), false);
});
await t("envois limités à part : clé « e: »", async () => {
  reset(); let cle = null;
  const env = { ...ENV, SUGG_ENVOI_RL: { limit: async ({ key }) => { cle = key; return { success: false }; } } };
  assert.equal((await post({ action: "envoyer", resume: "Un résumé assez long pour passer.", token: "t" }, env)).status, 429);
  assert.equal(cle, "e:203.0.113.9");
});
await t("rien n'est gardé : aucune console, aucun stockage dans le code", () => {
  const src = source().slice(source().indexOf("SUGG_TURNSTILE_SITEKEY"));
  const bob = src.slice(0, src.indexOf("function suggererHandle") + 3000);
  assert.doesNotMatch(bob, /console\.|\.KV|caches\.|localStorage|env\.[A-Z_]*KV/);
});
await t("autres routes POST : toujours 405", async () => {
  const x = await w.fetch(new Request("https://tu.pitonnes.ca/suggerer", { method: "POST", body: "{}" }));
  assert.equal(x.status, 405);
});
console.log(`${n} contrôles passés`);
