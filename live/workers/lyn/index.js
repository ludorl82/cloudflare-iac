/**
 * lyn — le raccourcisseur d'adresses public de Ludo : lyn.cx (et lyncx.com, qui renvoie au formulaire).
 *
 * Le FORMULAIRE de création est un outil de tu.pitonnes.ca (/lien-court). Ce Worker garde les liens
 * (KV `LYN_LIENS`), les sert, et fait toute la vérification. Fichier ESM unique, sans build (comme lbdl
 * et telepitpit : content_sha256 se calcule au plan).
 *
 * Routes de lyn.cx :
 *   GET  /CODE                  aperçu : destination, compte à rebours de 5 s puis redirection (meta refresh), « Continuer », « Signaler » ; lien suspendu : 410, aucune redirection
 *   POST /api/creer             création, JSON (appelé par tu.pitonnes.ca/lien-court ; CORS limité à tu.pitonnes.ca)
 *   POST /creer                 création, formulaire HTML (repli sans JavaScript du formulaire ; Turnstile l'exige quand même)
 *   GET|POST /signaler/CODE     signalement (limité par IP) : alerte ntfy à CHAQUE signalement
 *   GET|POST /x/CODE/SIGNATURE  désactiver / réactiver un lien : l'adresse signée que porte l'alerte ntfy
 *   GET  /conditions            conditions d'utilisation
 *
 * Protections (voir aussi la description de la PR) :
 *  1. Codes au hasard seulement (aucun texte choisi) : 6 caractères, sans voyelle ni « l/y » ; une liste
 *     de syllabes vulgaires (même en « leet ») est rejetée et le code retiré au sort.
 *  2. Destination vérifiée à la création : schéma http(s), pas d'adresse IP, pas de raccourcisseur connu,
 *     DNS familial de Cloudflare (adulte + maliciels, via DoH), Google Safe Browsing si SAFE_BROWSING_KEY existe.
 *     Tout échec de vérification REFUSE la création (on ne laisse jamais passer faute de réponse).
 *  3. Turnstile + limite de débit par IP (binding LYN_RL) + plafond quotidien par IP et global (KV).
 *  4. Aperçu avant la redirection, avec « Signaler ».
 *  5. Désactivation : adresse signée (HMAC) envoyée dans l'alerte ntfy ; suspension automatique à
 *     AUTO_SUSPENDRE signalements de personnes différentes.
 *  6. Rien de personnel gardé : un lien = {destination, jour de création, nombre de signalements,
 *     désactivé ?}. L'IP ne sert qu'à des compteurs expirants, sous forme de HMAC salé par le jour ;
 *     aucun console.log, pas d'observabilité.
 *
 * TURNSTILE_SECRET (obligatoire pour créer) vient du widget Turnstile géré par tofu (workers-lyn.tf).
 * Les autres secrets sont posés à la main (hors dépôt ET hors état tofu : `keep_bindings = ["secret_text"]`) :
 *   ADMIN_SECRET (obligatoire : signe les adresses de
 *   désactivation et sale les compteurs), NTFY_URL + NTFY_TOKEN (alertes ; NTFY_TOPIC facultatif, défaut
 *   « lyn-cx » ; CF_ACCESS_CLIENT_ID / CF_ACCESS_CLIENT_SECRET si ntfy est derrière Access),
 *   SAFE_BROWSING_KEY (facultatif).
 */

const BASE = "https://lyn.cx";
const FORMULAIRE = "https://tu.pitonnes.ca/lien-court";
const ORIGINE_FORMULAIRE = "https://tu.pitonnes.ca";
const ALPHABET = "bcdfghjkmnpqrstvwxz23456789"; // 27 : aucune voyelle, ni l (≈1), ni y, ni 0 1
const LONGUEUR_CODE = 6;
const AUTO_SUSPENDRE = 3; // 0 : pas de suspension automatique
const MAX_PAR_IP_PAR_JOUR = 20;
const MAX_SIGNALEMENTS_PAR_IP_PAR_JOUR = 10;
const MAX_PAR_JOUR_TOTAL = 1000;
const URL_MAX = 2000;
const CORPS_MAX = 8 * 1024;

