/**
 * tu.pitonnes.ca — la vitrine, et son premier outil : le calculateur d'IMC.
 *
 * Tout tient dans ce fichier : le Worker répond avec du HTML statique, sans
 * rien appeler, sans journaliser, sans cookie. Le calcul se fait dans le
 * navigateur (script en ligne) ; aucune donnée saisie ne quitte l'appareil.
 * La CSP interdit d'ailleurs toute connexion sortante (connect-src 'none').
 *
 * Fichier ESM unique, sans build, pour que content_sha256 se calcule au plan
 * (même raison que lbdl et bob-chat).
 */

const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "public, max-age=300",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; " +
    "connect-src 'none'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "geolocation=(), camera=(), microphone=()",
};

const STYLE = `
:root{--bg:#fafaf7;--fg:#1d2420;--mut:#5b655f;--card:#fff;--bd:#d9ddd6;--ac:#1f6f54;--acfg:#fff}
@media(prefers-color-scheme:dark){:root{--bg:#141815;--fg:#e8ece8;--mut:#9aa59d;--card:#1c211d;--bd:#323a34;--ac:#52b58f;--acfg:#0d1a13}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:18px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:34rem;margin:0 auto;padding:1.25rem 16px 3rem}
h1{font-size:1.6rem;margin:.5rem 0}
p,li{color:var(--fg)}.mut{color:var(--mut);font-size:.9rem}
.card{background:var(--card);border:1px solid var(--bd);border-radius:12px;padding:1rem;margin:1rem 0}
label{display:block;font-weight:600;margin:.8rem 0 .25rem}
input{width:100%;font:inherit;padding:.7rem;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--fg)}
.row{display:flex;gap:.6rem}.row>div{flex:1}
.seg{display:flex;border:1px solid var(--bd);border-radius:8px;overflow:hidden}
.seg button{flex:1;font:inherit;padding:.7rem;border:0;background:var(--card);color:var(--fg);cursor:pointer}
.seg button[aria-pressed=true]{background:var(--ac);color:var(--acfg);font-weight:600}
.go{width:100%;margin-top:1.2rem;font:inherit;font-weight:700;padding:.85rem;border:0;border-radius:8px;background:var(--ac);color:var(--acfg);cursor:pointer}
.big{font-size:2.4rem;font-weight:700;margin:0}
table{width:100%;border-collapse:collapse;font-size:.95rem}
td,th{text-align:left;padding:.4rem .3rem;border-bottom:1px solid var(--bd)}
tr.on{background:color-mix(in srgb,var(--ac) 18%,transparent);font-weight:700}
a{color:var(--ac)}
:focus-visible{outline:3px solid var(--ac);outline-offset:2px}
[hidden]{display:none!important}
`;

// La liste des pages (PAGES, dans pages.js) est la source unique : routage, cartes de la
// vitrine et sitemap.xml en sortent. Ajouter une page = une entrée dans PAGES.

const IMC = `<!doctype html><html lang="fr-CA"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Calculateur d'IMC (cm/kg ou pi/po/lb) | tu.pitonnes.ca</title>
<meta name="description" content="Calculez votre indice de masse corporelle en cm/kg ou pi/po/lb. Aucune donnée n'est envoyée.">
<link rel="canonical" href="https://tu.pitonnes.ca/imc">
${FAVICON_LIENS}
<style>${STYLE}</style></head><body><main>
<p class="mut"><a href="/">tu.pitonnes.ca</a></p>
<h1>Calculateur d'IMC</h1>
<p class="mut">Avec JavaScript, le calcul se fait sur votre appareil : rien n'est envoyé, gardé ni journalisé, et il n'y a aucun traceur. Sans JavaScript, la page envoie vos valeurs à tu.pitonnes.ca, dans l'adresse, et le Worker (chez Cloudflare) fait le calcul sans rien garder.</p>
<form class="card" id="f" novalidate>
<div class="seg" role="group" aria-label="Unités">
<button type="button" id="um" aria-pressed="true">Métrique (cm, kg)</button>
<button type="button" id="ui" aria-pressed="false">Impérial (pi, po, lb)</button></div>
<div id="m">
<label for="cm">Taille (cm)</label><input id="cm" inputmode="decimal" autocomplete="off" placeholder="170">
<label for="kg">Poids (kg)</label><input id="kg" inputmode="decimal" autocomplete="off" placeholder="70"></div>
<div id="i" hidden>
<label for="ft">Taille</label><div class="row">
<div><input id="ft" inputmode="numeric" autocomplete="off" placeholder="5" aria-label="pieds"><span class="mut">pieds</span></div>
<div><input id="in" inputmode="decimal" autocomplete="off" placeholder="7" aria-label="pouces"><span class="mut">pouces</span></div></div>
<label for="lb">Poids (lb)</label><input id="lb" inputmode="decimal" autocomplete="off" placeholder="154"></div>
<button class="go" type="submit">Calculer</button>
</form>
<div class="card" id="out" aria-live="polite" hidden>
<p class="big" id="v"></p><p id="c"></p>
<table><thead><tr><th>Catégorie</th><th>IMC</th></tr></thead><tbody id="t"></tbody></table></div>
<p class="mut" id="err" role="alert"></p>
<h2>À savoir</h2>
<p>L'IMC est un indicateur limité : il ne distingue pas la masse musculaire de la masse grasse, ne tient pas compte de la répartition du gras, de l'âge, du sexe ni de l'origine ethnique, et ne s'applique pas aux enfants, aux 65 ans et plus sans nuance (l'intervalle « normal » peut y être un peu plus haut), aux femmes enceintes ni aux femmes qui allaitent. Il ne remplace pas un avis médical : parlez-en à un professionnel de la santé.</p>
<p class="mut">Catégories : classification de l'Organisation mondiale de la Santé, reprise par Santé Canada pour les adultes de 18 ans et plus
(<a href="https://www.canada.ca/fr/sante-canada/services/aliments-nutrition/saine-alimentation/poids-sante/lignes-directrices-classification-poids-chez-adultes.html" rel="noopener noreferrer">Santé Canada</a>, <a href="https://www.who.int/fr/news-room/fact-sheets/detail/obesity-and-overweight" rel="noopener noreferrer">OMS</a>).
IMC = poids (kg) ÷ taille (m) au carré.</p>
</main>
<script>
(function(){
var $=function(i){return document.getElementById(i)},imp=false;
var IMC=(${imcModule.toString()})();var CATS=IMC.CATS;
var T=$("t");CATS.forEach(function(c,k){var r=document.createElement("tr");r.id="r"+k;
 [c[1],c[2]].forEach(function(x){var d=document.createElement("td");d.textContent=x;r.appendChild(d)});T.appendChild(r)});
function mode(i){imp=i;$("m").hidden=i;$("i").hidden=!i;$("um").setAttribute("aria-pressed",!i);$("ui").setAttribute("aria-pressed",i);$("out").hidden=true;$("err").textContent=""}
$("um").onclick=function(){mode(false)};$("ui").onclick=function(){mode(true)};
if(typeof location!=="undefined"&&new URLSearchParams(location.search).get("systeme")==="imperial")mode(true);
function n(id){var s=$(id).value.trim().replace(",",".");return s===""?0:Number(s)}
$("f").onsubmit=function(e){e.preventDefault();
 var r=IMC.calculer(imp?{systeme:"imperial",pieds:n("ft"),pouces:n("in"),poids:n("lb")}:{systeme:"metrique",taille:n("cm"),poids:n("kg")});
 if(!r.ok){$("out").hidden=true;$("err").textContent=r.erreur;return}
 $("err").textContent="";
 $("v").textContent="IMC "+r.imc.toFixed(1).replace(".",",");$("c").textContent=r.categorie;
 CATS.forEach(function(_,j){$("r"+j).className=j===r.indice?"on":""});
 $("out").hidden=false;$("out").scrollIntoView({block:"nearest"})};
var srv=$("resultat-serveur");if(srv){srv.hidden=true;if($("f").onsubmit)$("f").onsubmit(new Event("submit",{cancelable:true}))}
})();
</script></body></html>`;

