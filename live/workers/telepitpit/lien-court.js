/**
 * /lien-court : le formulaire du raccourcisseur lyn.cx (le Worker `lyn`, live/workers/lyn/).
 *
 * Seul outil de tu.pitonnes.ca qui ENVOIE quelque chose : l'adresse saisie part vers lyn.cx, qui la
 * vérifie et la garde. Sa CSP (LIEN_COURT_CSP) est donc la seule qui ouvre une connexion (vers
 * lyn.cx) et qui charge un script externe (Turnstile, de Cloudflare). Les autres pages gardent
 * connect-src 'none'. Pas de serveur MCP pour cet outil : créer des liens sans Turnstile
 * contournerait la protection anti-abus.
 *
 * Sans JavaScript, le formulaire est un vrai POST vers lyn.cx/creer, mais Turnstile (le test anti-robot)
 * a besoin de JavaScript : sans lui, la création est refusée et la page le dit.
 * Concaténé APRÈS outils.js (page(), withK(), qrModule de calculs.js) : voir workers-telepitpit.tf.
 *
 * TURNSTILE_SITEKEY : clé PUBLIQUE du widget Turnstile « lien-court » (live/workers-lyn.tf). Le placeholder
 * est remplacé au déploiement par la clé du widget (workers-telepitpit.tf) ; le secret va au Worker lyn.
 */
const TURNSTILE_SITEKEY = "A_REMPLACER_PAR_LA_CLE_DU_WIDGET";
const LIEN_COURT_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline' https://challenges.cloudflare.com; " +
  "frame-src https://challenges.cloudflare.com; connect-src https://lyn.cx; form-action https://lyn.cx; " +
  "img-src 'self'; base-uri 'none'; frame-ancestors 'none'";

const LIEN_COURT = page({
  path: "/lien-court",
  title: "Raccourcir un lien (lyn.cx)",
  desc: "Créez un lien court lyn.cx pour une adresse web : vérifié contre l'adulte et les maliciels, avec aperçu de la destination, bouton copier, partage et code QR.",
  body: `<h1>Raccourcir un lien</h1>
<div class="card"><p><strong>Cet outil est différent des autres : il envoie et garde votre adresse.</strong> L'adresse part vers <strong>lyn.cx</strong>, qui la vérifie (filtre « adulte et maliciels » de Cloudflare) et la garde, avec le jour de création, tant que le lien existe, pour pouvoir rediriger. Aucun compte, aucun témoin, aucune adresse IP gardée avec le lien. Lisez les <a href="https://lyn.cx/conditions">conditions d'utilisation de lyn.cx</a> avant de continuer.</p></div>
<noscript><p class="card"><strong>JavaScript est nécessaire pour le test anti-robot.</strong> Activez-le pour créer un lien.</p></noscript>
<form class="card" id="f" method="post" action="https://lyn.cx/creer" novalidate>
<label for="u">Adresse à raccourcir</label>
<input id="u" name="url" type="text" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" autocomplete="off" maxlength="2000" placeholder="https://exemple.ca/une/longue/adresse" style="font-size:1.1rem;padding:1rem" required>
<div class="cf-turnstile" data-sitekey="${TURNSTILE_SITEKEY}" data-language="fr" style="margin-top:1rem"></div>
<button class="go" type="submit" id="go">Créer le lien court</button></form>
<p class="mut" id="err" role="alert"></p>
<div class="card" id="out" aria-live="polite" hidden>
<p class="mut">Votre lien court :</p><p class="big" id="lk" style="font-size:1.6rem;overflow-wrap:anywhere"></p>
<div class="row"><div><button class="go" type="button" id="cp" style="margin-top:.4rem">Copier</button></div><div><button class="go" type="button" id="sh" style="margin-top:.4rem" hidden>Partager</button></div></div>
<div id="qr" role="img" aria-label="Code QR du lien court" style="max-width:14rem;margin:1rem auto 0"></div>
<p class="mut" id="cmsg"></p></div>
<h2>À savoir</h2>
<p>Le lien court affiche d'abord la destination, puis laisse le visiteur continuer ou signaler le lien. Sont refusés : les adresses IP, les adresses déjà raccourcies, les sites bloqués par le filtre « adulte et maliciels » de Cloudflare (1.1.1.3) ou signalés par Google Safe Browsing, et tout ce qui n'est pas http ou https. Les codes sont choisis au hasard : on ne peut pas les personnaliser. Nombre de liens limité par jour.</p>`,
  script: withK(
    qrModule,
    `var API="https://lyn.cx/api/creer",busy=false,last="";
function msg(t){$("err").textContent=t||""}
function qr(txt){var r=K.qr(txt,"M");if(!r)return;var ns="http://www.w3.org/2000/svg",q=4,s=r.size+q*2,svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 "+s+" "+s);svg.setAttribute("width","100%");svg.setAttribute("shape-rendering","crispEdges");
 var bg=document.createElementNS(ns,"rect");bg.setAttribute("width",s);bg.setAttribute("height",s);bg.setAttribute("fill","#fff");svg.appendChild(bg);
 var d="";for(var y=0;y<r.size;y++)for(var x=0;x<r.size;x++)if(r.modules[y][x])d+="M"+(x+q)+","+(y+q)+"h1v1h-1z";
 var p=document.createElementNS(ns,"path");p.setAttribute("d",d);p.setAttribute("fill","#000");svg.appendChild(p);$("qr").textContent="";$("qr").appendChild(svg)}
if(navigator.share)$("sh").hidden=false;
$("f").onsubmit=function(e){e.preventDefault();if(busy)return;var v=$("u").value.trim();if(!v){msg("Entrez une adresse.");return}
 var tk=(document.querySelector("[name=cf-turnstile-response]")||{}).value;if(!tk){msg("Attendez la fin du test anti-robot, puis réessayez.");return}
 busy=true;$("go").disabled=true;msg("");$("out").hidden=true;
 fetch(API,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url:v,token:tk})})
 .then(function(r){return r.json().catch(function(){return {ok:false,erreur:"Réponse inattendue."}})})
 .then(function(j){if(!j.ok){msg(j.erreur||"Erreur.");return}last=j.lien;$("lk").textContent=j.lien.replace("https://","");$("cmsg").textContent="";qr(j.lien);$("out").hidden=false;$("out").scrollIntoView({block:"nearest"})})
 .catch(function(){msg("Impossible de joindre lyn.cx. Réessayez.")})
 .then(function(){busy=false;$("go").disabled=false;if(window.turnstile)try{window.turnstile.reset()}catch(x){}})};
$("cp").onclick=function(){var done=function(){$("cmsg").textContent="Lien copié."};
 if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(last).then(done,function(){$("cmsg").textContent="Copie impossible : touchez longuement le lien."});
 else{var r=document.createRange();r.selectNodeContents($("lk"));var s=getSelection();s.removeAllRanges();s.addRange(r);try{document.execCommand("copy");done()}catch(x){$("cmsg").textContent="Touchez longuement le lien pour le copier."}}};
$("sh").onclick=function(){navigator.share({title:"Lien court",url:last}).catch(function(){})};`
  ),
}).replace("</main>", `</main>\n<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>`);