// Raccourcisseurs et redirecteurs connus : un lien court vers un lien court cache la destination.
const RACCOURCISSEURS = [
  "lyn.cx", "lyncx.com", "lbdl.dev", "bit.ly", "bitly.com", "bit.do", "tinyurl.com", "tiny.cc", "t.co", "goo.gl", "ow.ly",
  "is.gd", "v.gd", "buff.ly", "rebrand.ly", "rb.gy", "cutt.ly", "shorturl.at", "short.io", "shorte.st", "adf.ly", "s.id",
  "t.ly", "bl.ink", "lnkd.in", "fb.me", "wp.me", "dlvr.it", "ift.tt", "trib.al", "tr.ee", "qr.ae", "1url.com", "clck.ru",
  "vk.cc", "u.to", "x.co", "soo.gd", "mcaf.ee", "amzn.to", "ln.run", "link.tree", "urlz.fr", "lstu.fr", "kutt.it", "spoo.me",
  "tny.im", "chilp.it", "hyperurl.co", "zpr.io", "l.ead.me", "gg.gg", "2u.pw", "shrtco.de", "shorturl.com", "0rz.tw",
];
const SUFFIXES_INTERNES = [".local", ".localhost", ".internal", ".lan", ".home.arpa", ".onion", ".test", ".invalid", ".example"];

// Syllabes vulgaires (sans voyelles, ou avec les chiffres « leet » remplacés) : un code qui en contient est rejeté.
const LEET = { 2: "z", 3: "e", 4: "a", 5: "s", 6: "g", 7: "t", 8: "b", 9: "g" };
const VULGAIRE = [
  "fck", "fuk", "fvk", "fcuk", "sht", "shit", "btch", "bch", "cnt", "cunt", "dck", "dik", "dick", "cok", "cock", "pss", "piss",
  "tit", "tts", "ass", "azz", "sex", "sx", "xxx", "nazi", "nzi", "nig", "ngr", "fag", "fgt", "kkk", "wtf", "pnis", "penis",
  "vgn", "cum", "cmm", "slt", "slut", "whr", "hor", "porn", "prn", "rape", "rpe", "anal", "anl", "gay", "tbk", "crss", "cul",
  "con", "cnn", "pute", "ptn", "chnt", "mrd", "merd", "bit", "bt", "zob", "nik", "nqr", "pd",
].filter((s) => s.length >= 3);