const TEXT = { "Cache-Control": "public, max-age=3600", "X-Content-Type-Options": "nosniff" };
const ROBOTS = "User-agent: *\nAllow: /\n\nSitemap: https://tu.pitonnes.ca/sitemap.xml\n";

// Le site vit à tu.pitonnes.ca. Les autres noms (telepitpit.com, pitonnes.ca, www.pitonnes.ca) y renvoient,
// chemin et requête gardés : 301, sauf /mcp en 308 (garde la méthode et le corps d'un POST).
const HOTE_PRINCIPAL = "tu.pitonnes.ca";

export default {
  async fetch(request, env) {
    const u = new URL(request.url);
    if (u.hostname.toLowerCase() !== HOTE_PRINCIPAL) {
      const mcp = (u.pathname.replace(/\/+$/, "") || "/") === "/mcp";
      return new Response(null, {
        status: mcp ? 308 : 301,
        headers: { Location: `https://${HOTE_PRINCIPAL}${u.pathname}${u.search}`, "Cache-Control": "public, max-age=3600" },
      });
    }
    const { pathname, search } = u;
    const path = pathname.replace(/\/+$/, "") || "/";
    // Le serveur MCP (mcp.js) : seule route qui accepte autre chose que GET et HEAD.
    if (path === "/mcp") return mcpHandle(request, env);
    // Bob et les suggestions d'outils (bob-suggestions.js) : l'autre route qui reçoit des POST.
    if (path === "/api/suggerer") return suggererHandle(request, env);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Méthode non permise", { status: 405, headers: { Allow: "GET, HEAD" } });
    }
    const extra = path === "/robots.txt" ? [ROBOTS, "text/plain"] : path === "/sitemap.xml" ? [sitemapXml(), "application/xml"] : null;
    if (extra) {
      return new Response(request.method === "HEAD" ? null : extra[0], {
        headers: { ...TEXT, "Content-Type": extra[1] + "; charset=utf-8" },
      });
    }
    // Les icônes (favicon.js) : servies par le Worker, jamais d'un autre domaine.
    const icone = iconeServie(path);
    if (icone) {
      return new Response(request.method === "HEAD" ? null : icone[0], {
        headers: { "Content-Type": icone[1], "Cache-Control": ICONES_CACHE, "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" },
      });
    }
    let body = pageHtml(path);
    if (body !== null && search.length > SRV_MAX_REQUETE) {
      return new Response("Adresse trop longue", { status: 414, headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    }
    if (body === null) {
      return new Response("Page introuvable", {
        status: 404,
        headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8" },
      });
    }
    // Résultats sans JavaScript (serveur.js) : une adresse avec paramètres n'est ni gardée en cache
    // ni indexée ; la page de base reste celle du canonical.
    const csp = pageCsp(path);
    const servi = srvServir(path, body, search);
    const base = csp ? { ...HEADERS, "Content-Security-Policy": csp } : HEADERS;
    const headers = search.length > 1 ? { ...base, "Cache-Control": "no-store", "X-Robots-Tag": "noindex, follow" } : base;
    return new Response(request.method === "HEAD" ? null : servi.html, { status: servi.status, headers });
  },
};