/* ---------- utilitaires ---------- */
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const jour = () => new Date().toISOString().slice(0, 10);
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function hmac(cle, texte) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(cle), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(texte)));
}
function egalConstant(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const entier = (n) => {
  const a = new Uint32Array(1), lim = Math.floor(4294967296 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
};

/* ---------- 1. codes ---------- */
function codeVulgaire(code) {
  const norm = code.replace(/[2-9]/g, (c) => LEET[c]);
  return VULGAIRE.some((s) => norm.includes(s) || code.includes(s));
}
function genererCode() {
  for (;;) {
    let c = "";
    for (let i = 0; i < LONGUEUR_CODE; i++) c += ALPHABET[entier(ALPHABET.length)];
    if (!codeVulgaire(c)) return c;
  }
}
const CODE_RE = /^[a-z0-9]{6}$/;

/* ---------- 2. destination ---------- */
const ADRESSE_V4 = /^\d{1,3}(\.\d{1,3}){3}$/;
function ipPriveeOuReservee(ip) {
  if (ip.includes(":")) {
    const s = ip.toLowerCase();
    return s === "::" || s === "::1" || /^f[cd]/.test(s) || /^fe[89ab]/.test(s) || s.startsWith("::ffff:") || s.startsWith("ff");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
}

/** { ok:true, url } ou { ok:false, erreur }. Aucune requête réseau. */
function validerUrl(brut) {
  let s = String(brut ?? "").trim();
  if (!s) return { ok: false, erreur: "Entrez une adresse." };
  if (s.length > URL_MAX) return { ok: false, erreur: `Adresse trop longue (${URL_MAX} caractères au plus).` };
  if (/[\u0000-\u001f\u007f\s]/.test(s)) return { ok: false, erreur: "L'adresse ne doit pas contenir d'espace ni de caractère de contrôle." };
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
    if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(s)) return { ok: false, erreur: "Seules les adresses http et https sont permises." };
    s = "https://" + s;
  }
  let u;
  try { u = new URL(s); } catch { return { ok: false, erreur: "Adresse invalide." }; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return { ok: false, erreur: "Seules les adresses http et https sont permises." };
  if (u.username || u.password) return { ok: false, erreur: "Les adresses avec identifiant ou mot de passe sont refusées." };
  if (u.port && u.port !== "80" && u.port !== "443") return { ok: false, erreur: "Les ports non standards sont refusés." };
  const h = u.hostname.replace(/\.$/, "").toLowerCase();
  if (h.startsWith("[") || h.includes(":") || ADRESSE_V4.test(h) || /^0x/i.test(h) || /^\d+$/.test(h)) {
    return { ok: false, erreur: "Les adresses IP sont refusées : utilisez un nom de domaine." };
  }
  if (!/^(?:[a-z0-9-]+\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)$/.test(h) || SUFFIXES_INTERNES.some((x) => h.endsWith(x))) {
    return { ok: false, erreur: "Nom de domaine invalide ou interne." };
  }
  if (RACCOURCISSEURS.some((d) => h === d || h.endsWith("." + d))) return { ok: false, erreur: "Les adresses déjà raccourcies sont refusées : donnez l'adresse d'origine." };
  return { ok: true, url: u.href, hote: h };
}

const DOH_FAMILLE = "https://family.cloudflare-dns.com/dns-query";

/** DNS familial de Cloudflare (1.1.1.3). { ok:true } ou { ok:false, erreur } ; lève si le résolveur est injoignable. */
async function verifierDns(hote, fetchFn = fetch) {
  const demander = async (type) => {
    const r = await fetchFn(`${DOH_FAMILLE}?name=${encodeURIComponent(hote)}&type=${type}`, { headers: { accept: "application/dns-json" } });
    if (!r.ok) throw new Error("doh " + r.status);
    return r.json();
  };
  const [a, aaaa] = await Promise.all([demander("A"), demander("AAAA")]);
  const reponses = [];
  let filtre = false;
  for (const j of [a, aaaa]) {
    if (j.Status === 2) throw new Error("servfail");
    if ((j.Comment || []).some((c) => /filtered|blocked/i.test(String(c)))) filtre = true;
    for (const r of j.Answer || []) if (r.type === 1 || r.type === 28) reponses.push(String(r.data));
  }
  if (filtre || reponses.some((d) => d === "0.0.0.0" || d === "::")) {
    return { ok: false, erreur: "Ce site est bloqué par le filtre « adulte et maliciels » : lien refusé." };
  }
  if (reponses.length === 0) return { ok: false, erreur: "Ce nom de domaine ne mène à aucun serveur." };
  if (reponses.some(ipPriveeOuReservee)) return { ok: false, erreur: "Ce nom de domaine pointe vers une adresse interne : lien refusé." };
  return { ok: true };
}

/** Google Safe Browsing v4. { ok } ; lève si l'API échoue. Ignorée sans clé. */
async function verifierSafeBrowsing(url, cle, fetchFn = fetch) {
  if (!cle) return { ok: true, ignore: true };
  const r = await fetchFn("https://safebrowsing.googleapis.com/v4/threatMatches:find", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": cle },
    body: JSON.stringify({
      client: { clientId: "lyn-cx", clientVersion: "1.0" },
      threatInfo: {
        threatTypes: ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE", "POTENTIALLY_HARMFUL_APPLICATION"],
        platformTypes: ["ANY_PLATFORM"],
        threatEntryTypes: ["URL"],
        threatEntries: [{ url }],
      },
    }),
  });
  if (!r.ok) throw new Error("sb " + r.status);
  const j = await r.json();
  return j.matches && j.matches.length ? { ok: false, erreur: "Google Safe Browsing signale cette adresse comme dangereuse : lien refusé." } : { ok: true };
}

async function verifierTurnstile(jeton, secret, fetchFn = fetch) {
  if (!secret || !jeton || typeof jeton !== "string" || jeton.length > 2048) return false;
  const r = await fetchFn("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret, response: jeton }), // pas d'IP transmise
  });
  if (!r.ok) throw new Error("turnstile " + r.status);
  return !!(await r.json()).success;
}

/* ---------- 3. débit ---------- */
function ipDe(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "inconnue";
  // IPv6 : le préfixe /64 (un abonné reçoit un /64 entier)
  return ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip;
}
/** Compteur quotidien par IP (HMAC salé par le jour, expire en 2 jours). Rend true si sous le plafond. */
async function compter(env, nature, request, plafond) {
  const cle = `rl:${nature}:${jour()}:${(await hmac(env.ADMIN_SECRET || "lyn", jour() + "|" + ipDe(request))).slice(0, 22)}`;
  const n = Number(await env.LYN_LIENS.get(cle)) || 0;
  if (n >= plafond) return false;
  await env.LYN_LIENS.put(cle, String(n + 1), { expirationTtl: 172800 });
  return true;
}
async function rafale(env, request, prefixe) {
  if (!env.LYN_RL) return true;
  const { success } = await env.LYN_RL.limit({ key: prefixe + ipDe(request) });
  return success;
}

/* ---------- présentation ---------- */
const CSP = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";
const ENTETES_HTML = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Content-Security-Policy": CSP,
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};
const STYLE = `:root{--bg:#fafaf7;--fg:#1d2420;--mut:#5b655f;--card:#fff;--bd:#d9ddd6;--ac:#1f6f54;--acfg:#fff;--al:#8a2c1f}
@media(prefers-color-scheme:dark){:root{--bg:#141815;--fg:#e8ece8;--mut:#9aa59d;--card:#1c211d;--bd:#323a34;--ac:#52b58f;--acfg:#0d1a13;--al:#f08b7b}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:18px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:34rem;margin:0 auto;padding:1.25rem 16px 3rem}h1{font-size:1.5rem;margin:.5rem 0}.mut{color:var(--mut);font-size:.9rem}
.card{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:1rem;margin:1rem 0}
.hote{font-size:1.6rem;font-weight:700;overflow-wrap:anywhere;margin:.2rem 0}.url{font-family:ui-monospace,monospace;font-size:.85rem;overflow-wrap:anywhere;color:var(--mut)}
.go{display:block;width:100%;text-align:center;text-decoration:none;font:inherit;font-weight:700;padding:.85rem;border:0;border-radius:8px;background:var(--ac);color:var(--acfg);cursor:pointer}
.alt{display:inline-block;margin-top:.8rem;font:inherit;padding:.5rem .8rem;border:1px solid var(--bd);border-radius:8px;background:var(--card);color:var(--fg);text-decoration:none;cursor:pointer}
.al{color:var(--al)}a{color:var(--ac)}select{width:100%;font:inherit;padding:.7rem;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--fg)}
label{display:block;font-weight:600;margin:.8rem 0 .25rem}:focus-visible{outline:3px solid var(--ac);outline-offset:2px}`;

const html = (titre, corps, status = 200, extra = {}, tete = "") =>
  new Response(
    `<!doctype html><html lang="fr-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">${tete}<title>${esc(titre)} | lyn.cx</title><style>${STYLE}</style></head><body><main>
${corps}
<p class="mut"><a href="${BASE}/conditions">Conditions d'utilisation</a> · <a href="${FORMULAIRE}">Créer un lien court</a></p></main></body></html>`,
    { status, headers: { ...ENTETES_HTML, ...extra } },
  );

const CONDITIONS = `<h1>Conditions d'utilisation de lyn.cx</h1>
<p>lyn.cx raccourcit une adresse web. C'est un service gratuit, personnel et offert tel quel, sans garantie : il peut changer ou s'arrêter, et un lien peut être désactivé ou supprimé en tout temps, sans préavis.</p>
<h2>Ce qui est interdit</h2>
<p>Contenu pour adultes, obscène, haineux, violent ou illégal ; hameçonnage, maliciels, arnaques ; harcèlement ; tout lien qui cache une destination trompeuse. L'utilisateur est seul responsable des adresses qu'il raccourcit : lyn.cx ne contrôle pas les sites vers lesquels il redirige.</p>
<h2>Les vérifications</h2>
<p>À la création, l'adresse est vérifiée automatiquement : filtre « adulte et maliciels » du DNS familial de Cloudflare et, quand il est activé, Google Safe Browsing (qui reçoit alors l'adresse à vérifier). Une adresse refusée n'est pas gardée. Un visiteur voit toujours la destination avant d'y aller et peut signaler le lien ; plusieurs signalements désactivent le lien automatiquement.</p>
<h2>Ce qui est gardé</h2>
<p>Pour chaque lien : l'adresse de destination, le jour de création, le nombre de signalements et son état (actif ou désactivé). Pas de compte, pas de témoin (cookie), pas de traceur, pas de journal des visites, et l'adresse IP du visiteur n'est pas enregistrée avec le lien. L'IP ne sert qu'à limiter les abus : elle est transformée en une empreinte non réversible, salée par le jour, qui expire en deux jours. Le service tourne sur Cloudflare (hébergement, Turnstile contre les robots).</p>
<h2>Signaler un lien</h2>
<p>Sur la page d'aperçu de n'importe quel lien, « Signaler ce lien ». Chaque signalement est lu.</p>`;

// Redirection automatique de l'aperçu : meta refresh (sans JavaScript) ; le compte à rebours visible est
// un petit script qui ne fait que changer le chiffre (la redirection ne dépend pas de lui).
const DELAI_REDIRECTION = 5;
function apercu(code, lien) {
  const u = new URL(lien.u);
  return html(
    "Lien court",
    `<h1>Vous allez quitter lyn.cx</h1>
<div class="card"><p class="mut">Ce lien court mène à :</p><p class="hote">${esc(u.hostname)}</p><p class="url">${esc(lien.u.length > 400 ? lien.u.slice(0, 400) + "…" : lien.u)}</p></div>
<p class="mut">Ce lien a été créé par un visiteur : lyn.cx ne contrôle pas le site. Vérifiez que l'adresse ci-dessus est bien celle que vous attendez.</p>
<p id="cr" role="timer" aria-live="off">Redirection automatique dans <strong id="n">${DELAI_REDIRECTION}</strong> secondes.</p>
<a class="go" href="${esc(lien.u)}" rel="noopener noreferrer nofollow">Continuer vers ${esc(u.hostname)} maintenant</a>
<a class="alt" href="${BASE}/signaler/${code}">Signaler ce lien</a>
<script>(function(){var n=${DELAI_REDIRECTION},e=document.getElementById("n"),t=setInterval(function(){n--;if(n<=0){clearInterval(t);n=0}e.textContent=n},1000)})()</script>`,
    200,
    { "Content-Security-Policy": CSP + "; script-src 'unsafe-inline'" },
    `<meta http-equiv="refresh" content="${DELAI_REDIRECTION};url=${esc(lien.u)}">`,
  );
}

/* ---------- KV ---------- */
const lireLien = async (env, code) => {
  const v = await env.LYN_LIENS.get(`l:${code}`);
  if (!v) return null;
  try { return JSON.parse(v); } catch { return null; }
};
const ecrireLien = (env, code, lien) => env.LYN_LIENS.put(`l:${code}`, JSON.stringify(lien));

/* ---------- création ---------- */
const MESSAGES = {
  turnstile: "La vérification anti-robot a échoué : rechargez la page et réessayez.",
  debit: "Trop de demandes : réessayez dans une minute.",
  plafond: "Limite quotidienne atteinte : réessayez demain.",
  indispo: "La vérification de l'adresse est indisponible pour le moment : réessayez dans quelques minutes.",
  nonconfigure: "Le service n'est pas encore activé.",
};

/** Rend { status, corps } où corps = { ok:true, code, lien } ou { ok:false, erreur }. */
async function creer(request, env, entree, fetchFn = fetch) {
  const non = (status, erreur) => ({ status, corps: { ok: false, erreur } });
  if (!env.TURNSTILE_SECRET || !env.ADMIN_SECRET || !env.LYN_LIENS) return non(503, MESSAGES.nonconfigure);
  if (!(await rafale(env, request, "c:"))) return non(429, MESSAGES.debit);
  let turnstileOk;
  try { turnstileOk = await verifierTurnstile(entree.token, env.TURNSTILE_SECRET, fetchFn); } catch { return non(503, MESSAGES.indispo); }
  if (!turnstileOk) return non(403, MESSAGES.turnstile);
  const v = validerUrl(entree.url);
  if (!v.ok) return non(400, v.erreur);
  if (!(await compter(env, "creer", request, MAX_PAR_IP_PAR_JOUR))) return non(429, MESSAGES.plafond);
  if (!(await compter(env, "total", { headers: new Headers({ "CF-Connecting-IP": "global" }) }, MAX_PAR_JOUR_TOTAL))) return non(429, MESSAGES.plafond);
  try {
    const dns = await verifierDns(v.hote, fetchFn);
    if (!dns.ok) return non(422, dns.erreur);
    const sb = await verifierSafeBrowsing(v.url, env.SAFE_BROWSING_KEY, fetchFn);
    if (!sb.ok) return non(422, sb.erreur);
  } catch { return non(503, MESSAGES.indispo); }
  let code;
  for (let i = 0; i < 8; i++) {
    const c = genererCode();
    if (!(await env.LYN_LIENS.get(`l:${c}`))) { code = c; break; }
  }
  if (!code) return non(503, MESSAGES.indispo);
  await ecrireLien(env, code, { u: v.url, c: jour(), r: 0, x: 0 });
  return { status: 200, corps: { ok: true, code, lien: `${BASE}/${code}` } };
}

/* ---------- signalement et désactivation ---------- */
const MOTIFS = { adulte: "Contenu pour adultes ou obscène", hameconnage: "Hameçonnage ou arnaque", maliciel: "Maliciel ou site dangereux", autre: "Autre abus" };
const signature = (env, code) => hmac(env.ADMIN_SECRET, "x:" + code);

async function alerter(env, code, lien, motif, total, fetchFn = fetch) {
  if (!env.NTFY_URL || !env.ADMIN_SECRET) return;
  const lienAdmin = `${BASE}/x/${code}/${await signature(env, code)}`;
  const entetes = { "Content-Type": "application/json" };
  if (env.NTFY_TOKEN) entetes.Authorization = "Bearer " + env.NTFY_TOKEN;
  if (env.CF_ACCESS_CLIENT_ID) { entetes["CF-Access-Client-Id"] = env.CF_ACCESS_CLIENT_ID; entetes["CF-Access-Client-Secret"] = env.CF_ACCESS_CLIENT_SECRET || ""; }
  try {
    await fetchFn(String(env.NTFY_URL).replace(/\/+$/, ""), {
      method: "POST",
      headers: entetes,
      body: JSON.stringify({
        topic: env.NTFY_TOPIC || "lyn-cx",
        title: `Signalement lyn.cx/${code}${lien.x ? " (déjà désactivé)" : ""}`,
        message: `${MOTIFS[motif] || MOTIFS.autre}\nDestination : ${lien.u.slice(0, 300)}\nSignalements : ${total}`,
        priority: 4,
        tags: ["warning"],
        click: lienAdmin,
        actions: [{ action: "view", label: "Désactiver", url: lienAdmin }],
      }),
    });
  } catch { /* l'alerte est un effort : le signalement reste enregistré */ }
}

async function signaler(request, env, code, fetchFn) {
  const lien = await lireLien(env, code);
  if (!lien) return html("Lien introuvable", `<h1>Lien introuvable</h1><p>Ce lien n'existe pas ou a été supprimé.</p>`, 404);
  if (request.method === "GET") {
    return html(
      "Signaler un lien",
      `<h1>Signaler ce lien</h1><div class="card"><p class="hote">${esc(new URL(lien.u).hostname)}</p><p class="url">${esc(lien.u.slice(0, 400))}</p></div>
<form method="post" action="${BASE}/signaler/${code}"><label for="m">Pourquoi ?</label><select id="m" name="motif">${Object.entries(MOTIFS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("")}</select>
<button class="go" type="submit" style="margin-top:1rem">Envoyer le signalement</button></form>`,
    );
  }
  if (!(await rafale(env, request, "s:")) || !(await compter(env, "signal", request, MAX_SIGNALEMENTS_PAR_IP_PAR_JOUR))) {
    return html("Trop de demandes", `<h1>Trop de demandes</h1><p>Réessayez plus tard.</p>`, 429);
  }
  const f = await request.formData().catch(() => null);
  const motif = f && MOTIFS[f.get("motif")] ? f.get("motif") : "autre";
  // une personne (empreinte du jour) ne compte qu'une fois par lien et par jour
  const unique = `rp:${code}:${(await hmac(env.ADMIN_SECRET || "lyn", jour() + "|" + ipDe(request))).slice(0, 22)}`;
  const dejaVu = await env.LYN_LIENS.get(unique);
  if (!dejaVu) {
    await env.LYN_LIENS.put(unique, "1", { expirationTtl: 86400 });
    lien.r = (lien.r || 0) + 1;
    if (AUTO_SUSPENDRE && lien.r >= AUTO_SUSPENDRE) lien.x = 1;
    await ecrireLien(env, code, lien);
  }
  await alerter(env, code, lien, motif, lien.r, fetchFn); // à CHAQUE signalement, même répété
  return html("Merci", `<h1>Merci</h1><p>Votre signalement a été envoyé et sera lu.</p>`);
}

async function administrer(request, env, code, sig) {
  if (!env.ADMIN_SECRET || !egalConstant(sig, await signature(env, code))) return html("Introuvable", `<h1>Introuvable</h1>`, 404);
  const lien = await lireLien(env, code);
  if (!lien) return html("Lien introuvable", `<h1>Lien introuvable</h1>`, 404);
  if (request.method === "POST") {
    const f = await request.formData().catch(() => null);
    const action = f && f.get("action");
    if (action === "desactiver") lien.x = 1;
    else if (action === "reactiver") { lien.x = 0; lien.r = 0; }
    else return html("Action invalide", `<h1>Action invalide</h1>`, 400);
    await ecrireLien(env, code, lien);
  }
  const ferme = !!lien.x, chemin = `${BASE}/x/${code}/${sig}`;
  return html(
    "Administration",
    `<h1>lyn.cx/${code}</h1><div class="card"><p class="hote">${esc(new URL(lien.u).hostname)}</p><p class="url">${esc(lien.u.slice(0, 400))}</p>
<p>État : <strong class="${ferme ? "al" : ""}">${ferme ? "DÉSACTIVÉ" : "actif"}</strong> · ${lien.r || 0} signalement(s) · créé le ${esc(lien.c)}</p></div>
<form method="post" action="${chemin}"><input type="hidden" name="action" value="${ferme ? "reactiver" : "desactiver"}">
<button class="go" type="submit">${ferme ? "Réactiver ce lien" : "Désactiver ce lien"}</button></form>`,
  );
}

/* ---------- Worker ---------- */
const CORS = { "Access-Control-Allow-Origin": ORIGINE_FORMULAIRE, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400", Vary: "Origin" };
const json = (corps, status = 200) => new Response(JSON.stringify(corps), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });

async function lireCorps(request) {
  if (Number(request.headers.get("content-length")) > CORPS_MAX) return null;
  const t = await request.text();
  return t.length > CORPS_MAX ? null : t;
}

export default {
  // exposé pour test.mjs seulement (un Worker ignore les propriétés en plus)
  _t: { codeVulgaire, genererCode, validerUrl, verifierDns, verifierSafeBrowsing, ipPriveeOuReservee, ALPHABET },
  async fetch(request, env, _ctx, fetchFn = fetch) {
    const url = new URL(request.url);
    const hote = url.hostname.toLowerCase();
    // lyncx.com : on renvoie au formulaire
    if (hote === "lyncx.com" || hote === "www.lyncx.com") {
      return new Response(null, { status: 302, headers: { Location: FORMULAIRE, "Cache-Control": "public, max-age=300" } });
    }
    const chemin = url.pathname.replace(/\/+$/, "") || "/";
    const m = request.method;

    if (chemin === "/api/creer") {
      if (m === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
      if (m !== "POST") return json({ ok: false, erreur: "Utilisez POST." }, 405);
      if (request.headers.get("Origin") !== ORIGINE_FORMULAIRE) return json({ ok: false, erreur: "Origine non permise." }, 403);
      const t = await lireCorps(request);
      let e;
      try { e = JSON.parse(t); } catch { return json({ ok: false, erreur: "Requête invalide." }, 400); }
      if (!e || typeof e !== "object") return json({ ok: false, erreur: "Requête invalide." }, 400);
      const r = await creer(request, env, { url: e.url, token: e.token }, fetchFn);
      return json(r.corps, r.status);
    }
    if (chemin === "/creer") {
      if (m !== "POST") return new Response(null, { status: 302, headers: { Location: FORMULAIRE } });
      if ((await lireCorps(request)) === null) return html("Trop gros", `<h1>Requête trop grosse</h1>`, 413);
      const f = await request.formData().catch(() => null);
      if (!f) return html("Requête invalide", `<h1>Requête invalide</h1>`, 400);
      const r = await creer(request, env, { url: f.get("url"), token: f.get("cf-turnstile-response") }, fetchFn);
      if (!r.corps.ok) return html("Lien refusé", `<h1>Lien non créé</h1><p class="al">${esc(r.corps.erreur)}</p><a class="alt" href="${FORMULAIRE}">Retour au formulaire</a>`, r.status);
      return html("Lien créé", `<h1>Votre lien court</h1><div class="card"><p class="hote">${esc(r.corps.lien)}</p></div><p class="mut">Touchez longuement le lien pour le copier. Pour un code QR et le bouton de partage, utilisez le formulaire avec JavaScript.</p><a class="alt" href="${FORMULAIRE}">Créer un autre lien</a>`);
    }
    if (chemin === "/") return new Response(null, { status: 302, headers: { Location: FORMULAIRE } });
    if (chemin === "/conditions") return html("Conditions d'utilisation", CONDITIONS);
    if (chemin === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    if (m !== "GET" && m !== "HEAD" && m !== "POST") return new Response("Méthode non permise", { status: 405 });

    let r;
    if ((r = chemin.match(/^\/signaler\/([a-z0-9]{6})$/i))) return signaler(request, env, r[1].toLowerCase(), fetchFn);
    if ((r = chemin.match(/^\/x\/([a-z0-9]{6})\/([A-Za-z0-9_-]{10,64})$/i))) return administrer(request, env, r[1].toLowerCase(), r[2]);
    if (m === "POST") return new Response("Méthode non permise", { status: 405 });
    if ((r = chemin.match(/^\/([a-z0-9]{6})$/i))) {
      const code = r[1].toLowerCase();
      const lien = await lireLien(env, code);
      if (!lien) return html("Lien introuvable", `<h1>Lien introuvable</h1><p>Ce lien n'existe pas ou a été supprimé.</p>`, 404);
      if (lien.x) return html("Lien désactivé", `<h1>Lien désactivé</h1><p>Ce lien a été désactivé après un signalement ou une vérification.</p>`, 410);
      return apercu(code, lien);
    }
    return html("Introuvable", `<h1>Page introuvable</h1>`, 404);
  },
};
