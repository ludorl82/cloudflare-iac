/**
 * Les autres outils de tu.pitonnes.ca : /taxes, /pourboire, /jours-ouvrables,
 * /cuisine, /hypotheque, /impots. Même règles que /imc : tout le calcul se fait
 * dans le navigateur, aucun appel réseau (CSP connect-src 'none'), aucun traceur.
 *
 * Ce fichier est concaténé APRÈS index.js (STYLE y est défini) et après
 * impots-tables.js (IMPOTS) au déploiement. Chaque page garde ses fonctions de
 * calcul dans un objet K, que test.mjs exerce sous Node sans DOM.
 */

function page({ path, title, desc, body, script }) {
  return `<!doctype html><html lang="fr-CA"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | tu.pitonnes.ca</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="https://tu.pitonnes.ca${path}">
${FAVICON_LIENS}
<style>${STYLE}</style></head><body><main>
<p class="mut"><a href="/">tu.pitonnes.ca</a></p>
${body}
</main>
<script>
(function(){
var $=function(i){return document.getElementById(i)};
var money=function(c){return (c/100).toLocaleString("fr-CA",{style:"currency",currency:"CAD"})};
var num=function(id){var s=$(id).value.trim().replace(/[\\s\\u00a0$]/g,"").replace(",",".");return s===""?NaN:Number(s)};
var jour=function(s){return new Date(s+"T00:00:00Z").toLocaleDateString("fr-CA",{timeZone:"UTC",day:"numeric",month:"long",year:"numeric"})};
var pct=function(x,d){return (x*100).toFixed(d===undefined?2:d).replace(".",",")+" %"};
${script}
var srv=$("resultat-serveur");if(srv)srv.hidden=true;
[].forEach.call(document.querySelectorAll("form[data-live]"),function(f){f.addEventListener("submit",function(e){e.preventDefault()})});
var F=$("f");if(srv&&F&&F.onsubmit)F.onsubmit(new Event("submit",{cancelable:true}));
})();
</script></body></html>`;
}
// Le <script> d'une page : le module de calcul PUR (calculs.js), inséré en texte, puis le câblage du
// DOM. `args` = données passées au module (JSON), `alias` = variables que le câblage lit sur K.
// En Node (sans document), on exporte K et on s'arrête là : c'est ce que test.mjs exerce.
const withK = (mod, dom, o = {}) =>
  `${o.pre || ""}var K=(${mod})(${o.args || ""});\n${o.alias || ""}\nif(typeof document==="undefined"||!document.getElementById){globalThis.K=K;return}\n${dom}`;

// Listes déroulantes écrites dans le HTML (le formulaire doit marcher sans JavaScript).
const optionsHtml = (paires, courant) => paires.map(([v, t]) => `<option value="${v}"${v === courant ? " selected" : ""}>${t}</option>`).join("");
const PROV_OPTIONS = optionsHtml(
  Object.keys(IMPOTS.provinces)
    .sort((a, b) => (a === "QC" ? -1 : b === "QC" ? 1 : IMPOTS.provinces[a].nom.localeCompare(IMPOTS.provinces[b].nom, "fr")))
    .map((k) => [k, IMPOTS.provinces[k].nom]),
);
const JOURS_FEUILLE = [["lun", "Lundi"], ["mar", "Mardi"], ["mer", "Mercredi"], ["jeu", "Jeudi"], ["ven", "Vendredi"], ["sam", "Samedi"], ["dim", "Dimanche"]];

const NOTE_LOCAL = `<p class="mut">Avec JavaScript, le calcul se fait sur votre appareil : rien n'est envoyé, gardé ni journalisé, et il n'y a aucun traceur. Sans JavaScript, la page envoie vos valeurs à tu.pitonnes.ca, dans l'adresse, et le Worker (chez Cloudflare) fait le calcul sans rien garder.</p>`;
const OK_RE = `<p class="mut" id="err" role="alert"></p>`;

/* ---------- /taxes ---------- */
const TAXES = page({
  path: "/taxes",
  title: "Calculateur de TPS et de TVQ",
  desc: "Ajoutez ou enlevez la TPS (5 %) et la TVQ (9,975 %) d'un montant. Aucune donnée n'est envoyée.",
  body: `<h1>Calculateur de TPS et de TVQ</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<div class="seg" role="group" aria-label="Opération">
<button type="button" id="ma" aria-pressed="true">Ajouter les taxes</button>
<button type="button" id="mr" aria-pressed="false">Enlever les taxes</button></div>
<label for="amt" id="lab">Prix avant taxes ($)</label><input id="amt" inputmode="decimal" autocomplete="off" placeholder="100,00">
<label><input type="checkbox" id="tps" checked style="width:auto"> TPS (5 %)</label>
<label><input type="checkbox" id="tvq" checked style="width:auto"> TVQ (9,975 %)</label>
<button class="go" type="submit">Calculer</button></form>
<div class="card" id="out" aria-live="polite" hidden><table><tbody id="t"></tbody></table></div>
${OK_RE}
<h2>À savoir</h2>
<p>La TVQ se calcule sur le prix <em>sans</em> la TPS (pas de taxe sur la taxe), chaque taxe est arrondie au sou. Les taux combinés sont de 14,975 %. Certains produits sont détaxés ou exonérés (épicerie de base, médicaments sur ordonnance, etc.) : décochez alors la taxe concernée.</p>
<p class="mut">Taux vérifiés le 12 novembre 2026 : TPS 5 % et TVQ 9,975 %
(<a href="https://www.revenuquebec.ca/fr/entreprises/taxes/tpstvh-et-tvq/perception-de-la-tps-et-de-la-tvq/calcul-des-taxes/" rel="noopener noreferrer">Revenu Québec, calcul des taxes</a>,
<a href="https://www.canada.ca/fr/agence-revenu/services/impot/entreprises/sujets/tps-tvh-entreprises/facturer-percevoir-quel-taux/calculatrice.html" rel="noopener noreferrer">ARC, tableau des taux</a>).
Ces taux peuvent changer : vérifiez-les avant un usage comptable.</p>`,
  script: withK(
    taxesModule,
    `var mode="add";
function set(m){mode=m;$("ma").setAttribute("aria-pressed",m==="add");$("mr").setAttribute("aria-pressed",m!=="add");
 $("lab").textContent=m==="add"?"Prix avant taxes ($)":"Prix taxes comprises ($)";$("out").hidden=true}
$("ma").onclick=function(){set("add")};$("mr").onclick=function(){set("rem")};
if(new URLSearchParams(location.search).get("sens")==="enlever")set("rem");
$("f").onsubmit=function(e){e.preventDefault();var v=num("amt");
 if(!(v>=0&&v<=1e10)){$("out").hidden=true;$("err").textContent="Entrez un montant valide.";return}
 $("err").textContent="";var r=K.taxes(Math.round(v*100),mode,$("tps").checked,$("tvq").checked);
 var T=$("t");T.textContent="";
 [["Prix avant taxes",r.prix],["TPS (5 %)",r.tps],["TVQ (9,975 %)",r.tvq],["Total",r.total]].forEach(function(x,i){
  var tr=document.createElement("tr");if(i===3)tr.className="on";var a=document.createElement("td"),b=document.createElement("td");
  a.textContent=x[0];b.textContent=money(x[1]);tr.appendChild(a);tr.appendChild(b);T.appendChild(tr)});
 $("out").hidden=false}`
  ),
});

/* ---------- /pourboire ---------- */
const POURBOIRE = page({
  path: "/pourboire",
  title: "Calculateur de pourboire",
  desc: "Pourboire avant ou après les taxes, pourcentage au choix, partage de l'addition entre plusieurs personnes. Aucune donnée n'est envoyée.",
  body: `<h1>Calculateur de pourboire</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="amt">Montant de l'addition ($)</label><input id="amt" inputmode="decimal" autocomplete="off" placeholder="80,00">
<label for="ent">Ce montant est</label><select id="ent"><option value="avant">avant les taxes</option><option value="total">taxes comprises</option></select>
<label for="bas">Calculer le pourboire sur</label><select id="bas"><option value="avant">le montant avant taxes</option><option value="apres">le montant après taxes</option></select>
<label for="pc">Pourboire (%)</label>
<div class="seg" role="group" aria-label="Pourcentages courants" id="pr"></div>
<input id="pc" inputmode="decimal" autocomplete="off" value="15" aria-label="Pourcentage du pourboire">
<label for="n">Nombre de personnes</label><input id="n" inputmode="numeric" autocomplete="off" value="1">
<button class="go" type="submit">Calculer</button></form>
<div class="card" id="out" aria-live="polite" hidden><table><tbody id="t"></tbody></table></div>
${OK_RE}
<p class="mut">Taxes : TPS 5 % et TVQ 9,975 %, taux vérifiés le 12 novembre 2026 (voir <a href="/taxes">le calculateur de taxes</a>). Les parts sont arrondies au sou supérieur : la somme des parts peut dépasser l'addition de quelques sous.</p>`,
  script: withK(
    pourboireModule,
    `[10,15,18,20].forEach(function(p){var b=document.createElement("button");b.type="button";b.textContent=p+" %";
 b.onclick=function(){$("pc").value=p};$("pr").appendChild(b)});
$("f").onsubmit=function(e){e.preventDefault();var v=num("amt"),p=num("pc"),n=num("n");
 if(!(v>=0&&v<=1e8)||!(p>=0&&p<=100)||!(n>=1&&n<=1000&&Math.floor(n)===n)){$("out").hidden=true;
  $("err").textContent="Vérifiez le montant, le pourcentage (0 à 100) et le nombre de personnes (entier, 1 ou plus).";return}
 $("err").textContent="";var r=K.tip(Math.round(v*100),$("ent").value,$("bas").value,p,n);
 var rows=[["Montant avant taxes",r.avant],["TPS",r.tps],["TVQ",r.tvq],["Total avec taxes",r.total],["Pourboire ("+String(p).replace(".",",")+" %)",r.pourboire],["Total avec pourboire",r.grand]];
 if(n>1)rows.push(["Part de chacun ("+n+" personnes)",r.part],["dont pourboire",r.partPourboire]);
 var T=$("t");T.textContent="";rows.forEach(function(x,i){var tr=document.createElement("tr");if(i===5||i===6)tr.className="on";
  var a=document.createElement("td"),b=document.createElement("td");a.textContent=x[0];b.textContent=money(x[1]);tr.appendChild(a);tr.appendChild(b);T.appendChild(tr)});
 $("out").hidden=false}`
  ),
});

/* ---------- /jours-ouvrables ---------- */
const JOURS = page({
  path: "/jours-ouvrables",
  title: "Jours ouvrables entre deux dates (Québec)",
  desc: "Nombre de jours ouvrables entre deux dates, sans les fins de semaine ni les jours fériés du Québec, avec la liste des fériés comptés. Aucune donnée n'est envoyée.",
  body: `<h1>Jours ouvrables entre deux dates</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="d1">Date de début</label><input id="d1" type="date">
<label for="d2">Date de fin</label><input id="d2" type="date">
<label><input type="checkbox" id="i1" checked style="width:auto"> Compter la date de début</label>
<label><input type="checkbox" id="i2" checked style="width:auto"> Compter la date de fin</label>
<label for="pq">Congé de Pâques</label><select id="pq"><option value="vendredi">Vendredi saint</option><option value="lundi">Lundi de Pâques</option></select>
<button class="go" type="submit">Calculer</button></form>
<div class="card" id="out" aria-live="polite" hidden><p class="big" id="v"></p><p id="c"></p><ul id="l"></ul></div>
${OK_RE}
<h2>À savoir</h2>
<p>Les jours ouvrables comptés ici sont du lundi au vendredi, sauf les jours fériés, chômés et payés de la Loi sur les normes du travail du Québec : Jour de l'An, Vendredi saint <em>ou</em> lundi de Pâques (au choix de l'employeur : choisissez celui de votre milieu), Journée nationale des patriotes (lundi précédant le 25 mai), Fête nationale (24 juin, reportée au 25 juin si c'est un dimanche), Fête du Canada (1<sup>er</sup> juillet, reportée au 2 juillet si c'est un dimanche), Fête du Travail, Action de grâce et Noël. Les fériés qui tombent une fin de semaine sont indiqués mais n'enlèvent rien. Les jours fériés propres à un employeur, à un secteur ou à une convention collective ne sont pas inclus (ni le Jour de l'An du 2 janvier, ni le lendemain de Noël).</p>
<p class="mut">Source : <a href="https://www.cnesst.gouv.qc.ca/fr/conditions-travail/conges/jours-feries/liste-jours-feries" rel="noopener noreferrer">CNESST, jours fériés</a> (liste vérifiée le 12 novembre 2026 ; page officielle consultable pour les cas particuliers). La date de Pâques est calculée (calendrier grégorien).</p>`,
  script: withK(
    joursModule,
    `var fmtd=function(s){var d=new Date(s+"T00:00:00Z");return d.toLocaleDateString("fr-CA",{timeZone:"UTC",weekday:"long",day:"numeric",month:"long",year:"numeric"})};
var d1=new Date();var t0=d1.getFullYear()+"-"+String(d1.getMonth()+1).padStart(2,"0")+"-"+String(d1.getDate()).padStart(2,"0");if(!$("d1").value)$("d1").value=t0;
$("f").onsubmit=function(e){e.preventDefault();var s=$("d1").value,t=$("d2").value;
 if(!s||!t||Date.parse(t)<Date.parse(s)||Date.parse(t)-Date.parse(s)>36525*86400000){$("out").hidden=true;
  $("err").textContent="Choisissez deux dates valides, la fin après le début (100 ans au plus).";return}
 $("err").textContent="";var r=K.count(s,t,$("i1").checked,$("i2").checked,$("pq").value);
 $("v").textContent=r.jours+(r.jours>1?" jours ouvrables":" jour ouvrable");
 $("c").textContent=r.feries.length?"Jours fériés enlevés ("+r.feries.length+") :":"Aucun jour férié en semaine dans cette période.";
 var L=$("l");L.textContent="";r.feries.concat(r.finDeSemaine.map(function(x){return [x[0],x[1]+" (fin de semaine, sans effet)"]})).sort().forEach(function(x){
  var li=document.createElement("li");li.textContent=fmtd(x[0])+" : "+x[1];L.appendChild(li)});$("out").hidden=false}`
  ),
});

/* ---------- /cuisine ---------- */
const CUISINE = page({
  path: "/cuisine",
  title: "Conversions de cuisine : tasses, grammes, °C",
  desc: "Tasses, cuillères, ml, g, oz, °C et °F, et tasses en grammes selon l'ingrédient (farine, sucre, beurre...). Aucune donnée n'est envoyée.",
  body: `<h1>Conversions de cuisine</h1>${NOTE_LOCAL}
<form class="card" id="f-volume" data-live novalidate><h2>Volumes</h2>
<label for="vq">Quantité</label><div class="row"><div><input id="vq" inputmode="decimal" autocomplete="off" value="1"></div>
<div><select id="vu" aria-label="Unité">${optionsHtml(["tasse","c. à soupe","c. à thé","ml","l","once liquide"].map((u) => [u, u]))}</select></div></div>
<label for="sys">Tasse et cuillères</label><select id="sys"><option value="ca">canadiennes (tasse 250 ml)</option><option value="us">américaines (tasse 236,6 ml)</option></select>
<table><tbody id="vt"></tbody></table></form>
<form class="card" id="f-poids" data-live novalidate><h2>Poids</h2>
<label for="wq">Quantité</label><div class="row"><div><input id="wq" inputmode="decimal" autocomplete="off" value="100"></div>
<div><select id="wu" aria-label="Unité">${optionsHtml(["g","kg","oz","lb"].map((u) => [u, u]))}</select></div></div><table><tbody id="wt"></tbody></table></form>
<form class="card" id="f-temp" data-live novalidate><h2>Température</h2>
<div class="row"><div><label for="tc">°C</label><input id="tc" inputmode="decimal" autocomplete="off" value="180"></div>
<div><label for="tf">°F</label><input id="tf" inputmode="decimal" autocomplete="off" value="356"></div></div>
<p class="mut" id="to"></p></form>
<form class="card" id="f-ing" data-live novalidate><h2>Tasses en grammes, selon l'ingrédient</h2>
<label for="ing">Ingrédient</label><select id="ing">${optionsHtml(cuisineModule().ING.map((x, i) => [String(i), x[0]]))}</select>
<div class="row"><div><label for="iq">Quantité</label><input id="iq" inputmode="decimal" autocomplete="off" value="1"></div>
<div><label for="iu">Unité</label><select id="iu">${optionsHtml(["tasse","c. à soupe","c. à thé","ml"].map((u) => [u, u]))}</select></div></div>
<p id="io" aria-live="polite"></p>
<div class="row"><div><label for="ig">… ou des grammes</label><input id="ig" inputmode="decimal" autocomplete="off" placeholder="250"></div></div>
<p id="ir" aria-live="polite"></p></form>
${OK_RE}
<h2>À savoir</h2>
<p>Une tasse de farine peut peser 10 % de plus ou de moins selon qu'on la tasse, la tamise ou la verse : pour les pâtisseries, la balance reste plus fiable que la tasse. Les poids ci-dessus sont des repères.</p>
<p class="mut">Équivalences : tasse canadienne 250 ml, cuillère à soupe 15 ml, à thé 5 ml ; tasse américaine 236,588 ml, cuillère à soupe 14,787 ml, à thé 4,929 ml ; once liquide américaine 29,574 ml ; once 28,35 g, livre 453,59 g ;
°F = °C × 9/5 + 32. Densités : poids par tasse américaine (236,588 ml) du tableau
<a href="https://www.kingarthurbaking.com/learn/ingredient-weight-chart" rel="noopener noreferrer">Ingredient Weight Chart de King Arthur Baking</a> (consulté le 12 novembre 2026) ; les ingrédients dont ce tableau ne donne pas de valeur claire (flocons d'avoine, farine de blé entier, etc.) sont volontairement absents, de même que le lait et l'huile (le tableau les arrondit à 227 g la tasse, soit 8 onces). Valeurs arrondies, à ± 5 à 10 % selon le produit.</p>`,
  script: withK(
    cuisineModule,
    `var fx=function(x,d){var a=Math.abs(x),p=a>=100?0:a>=10?1:a>=1?2:3;return x.toLocaleString("fr-CA",{maximumFractionDigits:d===undefined?p:d})};
function opts(sel,arr){arr.forEach(function(x,i){var o=document.createElement("option");o.value=Array.isArray(x)?i:x;o.textContent=Array.isArray(x)?x[0]:x;sel.appendChild(o)})}
var VU=["tasse","c. à soupe","c. à thé","ml","l","once liquide"];
function row(T,a,b){var tr=document.createElement("tr"),x=document.createElement("td"),y=document.createElement("td");x.textContent=a;y.textContent=b;tr.appendChild(x);tr.appendChild(y);T.appendChild(tr)}
function vol(){var q=num("vq"),T=$("vt");T.textContent="";if(!(q>=0))return;var sys=$("sys").value,ml=K.vol(q,$("vu").value,sys);
 VU.forEach(function(u){row(T,u==="l"?"litres":u,fx(K.tovol(ml,u,sys)))})}
function poi(){var q=num("wq"),T=$("wt");T.textContent="";if(!(q>=0))return;var g=K.poids(q,$("wu").value);
 [["g",1],["kg",1000],["oz",W.oz],["lb",W.lb]].forEach(function(u){row(T,u[0],fx(g/u[1]))})}
function ing(){var i=+$("ing").value,sys=$("sys").value,q=num("iq"),u=$("iu").value,g=num("ig");
 $("io").textContent=q>=0?fx(q)+" "+u+" de "+ING[i][0].toLowerCase()+" ≈ "+fx(K.cupToG(i,q,u,sys))+" g":"";
 $("ir").textContent=g>=0?fx(g)+" g de "+ING[i][0].toLowerCase()+" ≈ "+fx(K.gToCup(i,g,sys))+" tasse"+(K.gToCup(i,g,sys)>=2?"s":"")+" ("+(sys==="ca"?"250 ml":"236,6 ml")+")":""}
var OVEN=[[120,"très doux"],[150,"doux"],[180,"modéré"],[200,"assez chaud"],[220,"chaud"],[245,"très chaud"]];
function tmp(src){if(src==="c"){var c=num("tc");if(isFinite(c))$("tf").value=fx(K.c2f(c),1).replace(/\\s/g,"")}else{var f=num("tf");if(isFinite(f))$("tc").value=fx(K.f2c(f),1).replace(/\\s/g,"")}
 var c2=num("tc"),n="";OVEN.forEach(function(o){if(isFinite(c2)&&c2>=o[0]-15)n="Four "+o[1]+" (repère)"});$("to").textContent=n}
["vq","vu","sys"].forEach(function(k){$(k).oninput=function(){vol();ing()};$(k).onchange=$(k).oninput});
["wq","wu"].forEach(function(k){$(k).oninput=poi;$(k).onchange=poi});
["ing","iq","iu","ig"].forEach(function(k){$(k).oninput=ing;$(k).onchange=ing});
$("tc").oninput=function(){tmp("c")};$("tf").oninput=function(){tmp("f")};
vol();poi();ing();tmp("c")`, { alias: `var UNITS=K.UNITS,W=K.W,ING=K.ING,COMMON=K.COMMON;` }
  ),
});

/* ---------- /hypotheque ---------- */
const HYPO = page({
  path: "/hypotheque",
  title: "Calculateur de paiement hypothécaire (Canada)",
  desc: "Paiement hypothécaire selon le montant, le taux, l'amortissement et la fréquence, avec la composition semestrielle des taux fixes canadiens. Estimation seulement.",
  body: `<h1>Calculateur de paiement hypothécaire</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="p">Montant du prêt hypothécaire ($)</label><input id="p" inputmode="decimal" autocomplete="off" placeholder="300 000">
<label for="r">Taux d'intérêt annuel (%)</label><input id="r" inputmode="decimal" autocomplete="off" placeholder="5,00">
<label for="ty">Type de taux</label><select id="ty"><option value="fixe">Fixe (composé semestriellement)</option><option value="var">Variable (composé mensuellement)</option></select>
<label for="a">Amortissement (années)</label><input id="a" inputmode="numeric" autocomplete="off" value="25">
<label for="fr">Fréquence des paiements</label><select id="fr">
<option value="12">Mensuelle</option><option value="24">Deux fois par mois</option><option value="26">Aux deux semaines</option>
<option value="26a">Aux deux semaines accélérée</option><option value="52">Hebdomadaire</option><option value="52a">Hebdomadaire accélérée</option></select>
<button class="go" type="submit">Calculer</button></form>
<div class="card" id="out" aria-live="polite" hidden><p class="big" id="v"></p><p id="c"></p><table><tbody id="t"></tbody></table></div>
${OK_RE}
<h2>À savoir</h2>
<p><strong>Ceci est une estimation, pas un conseil financier.</strong> Le paiement réel dépend de votre prêteur, de la durée du terme, de l'arrondi, de l'assurance prêt hypothécaire (SCHL, Sagen, Canada Guaranty) et des taxes ou frais éventuels, qui ne sont pas inclus. Pour une décision, demandez une offre écrite à un prêteur ou consultez un courtier ou un conseiller.</p>
<p class="mut">Au Canada, la <em>Loi sur les intérêts</em> (art. 6) oblige à indiquer le taux d'un prêt hypothécaire à taux fixe sur une base composée semestriellement, d'où le taux périodique (1 + taux ÷ 2)<sup>2 ÷ n</sup> − 1 ; pour un taux variable, la composition mensuelle est la pratique courante. Les fréquences « accélérées » paient la moitié (aux deux semaines) ou le quart (hebdomadaire) du paiement mensuel, ce qui raccourcit l'amortissement réel.</p>`,
  script: withK(
    hypothequeModule,
    `$("f").onsubmit=function(e){e.preventDefault();var P=num("p"),r=num("r"),a=num("a");
 if(!(P>0&&P<=1e9)||!(r>=0&&r<=30)||!(a>=1&&a<=40)){$("out").hidden=true;$("err").textContent="Vérifiez le montant, le taux (0 à 30 %) et l'amortissement (1 à 40 ans).";return}
 $("err").textContent="";var fq=$("fr").value,x=K.pay(P,r,a,fq,$("ty").value),lab=$("fr").options[$("fr").selectedIndex].text.toLowerCase();
 $("v").textContent=money(Math.round(x.paiement*100));$("c").textContent="Paiement "+lab+" (estimation).";
 var T=$("t");T.textContent="";var an=x.annees;
 [["Nombre de paiements",String(Math.ceil(x.periodes-1e-9))],["Amortissement réel",an.toLocaleString("fr-CA",{maximumFractionDigits:1})+" ans"],
  ["Intérêts totaux (sur l'amortissement)",money(Math.round(x.interets*100))],["Total remboursé",money(Math.round(x.total*100))]].forEach(function(z){
  var tr=document.createElement("tr"),p=document.createElement("td"),q=document.createElement("td");p.textContent=z[0];q.textContent=z[1];tr.appendChild(p);tr.appendChild(q);T.appendChild(tr)});
 $("out").hidden=false}`
  ),
});


/* ---------- /impots ---------- */
const IMPOTS_PAGE = page({
  path: "/impots",
  title: `Impôt sur le revenu ${IMPOTS.annee} : estimation par province`,
  desc: `Estimation de l'impôt sur le revenu ${IMPOTS.annee} (fédéral et provincial) selon la province ou le territoire, avec taux moyen et marginal. Estimation simplifiée, aucune donnée envoyée.`,
  body: `<h1>Impôt sur le revenu ${IMPOTS.annee}</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="pv">Province ou territoire de résidence au 31 décembre ${IMPOTS.annee}</label><select id="pv">${PROV_OPTIONS}</select>
<label for="inc">Revenu imposable annuel ($)</label><input id="inc" inputmode="decimal" autocomplete="off" placeholder="75 000">
<fieldset style="border:0;padding:0;margin:.8rem 0 0"><legend style="font-weight:600">Cotisations de l'employé (facultatif)</legend>
<label><input type="checkbox" id="c1" style="width:auto"> <span id="c1l">RPC</span></label>
<label><input type="checkbox" id="c2" style="width:auto"> Assurance-emploi (AE)</label>
<label id="c3w" hidden><input type="checkbox" id="c3" style="width:auto"> RQAP</label></fieldset>
<button class="go" type="submit">Estimer</button></form>
<div class="card" id="out" aria-live="polite" hidden><p class="big" id="v"></p><p id="c"></p><table><tbody id="t"></tbody></table><p class="mut" id="w"></p></div>
${OK_RE}
<h2>À savoir</h2>
<p><strong>Estimation simplifiée, pas un conseil fiscal.</strong> Elle applique les paliers fédéraux et provinciaux ${IMPOTS.annee} au revenu imposable saisi, le montant personnel de base (crédit au taux du premier palier) et, pour le Québec, l'abattement de 16,5 % sur l'impôt fédéral, la surtaxe de l'Ontario. Elle <em>ne tient pas compte</em> des autres crédits ni des déductions (REER, frais de garde, crédit pour cotisations RPC/RRQ et AE, crédit en raison de l'âge, prime-santé de l'Ontario, impôt minimum, etc.), des revenus de dividendes ou de gains en capital, ni des régimes provinciaux de soutien. Les cotisations cochées sont calculées sur le même montant, comme pour un revenu d'emploi, et ne sont pas incluses dans l'impôt. Pour votre déclaration, utilisez un logiciel d'impôt ou consultez un comptable.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    taxlibModule,
    `var D=T;
function sync(){var qc=$("pv").value==="QC";$("c1l").textContent=qc?"Régime de rentes du Québec (RRQ)":"Régime de pensions du Canada (RPC)";$("c3w").hidden=!qc;if(!qc)$("c3").checked=false;$("out").hidden=true}
$("pv").onchange=sync;sync();
var S=$("src");S.appendChild(document.createTextNode("Année d'imposition "+D.annee+"; chiffres vérifiés le "+jour(T.verifie)+". Sources : "));
D.sources.forEach(function(s,i){var a=document.createElement("a");a.href=s[1];a.rel="noopener noreferrer";a.textContent=s[0];S.appendChild(a);S.appendChild(document.createTextNode(i<D.sources.length-1?" ; ":"."))});
$("f").onsubmit=function(e){e.preventDefault();var p=$("pv").value,x=num("inc");
 if(!(x>=0&&x<=1e9)){$("out").hidden=true;$("err").textContent="Entrez un revenu imposable valide.";return}
 $("err").textContent="";var r=K.calc(p,x),co=K.cotis(p,x,{regime:$("c1").checked,ae:$("c2").checked,rqap:$("c3").checked}),M=function(v){return money(Math.round(v*100))};
 $("v").textContent=M(r.total);$("c").textContent="Impôt total estimé sur "+M(x)+" · taux moyen "+pct(r.moyen)+" · taux marginal "+pct(r.marginal);
 var rows=[["Impôt fédéral"+(p==="QC"?" (après abattement de 16,5 %)":""),M(r.federal)],["Impôt provincial ("+D.provinces[p].nom+")",M(r.provincial)],["Impôt total",M(r.total)]];
 if($("c1").checked)rows.push([p==="QC"?"RRQ":"RPC",M(co.regime)]);if($("c2").checked)rows.push(["Assurance-emploi",M(co.ae)]);if($("c3").checked)rows.push(["RQAP",M(co.rqap)]);
 if(co.somme>0)rows.push(["Cotisations (total)",M(co.somme)]);
 rows.push(["Revenu après impôt"+(co.somme>0?" et cotisations":""),M(x-r.total-co.somme)]);
 var T2=$("t");T2.textContent="";rows.forEach(function(z,i){var tr=document.createElement("tr"),a=document.createElement("td"),b=document.createElement("td");a.textContent=z[0];b.textContent=z[1];if(z[0]==="Impôt total")tr.className="on";tr.appendChild(a);tr.appendChild(b);T2.appendChild(tr)});
 $("w").textContent=D.provinces[p].avertissement||"";$("out").hidden=false}`, { args: `${JSON.stringify(IMPOTS)}`, alias: `var T=K.T;` }
  ),
});

/* ---------- /salaire-net ---------- */
const SALAIRE = page({
  path: "/salaire-net",
  title: "Salaire net : du brut au net par paie",
  desc: `Du salaire brut au salaire net par paie : impôt fédéral et provincial ${IMPOTS.annee}, RRQ ou RPC, assurance-emploi, RQAP. Estimation simplifiée, aucune donnée envoyée.`,
  body: `<h1>Salaire net : du brut au net</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="pv">Province ou territoire de résidence</label><select id="pv">${PROV_OPTIONS}</select>
<label for="sal">Salaire brut ($)</label>
<div class="row"><div><input id="sal" inputmode="decimal" autocomplete="off" placeholder="60 000"></div>
<div><select id="per" aria-label="Période du salaire brut"><option value="1">par année</option><option value="12">par mois</option><option value="26">par paie (aux deux semaines)</option><option value="52">par semaine</option></select></div></div>
<label for="fq">Fréquence de paie</label><select id="fq"><option value="52">Hebdomadaire (52)</option><option value="26" selected>Aux deux semaines (26)</option><option value="24">Deux fois par mois (24)</option><option value="12">Mensuelle (12)</option></select>
<fieldset style="border:0;padding:0;margin:.8rem 0 0"><legend style="font-weight:600">Retenues à inclure</legend>
<label><input type="checkbox" id="c1" checked style="width:auto"> <span id="c1l">RPC</span></label>
<label><input type="checkbox" id="c2" checked style="width:auto"> Assurance-emploi (AE)</label>
<label id="c3w" hidden><input type="checkbox" id="c3" checked style="width:auto"> RQAP</label></fieldset>
<button class="go" type="submit">Calculer</button></form>
<div class="card" id="out" aria-live="polite" hidden><p class="big" id="v"></p><p id="c"></p>
<table><thead><tr><th></th><th>Par paie</th><th>Par année</th></tr></thead><tbody id="t"></tbody></table><p class="mut" id="w"></p></div>
${OK_RE}
<h2>À savoir</h2>
<p><strong>Estimation simplifiée, pas un conseil fiscal ni de paie.</strong> L'impôt est calculé sur le salaire brut annuel avec les paliers ${IMPOTS.annee} du fédéral et de la province (mêmes tables que <a href="/impots">l'estimateur d'impôt</a>), le montant personnel de base et l'abattement du Québec. Les cotisations ne réduisent pas l'impôt ici, et ni les déductions (REER, régime d'assurance collective, etc.) ni les autres crédits n'y sont. Les retenues réelles de votre employeur (code TD1, avantages imposables, régime de retraite) peuvent différer.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    taxlibModule,
    `function sync(){var qc=$("pv").value==="QC";$("c1l").textContent=qc?"Régime de rentes du Québec (RRQ)":"Régime de pensions du Canada (RPC)";$("c3w").hidden=!qc;$("out").hidden=true}
$("pv").onchange=sync;sync();
var S=$("src");S.appendChild(document.createTextNode("Année d'imposition "+T.annee+"; chiffres vérifiés le "+jour(T.verifie)+". Sources : "));
T.sources.forEach(function(s,i){var a=document.createElement("a");a.href=s[1];a.rel="noopener noreferrer";a.textContent=s[0];S.appendChild(a);S.appendChild(document.createTextNode(i<T.sources.length-1?" ; ":"."))});
$("f").onsubmit=function(e){e.preventDefault();var p=$("pv").value,s=num("sal"),per=+$("per").value,n=+$("fq").value;
 var x=s*per;if(!(s>=0&&x<=1e9)){$("out").hidden=true;$("err").textContent="Entrez un salaire brut valide.";return}
 $("err").textContent="";var r=K.calc(p,x),co=K.cotis(p,x,{regime:$("c1").checked,ae:$("c2").checked,rqap:$("c3").checked}),M=function(v){return money(Math.round(v*100))};
 var net=x-r.total-co.somme;$("v").textContent=M(net/n)+" net par paie";
 $("c").textContent="Sur "+M(x)+" brut par année : "+M(net)+" net ("+pct(net/(x||1),1)+"). Taux moyen d'impôt "+pct(r.moyen)+", marginal "+pct(r.marginal)+".";
 var rows=[["Salaire brut",x],["Impôt fédéral"+(p==="QC"?" (après abattement)":""),-r.federal],["Impôt provincial",-r.provincial]];
 if($("c1").checked)rows.push([p==="QC"?"RRQ":"RPC",-co.regime]);if($("c2").checked)rows.push(["Assurance-emploi",-co.ae]);if($("c3").checked&&p==="QC")rows.push(["RQAP",-co.rqap]);
 rows.push(["Salaire net",net]);
 var B=$("t");B.textContent="";rows.forEach(function(z,i){var tr=document.createElement("tr");if(i===rows.length-1)tr.className="on";
  [z[0],M(z[1]/n),M(z[1])].forEach(function(v){var d=document.createElement("td");d.textContent=v;tr.appendChild(d)});B.appendChild(tr)});
 $("w").textContent=T.provinces[p].avertissement||"";$("out").hidden=false}`, { args: `${JSON.stringify(IMPOTS)}`, alias: `var T=K.T;` }
  ),
});

/* ---------- /electricite ---------- */
const ELEC = page({
  path: "/electricite",
  title: "Coût d'électricité d'un appareil (tarif D, Hydro-Québec)",
  desc: "Combien coûte un appareil à faire fonctionner au tarif D d'Hydro-Québec : puissance, heures par jour, coût par jour, par mois et par année.",
  body: `<h1>Coût d'électricité d'un appareil</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="w">Puissance de l'appareil (watts)</label><input id="w" inputmode="decimal" autocomplete="off" placeholder="1500">
<label for="h">Heures d'utilisation par jour</label><input id="h" inputmode="decimal" autocomplete="off" placeholder="3">
<label for="n">Nombre d'appareils identiques</label><input id="n" inputmode="numeric" autocomplete="off" value="1">
<label for="tr">Prix du kWh</label><select id="tr">${optionsHtml([[String(TARIF_D.tranche1), "première tranche (jusqu'à 40 kWh par jour) : " + String(TARIF_D.tranche1).replace(".", ",") + " ¢"], [String(TARIF_D.tranche2), "deuxième tranche (au-delà) : " + String(TARIF_D.tranche2).replace(".", ",") + " ¢"]])}</select>
<label><input type="checkbox" id="tx" style="width:auto"> Ajouter la TPS et la TVQ</label>
<button class="go" type="submit">Calculer</button></form>
<div class="card" id="out" aria-live="polite" hidden><p class="big" id="v"></p><p id="c"></p><table><tbody id="t"></tbody></table></div>
${OK_RE}
<h2>À savoir</h2>
<p>La puissance est inscrite sur l'étiquette de l'appareil (watts, ou ampères × volts). Un appareil à thermostat (frigo, chauffage, climatiseur) ne tourne pas en continu : estimez ses heures réelles de fonctionnement. Le tarif D facture les 40 premiers kWh <em>par jour</em> de la période de facturation à un prix, le reste à un prix plus élevé : un appareil ajouté sur une maison qui consomme déjà beaucoup coûte donc le prix de la deuxième tranche. Les frais d'accès au réseau (46,154 ¢ par jour) sont fixes et ne dépendent pas de l'appareil. C'est une estimation.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    electriciteModule,
    `
var S=$("src");S.appendChild(document.createTextNode("Tarif D en vigueur le "+jour(D.entreEnVigueur)+", vérifié le "+jour(D.verifie)+" : "));
var a=document.createElement("a");a.href=D.source[1];a.rel="noopener noreferrer";a.textContent=D.source[0];S.appendChild(a);S.appendChild(document.createTextNode(". Le tarif change chaque 1er avril."));
$("f").onsubmit=function(e){e.preventDefault();var w=num("w"),h=num("h"),n=num("n");
 if(!(w>=0&&w<=1e6)||!(h>=0&&h<=24)||!(n>=1&&n<=1e4&&Math.floor(n)===n)){$("out").hidden=true;$("err").textContent="Vérifiez la puissance, les heures (0 à 24) et le nombre d'appareils.";return}
 $("err").textContent="";var r=K.cout(w,h,n,+$("tr").value,$("tx").checked),M=function(v){return money(Math.round(v*100))};
 $("v").textContent=M(r.an)+" par année";$("c").textContent=r.kwhJour.toLocaleString("fr-CA",{maximumFractionDigits:3})+" kWh par jour";
 var T=$("t");T.textContent="";[["Par jour",M(r.jour)],["Par mois (moyenne)",M(r.mois)],["Par année",M(r.an)],["Énergie par année",(r.kwhJour*365).toLocaleString("fr-CA",{maximumFractionDigits:0})+" kWh"]].forEach(function(z){
  var tr=document.createElement("tr");z.forEach(function(v){var d=document.createElement("td");d.textContent=v;tr.appendChild(d)});T.appendChild(tr)});$("out").hidden=false}`, { args: `${JSON.stringify(TARIF_D)}`, alias: `var D=K.D;` }
  ),
});

/* ---------- /trajet ---------- */
const TRAJET = page({
  path: "/trajet",
  title: "Coût d'un trajet en auto et partage entre passagers",
  desc: "Coût en essence d'un trajet : distance, L/100 km, prix du litre, aller-retour et partage des frais entre les passagers.",
  body: `<h1>Coût d'un trajet en auto</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="d">Distance (km)</label><input id="d" inputmode="decimal" autocomplete="off" placeholder="250">
<label><input type="checkbox" id="ar" style="width:auto"> Aller-retour (doubler la distance)</label>
<label for="c">Consommation (L/100 km)</label><input id="c" inputmode="decimal" autocomplete="off" placeholder="8,5">
<label for="p">Prix de l'essence ($/L)</label><input id="p" inputmode="decimal" autocomplete="off" placeholder="1,75">
<label for="u">Autres frais (¢ par km : usure, pneus, entretien), facultatif</label><input id="u" inputmode="decimal" autocomplete="off" value="0">
<label for="n">Personnes dans l'auto (conducteur compris)</label><input id="n" inputmode="numeric" autocomplete="off" value="1">
<button class="go" type="submit">Calculer</button></form>
<div class="card" id="out" aria-live="polite" hidden><p class="big" id="v"></p><p id="c2"></p><table><tbody id="t"></tbody></table></div>
${OK_RE}
<h2>À savoir</h2>
<p>La consommation réelle dépend de la vitesse, de la température, de la charge et de la conduite : prenez celle de votre ordinateur de bord ou calculée sur plusieurs pleins. Les péages, le stationnement et l'assurance ne sont pas inclus. Pour des frais d'usure, un repère courant est de l'ordre de 10 à 20 ¢ par km, mais cela varie selon le véhicule : indiquez ce qui vous convient. Le partage est une division à parts égales.</p>`,
  script: withK(
    trajetModule,
    `$("f").onsubmit=function(e){e.preventDefault();var d=num("d"),c=num("c"),p=num("p"),u=num("u"),n=num("n");
 if(!(d>=0&&d<=1e5)||!(c>0&&c<=100)||!(p>=0&&p<=20)||!(u>=0&&u<=1000)||!(n>=1&&n<=100&&Math.floor(n)===n)){$("out").hidden=true;$("err").textContent="Vérifiez la distance, la consommation, le prix de l'essence et le nombre de personnes.";return}
 $("err").textContent="";var r=K.trajet(d,$("ar").checked,c,p,u,n),M=function(v){return money(Math.round(v*100))};
 $("v").textContent=M(r.total);$("c2").textContent=n>1?"Soit "+M(r.part)+" par personne ("+n+" personnes).":"Pour "+r.km.toLocaleString("fr-CA",{maximumFractionDigits:1})+" km.";
 var T=$("t");T.textContent="";[["Distance",r.km.toLocaleString("fr-CA",{maximumFractionDigits:1})+" km"],["Essence",r.litres.toLocaleString("fr-CA",{maximumFractionDigits:1})+" L"],["Coût de l'essence",M(r.essence)],["Autres frais",M(r.autres)],["Coût par km",(r.parKm*100).toLocaleString("fr-CA",{maximumFractionDigits:1})+" ¢"]].forEach(function(z){
  var tr=document.createElement("tr");z.forEach(function(v){var x=document.createElement("td");x.textContent=v;tr.appendChild(x)});T.appendChild(tr)});$("out").hidden=false}`
  ),
});

/* ---------- /peinture ---------- */
const PEINTURE = page({
  path: "/peinture",
  title: "Calculateur de peinture : combien de litres?",
  desc: "Quantité de peinture pour une pièce : murs moins portes et fenêtres, nombre de couches, rendement du produit. Résultat en litres et en gallons.",
  body: `<h1>Calculateur de peinture</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="un">Unités de mesure</label><select id="un"><option value="m">mètres</option><option value="pi">pieds</option></select>
<div class="row"><div><label for="lo">Longueur</label><input id="lo" inputmode="decimal" autocomplete="off" placeholder="4,5"></div>
<div><label for="la">Largeur</label><input id="la" inputmode="decimal" autocomplete="off" placeholder="3,5"></div>
<div><label for="ha">Hauteur</label><input id="ha" inputmode="decimal" autocomplete="off" placeholder="2,4"></div></div>
<div class="row"><div><label for="po">Portes</label><input id="po" inputmode="numeric" autocomplete="off" value="1"></div>
<div><label for="fe">Fenêtres</label><input id="fe" inputmode="numeric" autocomplete="off" value="1"></div></div>
<label for="ap">Surface d'une porte (m²)</label><input id="ap" inputmode="decimal" autocomplete="off" value="1,85">
<label for="af">Surface d'une fenêtre (m²)</label><input id="af" inputmode="decimal" autocomplete="off" value="1,5">
<label><input type="checkbox" id="pl" style="width:auto"> Peindre aussi le plafond</label>
<label for="co">Nombre de couches</label><input id="co" inputmode="numeric" autocomplete="off" value="2">
<label for="re">Rendement (m² par litre, sur l'étiquette)</label><input id="re" inputmode="decimal" autocomplete="off" value="10">
<button class="go" type="submit">Calculer</button></form>
<div class="card" id="out" aria-live="polite" hidden><p class="big" id="v"></p><p id="c"></p><table><tbody id="t"></tbody></table></div>
${OK_RE}
<h2>À savoir</h2>
<p>Les murs sont calculés comme le périmètre de la pièce (2 × (longueur + largeur)) fois la hauteur, moins les ouvertures. Le rendement dépend du produit et de la surface : un gallon canadien (3,785 L) couvre souvent 35 à 40 m² (350 à 400 pi²) sur une surface lisse déjà peinte, moins sur du plâtre neuf ou une surface poreuse, qui demande une sous-couche. Gardez une marge d'environ 10 % pour les retouches. Les portes standards font environ 0,81 m × 2,03 m (1,65 m²) à 0,91 m × 2,03 m (1,85 m²). Mesures en pieds : 1 pi = 0,3048 m ; 1 pi² = 0,0929 m².</p>`,
  script: withK(
    peintureModule,
    `$("f").onsubmit=function(e){e.preventDefault();var f=$("un").value==="pi"?0.3048:1,lo=num("lo")*f,la=num("la")*f,ha=num("ha")*f,po=num("po"),fe=num("fe"),ap=num("ap"),af=num("af"),co=num("co"),re=num("re");
 if(!(lo>0&&la>0&&ha>0&&lo<=100&&la<=100&&ha<=20)||!(po>=0&&fe>=0&&ap>=0&&af>=0&&po<=100&&fe<=100)||!(co>=1&&co<=10&&Math.floor(co)===co)||!(re>0&&re<=100)){
  $("out").hidden=true;$("err").textContent="Vérifiez les dimensions, les ouvertures, le nombre de couches et le rendement.";return}
 $("err").textContent="";var r=K.peinture(lo,la,ha,po,fe,ap,af,$("pl").checked,co,re),fx=function(x,d){return x.toLocaleString("fr-CA",{maximumFractionDigits:d})};
 $("v").textContent=fx(Math.ceil(r.litres*10)/10,1)+" L";$("c").textContent="Environ "+fx(Math.ceil(r.gallons*10)/10,1)+" gallon"+(r.gallons>1?"s":"")+" canadien"+(r.gallons>1?"s":"")+" ; avec 10 % de marge : "+fx(Math.ceil(r.litres*1.1*10)/10,1)+" L.";
 var T=$("t");T.textContent="";[["Murs bruts",fx(r.brut,1)+" m²"],["Portes et fenêtres",fx(r.ouvertures,1)+" m²"],["Murs à peindre",fx(r.murs,1)+" m²"],["Plafond",fx(r.plafond,1)+" m²"],["Surface par couche",fx(r.surface,1)+" m²"]].forEach(function(z){
  var tr=document.createElement("tr");z.forEach(function(v){var d=document.createElement("td");d.textContent=v;tr.appendChild(d)});T.appendChild(tr)});$("out").hidden=false}`
  ),
});

/* ---------- /mot-de-passe ---------- */
const MDP = page({
  path: "/mot-de-passe",
  title: "Générateur de mot de passe sécuritaire",
  desc: "Générez un mot de passe aléatoire dans votre navigateur (crypto.getRandomValues). Rien n'est envoyé ni enregistré.",
  body: `<h1>Générateur de mot de passe</h1>
<p class="mut">Le mot de passe est créé sur votre appareil avec le générateur aléatoire cryptographique du navigateur (<code>crypto.getRandomValues</code>). Rien n'est envoyé, gardé ni journalisé, et il n'y a aucun traceur.</p>
<form class="card" id="f" novalidate>
<label for="len">Longueur : <span id="lv">16</span> caractères</label><input id="len" type="range" min="8" max="64" value="16">
<fieldset style="border:0;padding:0;margin:.8rem 0 0"><legend style="font-weight:600">Caractères</legend>
<label><input type="checkbox" id="lo" checked style="width:auto"> Minuscules (a à z)</label>
<label><input type="checkbox" id="up" checked style="width:auto"> Majuscules (A à Z)</label>
<label><input type="checkbox" id="di" checked style="width:auto"> Chiffres (0 à 9)</label>
<label><input type="checkbox" id="sy" checked style="width:auto"> Symboles (!@#$%…)</label>
<label><input type="checkbox" id="am" style="width:auto"> Exclure les caractères qui se ressemblent (I, l, 1, O, 0)</label></fieldset>
<button class="go" type="submit">Générer</button></form>
<div class="card" id="out" aria-live="polite" hidden><p class="big" id="v" style="font-size:1.4rem;word-break:break-all;font-family:ui-monospace,monospace"></p><p id="c" class="mut"></p>
<button class="go" type="button" id="cp">Copier</button></div>
${OK_RE}
<h2>À savoir</h2>
<p>Un mot de passe long et unique pour chaque compte, rangé dans un gestionnaire de mots de passe, protège mieux qu'un mot de passe « compliqué » réutilisé. L'estimation de robustesse suppose un tirage uniforme parmi les caractères choisis ; chaque caractère est tiré sans biais (rejet des valeurs qui fausseraient la répartition) et au moins un caractère de chaque famille cochée est garanti. Ajoutez l'authentification à deux facteurs partout où c'est possible.</p>`,
  script: withK(
    motDePasseModule,
    `$("len").oninput=function(){$("lv").textContent=$("len").value};
var rnd=function(n){return K.randInt(n,function(a){crypto.getRandomValues(a)})};
$("f").onsubmit=function(e){e.preventDefault();
 var r=K.gen(+$("len").value,{lo:$("lo").checked,up:$("up").checked,di:$("di").checked,sy:$("sy").checked},$("am").checked,rnd);
 if(!r){$("out").hidden=true;$("err").textContent="Cochez au moins une famille de caractères.";return}
 $("err").textContent="";$("v").textContent=r.mdp;$("c").textContent="Environ "+Math.floor(r.bits)+" bits d'entropie ("+r.taille+" caractères possibles).";$("out").hidden=false;$("cp").textContent="Copier"};
$("cp").onclick=function(){var t=$("v").textContent;try{navigator.clipboard.writeText(t).then(function(){$("cp").textContent="Copié"},function(){$("cp").textContent="Copie impossible"})}catch(x){$("cp").textContent="Copie impossible"}}`
  ),
});

/* ---------- /reer ---------- */
const REER = page({
  path: "/reer",
  title: "Économie d'impôt d'une cotisation au REER",
  desc: `Combien d'impôt économisez-vous en cotisant à un REER? Estimation selon votre revenu et votre province, avec les paliers ${IMPOTS.annee}. Aucune donnée envoyée.`,
  body: `<h1>Économie d'impôt d'un REER</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="pv">Province ou territoire de résidence</label><select id="pv">${PROV_OPTIONS}</select>
<label for="inc">Revenu imposable annuel avant la cotisation ($)</label><input id="inc" inputmode="decimal" autocomplete="off" placeholder="85 000">
<label for="ct">Cotisation au REER ($)</label><input id="ct" inputmode="decimal" autocomplete="off" placeholder="5 000">
<button class="go" type="submit">Estimer</button></form>
<div class="card" id="out" aria-live="polite" hidden><p class="big" id="v"></p><p id="c"></p><table><tbody id="t"></tbody></table><p class="mut" id="w"></p></div>
${OK_RE}
<h2>À savoir</h2>
<p><strong>Estimation simplifiée, pas un conseil fiscal ni financier.</strong> La cotisation est déduite du revenu imposable ; l'économie est la différence entre l'impôt estimé (fédéral et provincial, mêmes tables que <a href="/impots">l'estimateur d'impôt</a>) avant et après la déduction. Les sommes retirées d'un REER seront imposées. Votre plafond de cotisation se trouve sur votre avis de cotisation (Mon dossier de l'ARC) : le dépasser peut entraîner une pénalité. L'estimation ne tient pas compte des autres crédits ni déductions, ni des seuils de prestations liés au revenu (allocation canadienne pour enfants, etc.), qui peuvent augmenter l'avantage réel.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    reerModule,
    `var S=$("src");S.appendChild(document.createTextNode("Année d'imposition "+T.annee+"; chiffres vérifiés le "+jour(T.verifie)+". Sources : "));
T.sources.forEach(function(s,i){var a=document.createElement("a");a.href=s[1];a.rel="noopener noreferrer";a.textContent=s[0];S.appendChild(a);S.appendChild(document.createTextNode(i<T.sources.length-1?" ; ":"."))});
$("f").onsubmit=function(e){e.preventDefault();var p=$("pv").value,x=num("inc"),c=num("ct");
 if(!(x>=0&&x<=1e9)||!(c>=0&&c<=1e9)){$("out").hidden=true;$("err").textContent="Entrez un revenu et une cotisation valides.";return}
 $("err").textContent="";var r=K.reer(p,x,c),M=function(v){return money(Math.round(v*100))};
 $("v").textContent=M(r.economie);$("c").textContent="d'impôt économisé en cotisant "+M(r.cotisation)+" ("+pct(r.taux,1)+" de la cotisation). Taux marginal actuel : "+pct(r.marginal)+".";
 var T2=$("t");T2.textContent="";[["Impôt estimé sans cotisation",M(r.avant)],["Impôt estimé avec cotisation",M(r.apres)],["Économie d'impôt",M(r.economie)],["Coût réel de la cotisation",M(r.cotisation-r.economie)]].forEach(function(z){
  var tr=document.createElement("tr");z.forEach(function(v){var d=document.createElement("td");d.textContent=v;tr.appendChild(d)});T2.appendChild(tr)});
 $("w").textContent=(c>x?"La cotisation dépasse le revenu : elle est limitée au revenu. ":"")+(T.provinces[p].avertissement||"");$("out").hidden=false}`, { args: `${JSON.stringify(IMPOTS)}`, alias: `var T=K.T;`, pre: `var taxlibModule=${taxlibModule};` }
  ),
});

/* ---------- /prix-unitaire ---------- */
const PRIX = page({
  path: "/prix-unitaire",
  title: "Prix unitaire : comparer des formats",
  desc: "Comparez le prix de deux formats ou plus au kilo, au litre ou à l'unité pour trouver la meilleure aubaine. Aucune donnée n'est envoyée.",
  body: `<h1>Prix unitaire : comparer des formats</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
${[1, 2, 3, 4, 5, 6].map((i) => `<div class="row" style="align-items:flex-end" id="row${i}"${i > 4 ? " hidden" : ""}><div><label>Prix du format ${i} ($)<input id="p${i}" inputmode="decimal" autocomplete="off"></label></div><div><label>Quantité<input id="q${i}" inputmode="decimal" autocomplete="off"></label></div><div><label>Unité<select id="u${i}">${optionsHtml([["g", "g"], ["kg", "kg"], ["lb", "lb"], ["oz", "oz"], ["ml", "ml"], ["l", "L"], ["unite", "unité(s)"]])}</select></label></div></div>`).join("\n")}
<p class="mut">Les unités doivent être de la même famille : poids (g, kg, lb, oz), volume (ml, L) ou unités.</p>
<button class="go" type="button" id="add" hidden style="background:var(--card);color:var(--fg);border:1px solid var(--bd)">Ajouter un format</button>
<button class="go" type="submit">Comparer</button></form>
<div class="card" id="out" aria-live="polite" hidden><p class="big" id="v"></p><p id="c"></p><table><thead><tr><th>Format</th><th id="h1"></th><th id="h2"></th></tr></thead><tbody id="t"></tbody></table></div>
${OK_RE}
<p class="mut">Le prix unitaire n'est pas tout : tenez compte de ce que vous finirez vraiment par utiliser (une aubaine périmée n'en est pas une), du rabais éventuel et de la qualité.</p>`,
  script: withK(
    prixUnitaireModule,
    `var FAM={g:"poids",kg:"poids",lb:"poids",oz:"poids",ml:"volume",l:"volume",unite:"unité"},shown=4;
$("add").hidden=false;$("add").onclick=function(){if(shown<6){$("row"+(++shown)).hidden=false}};
$("f").onsubmit=function(e){e.preventDefault();var data=[1,2,3,4,5,6].map(function(i){var g=function(id){var s=$(id).value.trim().replace(/[\\s\\u00a0$]/g,"").replace(",",".");return s===""?NaN:Number(s)};
 return {nom:"Format "+i,prix:g("p"+i),qte:g("q"+i),unite:$("u"+i).value}}).filter(function(x){return isFinite(x.prix)&&isFinite(x.qte)&&x.prix>=0&&x.qte>0});
 var fams={};data.forEach(function(x){fams[FAM[x.unite]]=1});if(Object.keys(fams).length>1){$("out").hidden=true;$("err").textContent="Les unités doivent être de la même famille (poids, volume ou unité).";return}
 var r=data.length>=2?K.comparer(data):null;if(!r||r.lignes.length<2){$("out").hidden=true;$("err").textContent="Entrez le prix et la quantité d'au moins deux formats.";return}
 $("err").textContent="";var fam=Object.keys(fams)[0]==="poids"?"poids":Object.keys(fams)[0]==="volume"?"volume":"unite",fx=function(x){return x.toLocaleString("fr-CA",{style:"currency",currency:"CAD",minimumFractionDigits:2,maximumFractionDigits:4})};
 var cols=fam==="poids"?[["$ / 100 g",100],["$ / kg",1000]]:fam==="volume"?[["$ / 100 ml",100],["$ / L",1000]]:[["$ / unité",1],["$ / 10 unités",10]];
 $("h1").textContent=cols[0][0];$("h2").textContent=cols[1][0];
 var best=r.lignes.filter(function(x){return x.i===r.meilleur})[0];$("v").textContent=r.egalite?"Prix identique":best.nom+" est le moins cher";
 $("c").textContent=r.egalite?"Au moins deux formats coûtent le même prix unitaire.":"Les autres coûtent de "+Math.round(Math.min.apply(null,r.lignes.filter(function(x){return x.i!==r.meilleur}).map(function(x){return x.ecart}))*1000)/10+" % de plus.";
 var T2=$("t");T2.textContent="";r.lignes.forEach(function(x){var tr=document.createElement("tr");if(x.i===r.meilleur)tr.className="on";
  [x.nom+(x.i===r.meilleur?" (meilleur)":x.ecart>0?" (+"+(Math.round(x.ecart*1000)/10).toLocaleString("fr-CA")+" %)":""),fx(x.base*cols[0][1]),fx(x.base*cols[1][1])].forEach(function(v){var d=document.createElement("td");d.textContent=v;tr.appendChild(d)});T2.appendChild(tr)});$("out").hidden=false}`
  ),
});

/* ---------- /conversions ---------- */
const CONV = page({
  path: "/conversions",
  title: "Conversions d'unités : pieds, pouces, livres, °F",
  desc: "Convertissez pieds et pouces en centimètres, livres en kilos, °F en °C, milles en kilomètres, gallons en litres et plus. Aucune donnée n'est envoyée.",
  body: `<h1>Conversions d'unités</h1>${NOTE_LOCAL}
<div class="card"><h2>Taille : pieds et pouces ↔ centimètres</h2>
<div class="row"><form id="f-pi" class="row" data-live novalidate style="flex:2"><div><label for="ft">Pieds</label><input id="ft" inputmode="numeric" autocomplete="off" value="5"></div>
<div><label for="in">Pouces</label><input id="in" inputmode="decimal" autocomplete="off" value="7"></div></form>
<form id="f-cm" data-live novalidate style="flex:1"><div><label for="cm">Centimètres</label><input id="cm" inputmode="decimal" autocomplete="off" value="170,2"></div></form></div></div>
<form class="card" id="f-conv" data-live novalidate><h2>Autres conversions</h2>
<div class="row"><div><label for="q">Quantité</label><input id="q" inputmode="decimal" autocomplete="off" value="1"></div>
<div><label for="u">De</label><select id="u">${(() => { const g = {}; conversionsUnites().forEach(([c, u]) => (g[c] = g[c] || []).push(u)); return Object.keys(g).map((c) => `<optgroup label="${c}">${optionsHtml(g[c].map((u) => [u, u]))}</optgroup>`).join(""); })()}</select></div></div>
<table><tbody id="t"></tbody></table></form>
${OK_RE}
<p class="mut">Facteurs exacts : 1 po = 2,54 cm, 1 pi = 30,48 cm, 1 mi = 1,609344 km, 1 lb = 0,45359237 kg, 1 oz = 28,349523125 g, 1 gallon américain = 3,785411784 L, 1 gallon impérial = 4,54609 L, 1 pi² = 0,09290304 m² (définitions internationales du Système international et de la mesure officielle au Canada). °F = °C × 9/5 + 32 ; K = °C + 273,15.</p>`,
  script: withK(
    conversionsModule,
    `var fx=function(x){var a=Math.abs(x),p=a>=1000?1:a>=100?2:a>=1?3:5;return x.toLocaleString("fr-CA",{maximumFractionDigits:p})};
function ftin(){var f=num("ft"),i=num("in");if(isFinite(f)&&isFinite(i))$("cm").value=(Math.round(K.pieds(f,i)*10)/10).toString().replace(".",",")}
function cmft(){var c=num("cm");if(isFinite(c)&&c>=0){var r=K.cmEnPieds(c);$("ft").value=r.pieds;$("in").value=(Math.round(r.pouces*10)/10).toString().replace(".",",")}}
$("ft").oninput=ftin;$("in").oninput=ftin;$("cm").oninput=cmft;
function catOf(u){var c=Object.keys(CATS).filter(function(k){return CATS[k]&&u in CATS[k]})[0];return c||(["°C","°F","K"].indexOf(u)>=0?"Température":"Consommation d'essence")}
function row(a,b){var tr=document.createElement("tr"),x=document.createElement("td"),y=document.createElement("td");x.textContent=a;y.textContent=b;tr.appendChild(x);tr.appendChild(y);$("t").appendChild(tr)}
function calc(){var q=num("q"),u=$("u").value,c=catOf(u);$("t").textContent="";if(!isFinite(q))return;
 if(c==="Température"){var r=K.temp(q,u);Object.keys(r).forEach(function(k){row(k,fx(r[k]))});return}
 if(c==="Consommation d'essence"){if(!(q>0))return;var l=u==="L/100 km"?q:u==="mi/gal US"?K.l100(q):K.l100(q*1.2009499255);row("L/100 km",fx(l));row("mi/gal US",fx(K.mpgUS(l)));row("mi/gal imp.",fx(K.mpgUS(l)*1.2009499255));return}
 var r2=K.conv(c,q,u);Object.keys(r2).forEach(function(k){row(k,fx(r2[k]))})}
$("u").onchange=calc;$("q").oninput=calc;calc()`, { alias: `var CATS=K.CATS;` }
  ),
});

/* ---------- /pourcentage ---------- */
const POURC = page({
  path: "/pourcentage",
  title: "Calculateur de pourcentage, rabais et variation",
  desc: "Pourcentage d'un montant, variation entre deux prix, rabais (même double, avec taxes) et hausse. Aucune donnée n'est envoyée.",
  body: `<h1>Pourcentages, rabais et variations</h1>${NOTE_LOCAL}
<form class="card" id="f-de" data-live novalidate><h2>Pourcentage d'un montant</h2>
<div class="row"><div><label for="a1">Pourcentage (%)</label><input id="a1" inputmode="decimal" autocomplete="off" value="15"></div><div><label for="b1">de ($ ou nombre)</label><input id="b1" inputmode="decimal" autocomplete="off" value="80"></div></div>
<p class="big" id="r1" aria-live="polite"></p></form>
<form class="card" id="f-variation" data-live novalidate><h2>Variation entre deux valeurs</h2>
<div class="row"><div><label for="a2">Valeur de départ</label><input id="a2" inputmode="decimal" autocomplete="off" value="80"></div><div><label for="b2">Valeur d'arrivée</label><input id="b2" inputmode="decimal" autocomplete="off" value="100"></div></div>
<p class="big" id="r2" aria-live="polite"></p><p id="d2"></p></form>
<form class="card" id="f-part" data-live novalidate><h2>Une valeur représente quel pourcentage d'une autre?</h2>
<div class="row"><div><label for="a3">Valeur</label><input id="a3" inputmode="decimal" autocomplete="off" value="20"></div><div><label for="b3">sur un total de</label><input id="b3" inputmode="decimal" autocomplete="off" value="80"></div></div>
<p class="big" id="r3" aria-live="polite"></p></form>
<form class="card" id="f-rabais" data-live novalidate><h2>Rabais</h2>
<div class="row"><div><label for="a4">Prix ($)</label><input id="a4" inputmode="decimal" autocomplete="off" value="100"></div><div><label for="b4">Rabais (%)</label><input id="b4" inputmode="decimal" autocomplete="off" value="30"></div><div><label for="c4">Puis (%), facultatif</label><input id="c4" inputmode="decimal" autocomplete="off" placeholder="0"></div></div>
<label><input type="checkbox" id="t4" style="width:auto"> Ajouter la TPS et la TVQ au prix final</label>
<p class="big" id="r4" aria-live="polite"></p><p id="d4"></p></form>
<form class="card" id="f-hausse" data-live novalidate><h2>Hausse</h2>
<div class="row"><div><label for="a5">Prix ($)</label><input id="a5" inputmode="decimal" autocomplete="off" value="100"></div><div><label for="b5">Hausse (%)</label><input id="b5" inputmode="decimal" autocomplete="off" value="3"></div></div>
<p class="big" id="r5" aria-live="polite"></p><p id="d5"></p></form>
<p class="mut">Un rabais de 30 % puis de 20 % ne fait pas 50 % : le second s'applique sur le prix déjà réduit (au total 44 %). Une baisse de 50 % suivie d'une hausse de 50 % ne ramène pas au prix de départ. Taxes : TPS 5 % et TVQ 9,975 %, taux vérifiés le 12 novembre 2026 (voir <a href="/taxes">le calculateur de taxes</a>).</p>`,
  script: withK(
    pourcentageModule,
    `var M=function(c){return money(c)},P=function(x,d){return x===null?"—":x.toLocaleString("fr-CA",{maximumFractionDigits:d===undefined?2:d})+" %"},N=function(x){return x.toLocaleString("fr-CA",{maximumFractionDigits:4})};
var V=function(id){return num(id)};
function up(){var a,b,c;
 a=V("a1");b=V("b1");$("r1").textContent=isFinite(a)&&isFinite(b)?N(K.de(a,b)):"";
 a=V("a2");b=V("b2");var v=isFinite(a)&&isFinite(b)?K.variation(a,b):null;$("r2").textContent=v===null?"—":(v>0?"+":"")+P(v);$("d2").textContent=v===null?"":(v>0?"Hausse":v<0?"Baisse":"Aucun changement")+" de "+N(Math.abs(b-a))+".";
 a=V("a3");b=V("b3");$("r3").textContent=isFinite(a)&&isFinite(b)?P(K.part(a,b)):"";
 a=V("a4");b=V("b4");c=V("c4");if(isFinite(a)&&isFinite(b)){var r=K.rabais(a,b,isFinite(c)?c:0,$("t4").checked);$("r4").textContent=M(r.total);
  $("d4").textContent="Vous économisez "+M(r.economie)+" ("+P(r.rabaisTotal,1)+" au total)"+($("t4").checked?" ; prix "+M(r.final)+" + taxes "+M(r.tps+r.tvq):"")+"."}else{$("r4").textContent="";$("d4").textContent=""}
 a=V("a5");b=V("b5");if(isFinite(a)&&isFinite(b)){var h=K.hausse(a,b);$("r5").textContent=M(h.nouveau);$("d5").textContent="Soit "+(h.ecart>=0?"+":"")+M(h.ecart)+"."}else{$("r5").textContent="";$("d5").textContent=""}}
["a1","b1","a2","b2","a3","b3","a4","b4","c4","t4","a5","b5"].forEach(function(k){$(k).oninput=up;$(k).onchange=up});up()`
  ),
});

/* ---------- /code-qr ---------- */
const QR = page({
  path: "/code-qr",
  title: "Générateur de code QR : lien, texte ou Wi-Fi",
  desc: "Créez un code QR pour un lien, un texte ou un réseau Wi-Fi, directement dans votre navigateur. Rien n'est envoyé ni enregistré, aucune bibliothèque externe.",
  body: `<h1>Générateur de code QR</h1>
<p class="mut">Le code est créé sur votre appareil par un encodeur intégré à la page. Rien n'est envoyé, gardé ni journalisé (même le mot de passe d'un réseau Wi-Fi), et il n'y a aucun traceur.</p>
<form class="card" id="f" novalidate>
<div class="seg" role="group" aria-label="Contenu"><button type="button" id="m1" aria-pressed="true">Lien ou texte</button><button type="button" id="m2" aria-pressed="false">Réseau Wi-Fi</button></div>
<div id="p1"><label for="tx">Lien ou texte</label><textarea id="tx" rows="3" style="width:100%;font:inherit;padding:.7rem;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--fg)" placeholder="https://exemple.ca"></textarea></div>
<div id="p2" hidden><label for="ss">Nom du réseau (SSID)</label><input id="ss" autocomplete="off">
<label for="pw">Mot de passe</label><input id="pw" autocomplete="off">
<label for="sc">Sécurité</label><select id="sc"><option value="WPA">WPA / WPA2 / WPA3</option><option value="WEP">WEP</option><option value="nopass">Aucune</option></select>
<label><input type="checkbox" id="hd" style="width:auto"> Réseau caché</label></div>
<label for="ec">Correction d'erreurs</label><select id="ec"><option value="L">Faible (L) : plus de données</option><option value="M" selected>Moyenne (M)</option><option value="Q">Élevée (Q)</option><option value="H">Très élevée (H) : résiste mieux aux dommages</option></select>
<button class="go" type="submit">Créer le code</button></form>
<div class="card" id="out" aria-live="polite" hidden><div id="qr" role="img" aria-label="Code QR généré" style="max-width:20rem;margin:0 auto"></div><p class="mut" id="c"></p></div>
${OK_RE}
<h2>À savoir</h2>
<p>Le code est toujours noir sur fond blanc avec une marge de silence, pour rester lisible même en mode sombre. Testez-le avec l'appareil photo de votre téléphone avant de l'imprimer. Pour un Wi-Fi, les téléphones récents proposent de se connecter dès la lecture. Capacité : environ 500 caractères en correction moyenne.</p>`,
  script: withK(
    qrModule,
    `var mode=1;function set(m){mode=m;$("m1").setAttribute("aria-pressed",m===1);$("m2").setAttribute("aria-pressed",m===2);$("p1").hidden=m!==1;$("p2").hidden=m!==2;$("out").hidden=true}
$("m1").onclick=function(){set(1)};$("m2").onclick=function(){set(2)};
$("f").onsubmit=function(e){e.preventDefault();var txt;
 if(mode===1)txt=$("tx").value;else{if(!$("ss").value){$("out").hidden=true;$("err").textContent="Entrez le nom du réseau.";return}txt=K.wifi($("ss").value,$("pw").value,$("sc").value,$("hd").checked)}
 if(!txt){$("out").hidden=true;$("err").textContent="Entrez un lien ou un texte.";return}
 var r=K.qr(txt,$("ec").value);if(!r){$("out").hidden=true;$("err").textContent="Le contenu est trop long pour un code QR de cette taille (environ 500 caractères au plus).";return}
 $("err").textContent="";var ns="http://www.w3.org/2000/svg",q=4,s=r.size+q*2,svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 "+s+" "+s);svg.setAttribute("width","100%");svg.setAttribute("shape-rendering","crispEdges");
 var bg=document.createElementNS(ns,"rect");bg.setAttribute("width",s);bg.setAttribute("height",s);bg.setAttribute("fill","#fff");svg.appendChild(bg);
 var d="";for(var y=0;y<r.size;y++)for(var x=0;x<r.size;x++)if(r.modules[y][x])d+="M"+(x+q)+","+(y+q)+"h1v1h-1z";
 var p=document.createElementNS(ns,"path");p.setAttribute("d",d);p.setAttribute("fill","#000");svg.appendChild(p);$("qr").textContent="";$("qr").appendChild(svg);
 $("c").textContent="Version "+r.version+" ("+r.size+" × "+r.size+" modules), "+K.utf8(txt).length+" octets.";$("out").hidden=false}`
  ),
});

/* ---------- /taux-horaire ---------- */
const HORAIRE = page({
  path: "/taux-horaire",
  title: "Taux horaire et salaire annuel : conversion dans les deux sens",
  desc: "Convertissez un taux horaire en salaire annuel, mensuel et par paie, ou un salaire annuel en taux horaire, selon vos heures par semaine et vos semaines payées.",
  body: `<h1>Taux horaire et salaire annuel</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<div class="seg" role="group" aria-label="Sens du calcul"><button type="button" id="m1" aria-pressed="true">Taux horaire → annuel</button><button type="button" id="m2" aria-pressed="false">Annuel → taux horaire</button></div>
<label for="v" id="lv">Taux horaire brut ($/h)</label><input id="v" inputmode="decimal" autocomplete="off" placeholder="28,50">
<div class="row"><div><label for="h">Heures par semaine</label><input id="h" inputmode="decimal" autocomplete="off" value="40"></div>
<div><label for="s">Semaines payées par année</label><input id="s" inputmode="decimal" autocomplete="off" value="52"></div></div>
<button class="go" type="submit">Calculer</button></form>
<div class="card" id="out" aria-live="polite" hidden><p class="big" id="big"></p><table><tbody id="t"></tbody></table></div>
${OK_RE}
<h2>À savoir</h2>
<p>Avec des vacances payées, les 52 semaines sont payées : gardez 52. Sans vacances payées (ou à la pige), entrez le nombre de semaines réellement travaillées (par exemple 50). Les montants sont <em>bruts</em> (avant impôt et retenues ; voir <a href="/salaire-net">le calculateur de salaire net</a>). Les heures supplémentaires majorées ne sont pas incluses.</p>`,
  script: withK(
    tauxHoraireModule,
    `var mode=1;function set(m){mode=m;$("m1").setAttribute("aria-pressed",m===1);$("m2").setAttribute("aria-pressed",m===2);$("lv").textContent=m===1?"Taux horaire brut ($/h)":"Salaire annuel brut ($)";$("v").placeholder=m===1?"28,50":"60 000";$("out").hidden=true}
$("m1").onclick=function(){set(1)};$("m2").onclick=function(){set(2)};
if(new URLSearchParams(location.search).get("sens")==="annuel_vers_horaire")set(2);
$("f").onsubmit=function(e){e.preventDefault();var v=num("v"),h=num("h"),s=num("s");
 if(!(v>=0&&v<=1e9)||!(h>0&&h<=168)||!(s>0&&s<=52)){$("out").hidden=true;$("err").textContent="Vérifiez le montant, les heures par semaine (1 à 168) et les semaines payées (1 à 52).";return}
 $("err").textContent="";var an=mode===1?K.annuel(v,h,s):v,tx=mode===1?v:K.horaire(v,h,s),P=K.periodes(an,h),M=function(x){return money(Math.round(x*100))};
 $("big").textContent=mode===1?M(an)+" par année":M(tx)+" l'heure";
 var T=$("t");T.textContent="";[["Taux horaire",M(tx)],["Par semaine ("+h.toLocaleString("fr-CA")+" h)",M(tx*h)],["Aux deux semaines",M(tx*h*2)],["Deux fois par mois (24 paies)",M(an/24)],["Par mois (moyenne)",M(an/12)],["Par année ("+s.toLocaleString("fr-CA")+" semaines)",M(an)]].forEach(function(z){
  var tr=document.createElement("tr");z.forEach(function(x){var d=document.createElement("td");d.textContent=x;tr.appendChild(d)});T.appendChild(tr)});$("out").hidden=false}`
  ),
});

/* ---------- /pret-auto ---------- */
const AUTO = page({
  path: "/pret-auto",
  title: "Calculateur de prêt auto : paiement et coût des intérêts",
  desc: "Paiement d'un prêt auto selon le prix, l'acompte, la valeur d'échange, le taux, la durée et la fréquence, avec le coût total des intérêts. Estimation seulement.",
  body: `<h1>Calculateur de prêt auto</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="pr">Prix du véhicule ($)</label><input id="pr" inputmode="decimal" autocomplete="off" placeholder="35 000">
<div class="row"><div><label for="ac">Acompte ($)</label><input id="ac" inputmode="decimal" autocomplete="off" value="0"></div>
<div><label for="ve">Valeur d'échange ($)</label><input id="ve" inputmode="decimal" autocomplete="off" value="0"></div></div>
<label><input type="checkbox" id="tx" style="width:auto"> Ajouter la TPS et la TVQ au prix (calculées sur le prix moins la valeur d'échange)</label>
<div class="row"><div><label for="ta">Taux annuel (%)</label><input id="ta" inputmode="decimal" autocomplete="off" placeholder="6,99"></div>
<div><label for="du">Durée (mois)</label><input id="du" inputmode="numeric" autocomplete="off" value="72"></div></div>
<label for="fr">Fréquence des paiements</label><select id="fr"><option value="12">Mensuelle</option><option value="26">Aux deux semaines</option><option value="52">Hebdomadaire</option></select>
<button class="go" type="submit">Calculer</button></form>
<div class="card" id="out" aria-live="polite" hidden><p class="big" id="v"></p><p id="c"></p><table><tbody id="t"></tbody></table></div>
${OK_RE}
<h2>À savoir</h2>
<p><strong>Ceci est une estimation, pas un conseil financier.</strong> Le calcul suppose un taux annuel nominal divisé par le nombre de paiements par année, une pratique courante pour les prêts auto, mais votre prêteur peut calculer autrement. Les frais (administration, enregistrement, garanties prolongées, assurances) et les taxes ne sont pas inclus, sauf si vous cochez les taxes. Une durée plus longue baisse le paiement, mais augmente beaucoup le coût des intérêts : comparez plusieurs durées. Demandez toujours une offre écrite.</p>`,
  script: withK(
    pretAutoModule,
    `$("f").onsubmit=function(e){e.preventDefault();var pr=num("pr"),ac=num("ac"),ve=num("ve"),ta=num("ta"),du=num("du");
 if(!(pr>0&&pr<=1e8)||!(ac>=0)||!(ve>=0&&ve<=pr)||!(ta>=0&&ta<=40)||!(du>=1&&du<=120&&Math.floor(du)===du)){$("out").hidden=true;$("err").textContent="Vérifiez le prix, l'acompte, la valeur d'échange (pas plus que le prix), le taux (0 à 40 %) et la durée (1 à 120 mois).";return}
 $("err").textContent="";var fq=+$("fr").value,r=K.pret(pr,ac,ve,ta,du,fq,$("tx").checked),M=function(x){return money(Math.round(x*100))};
 if(r.finance===0){$("v").textContent=M(0);$("c").textContent="Rien à financer : l'acompte couvre l'achat.";$("t").textContent="";$("out").hidden=false;return}
 var lab=$("fr").options[$("fr").selectedIndex].text.toLowerCase();$("v").textContent=M(r.paiement);$("c").textContent="Paiement "+lab+", "+r.paiements+" paiements (estimation).";
 var T=$("t");T.textContent="";[["Montant financé",M(r.finance)],["Taxes ajoutées",M(r.taxes)],["Intérêts totaux",M(r.interets)],["Total des paiements",M(r.total)],["Coût total du véhicule (acompte et échange compris)",M(r.coutTotal)]].forEach(function(z){
  var tr=document.createElement("tr");z.forEach(function(x){var d=document.createElement("td");d.textContent=x;tr.appendChild(d)});T.appendChild(tr)});$("out").hidden=false}`
  ),
});

/* ---------- /feuille-de-temps ---------- */
const TEMPS = page({
  path: "/feuille-de-temps",
  title: "Feuille de temps : additionner ses heures travaillées",
  desc: "Additionnez vos heures travaillées par jour avec les pauses : total de la semaine en heures et minutes et en décimal, avec heures supplémentaires. Aucune donnée envoyée.",
  body: `<h1>Feuille de temps</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<table id="g"><thead><tr><th>Jour</th><th>Début</th><th>Fin</th><th>Pause (min)</th><th>Durée</th></tr></thead><tbody id="gb">${JOURS_FEUILLE.map(([j, nom]) => `<tr><td>${nom}</td><td><input type="time" id="${j}-d" aria-label="${nom} début" style="min-width:6.5rem"></td><td><input type="time" id="${j}-f" aria-label="${nom} fin" style="min-width:6.5rem"></td><td><input id="${j}-p" inputmode="numeric" aria-label="${nom} pause en minutes" value="0" style="width:4.5rem"></td><td class="mut" id="${j}-r"></td></tr>`).join("")}</tbody></table>
<div class="row"><div><label for="ot">Seuil des heures supplémentaires (h par semaine)</label><input id="ot" inputmode="decimal" autocomplete="off" value="40"></div>
<div><label for="tx">Taux horaire ($), facultatif</label><input id="tx" inputmode="decimal" autocomplete="off" placeholder="28,50"></div></div>
<button class="go" type="submit">Additionner</button></form>
<div class="card" id="out" aria-live="polite" hidden><p class="big" id="v"></p><p id="c"></p><table><tbody id="t"></tbody></table></div>
${OK_RE}
<h2>À savoir</h2>
<p>Si la fin est avant le début (quart de nuit), le calcul passe minuit. Laissez un jour vide s'il n'est pas travaillé. Le résultat « décimal » (par exemple 7,50 h pour 7 h 30) sert aux feuilles de paie. Le seuil de 40 h par semaine est celui de la Loi sur les normes du travail du Québec, avec majoration de 50 % au-delà ; votre convention ou votre employeur peut prévoir autre chose, et la majoration n'est pas calculée ici.</p>`,
  script: withK(
    feuilleDeTempsModule,
    `var J=["lun","mar","mer","jeu","ven","sam","dim"],B=$("gb");
function rows(){return J.map(function(j){return {d:$(j+"-d").value,f:$(j+"-f").value,p:parseInt($(j+"-p").value,10)||0,j:j}})}
function upd(){rows().forEach(function(r){var m=K.duree(r.d,r.f,r.p);$(r.j+"-r").textContent=m===null?"":K.hm(m)+" ("+K.dec(m).toLocaleString("fr-CA",{minimumFractionDigits:2})+")"})}
B.oninput=upd;upd();
$("f").onsubmit=function(e){e.preventDefault();var R=rows(),ot=num("ot"),tx=num("tx");
 var bad=R.some(function(r){return (r.d||r.f)&&K.duree(r.d,r.f,r.p)===null});
 if(bad||!(ot>=0&&ot<=168)){$("out").hidden=true;$("err").textContent="Vérifiez les heures (début et fin ensemble) et que la pause ne dépasse pas la durée.";return}
 $("err").textContent="";var r=K.semaine(R,ot,isFinite(tx)?tx:0),dec=function(m){return K.dec(m).toLocaleString("fr-CA",{minimumFractionDigits:2,maximumFractionDigits:2})};
 $("v").textContent=K.hm(r.minutes);$("c").textContent="Soit "+dec(r.minutes)+" heures en décimal.";
 var T=$("t");T.textContent="";var rowsT=[["Heures régulières",K.hm(r.reg)+" ("+dec(r.reg)+")"],["Heures au-delà de "+ot.toLocaleString("fr-CA")+" h",K.hm(r.supMinutes)+" ("+dec(r.supMinutes)+")"]];
 if(r.brut!==null)rowsT.push(["Gain brut au taux simple",money(Math.round(r.brut*100))]);
 rowsT.forEach(function(z){var tr=document.createElement("tr");z.forEach(function(x){var d=document.createElement("td");d.textContent=x;tr.appendChild(d)});T.appendChild(tr)});$("out").hidden=false}`
  ),
});

/* ---------- /compteur-de-mots ---------- */
const MOTS = page({
  path: "/compteur-de-mots",
  title: "Compteur de mots et de caractères",
  desc: "Comptez les mots, les caractères avec et sans espaces, les phrases et les paragraphes d'un texte, avec le temps de lecture estimé. Avec JavaScript, le texte reste dans votre navigateur.",
  body: `<h1>Compteur de mots</h1>
<p class="mut">Avec JavaScript, le texte reste sur votre appareil : rien n'est envoyé, gardé ni journalisé, et il n'y a aucun traceur. Sans JavaScript, le texte est envoyé à tu.pitonnes.ca, dans l'adresse de la page, pour que le Worker (chez Cloudflare) le compte, sans rien garder.</p>
<form class="card" id="f" data-live novalidate><label for="tx">Votre texte</label>
<textarea id="tx" rows="10" style="width:100%;font:inherit;padding:.7rem;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--fg)"></textarea>
<table><tbody id="t" aria-live="polite"></tbody></table></form>
<h2>À savoir</h2>
<p>Un mot est une suite de caractères séparée par des espaces ou des sauts de ligne et qui contient au moins une lettre ou un chiffre (« l'été » et « peut-être » comptent pour un mot, comme dans la plupart des traitements de texte). Les phrases sont repérées par leur ponctuation finale (. ! ? …) : une abréviation comme « M. » peut les gonfler un peu. Les paragraphes sont séparés par une ligne vide. Les caractères sont comptés en symboles visibles (un émoji compte pour un).</p>
<p class="mut">Temps de lecture : 238 mots par minute, moyenne de la lecture silencieuse d'un texte informatif chez l'adulte (Brysbaert, 2019, <em>Journal of Memory and Language</em>). Temps de parole : 150 mots par minute, un repère courant pour une présentation à voix haute. Ce sont des moyennes : le vôtre varie.</p>`,
  script: withK(
    compteurDeMotsModule,
    `function up(){var r=K.stats($("tx").value),T=$("t");T.textContent="";
 [["Mots",r.mots],["Caractères (espaces compris)",r.car],["Caractères (sans espaces)",r.sansEsp],["Phrases",r.phrases],["Paragraphes",r.paragraphes],["Lignes",r.lignes],["Temps de lecture",K.duree(r.lecture)],["Temps de parole",K.duree(r.parole)]].forEach(function(z){
  var tr=document.createElement("tr"),a=document.createElement("td"),b=document.createElement("td");a.textContent=z[0];b.textContent=typeof z[1]==="number"?z[1].toLocaleString("fr-CA"):z[1];tr.appendChild(a);tr.appendChild(b);T.appendChild(tr)})}
$("tx").oninput=up;up()`
  ),
});

/* ======================= Lot 1 : six outils de plus ======================= */
// Affichage commun aux pages ci-dessous : un gros résultat, une phrase, un tableau de lignes.
const RENDU_JS = `var M=function(v){return money(Math.round(v*100))};
function rendre(big,sub,rows){$("v").textContent=big;$("c").textContent=sub||"";var T=$("t");T.textContent="";rows.forEach(function(z){var tr=document.createElement("tr");z.forEach(function(x){var d=document.createElement("td");d.textContent=x;tr.appendChild(d)});T.appendChild(tr)});$("out").hidden=false}
function echec(m){$("out").hidden=true;$("err").textContent=m}
var N=function(x,d){return x.toLocaleString("fr-CA",{maximumFractionDigits:d===undefined?2:d})};`;
const milliers = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
const SORTIE_HTML = `<div class="card" id="out" aria-live="polite" hidden><p class="big" id="v"></p><p id="c"></p><table><tbody id="t"></tbody></table></div>`;
const SRC_LIENS = (paires) => paires.map(([t, u]) => `<a href="${u}" rel="noopener noreferrer">${t}</a>`).join(" ; ");

/* ---------- /taxe-de-bienvenue ---------- */
const BIENVENUE_PAGE = page({
  path: "/taxe-de-bienvenue",
  title: "Taxe de bienvenue au Québec : droits de mutation (Montréal et ailleurs)",
  desc: "Calculez la taxe de bienvenue (droits de mutation immobilière) selon le prix : tranches de Montréal ou tranches de base indexées, détail par tranche et crédit d'impôt pour une première habitation.",
  body: `<h1>Taxe de bienvenue (droits de mutation)</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="pr">Prix d'achat ($)</label><input id="pr" inputmode="decimal" autocomplete="off" placeholder="450 000">
<label for="va">Valeur marchande de l'immeuble ($), facultatif</label><input id="va" inputmode="decimal" autocomplete="off" placeholder="valeur au rôle × facteur comparatif">
<label for="vi">Municipalité</label><select id="vi"><option value="autre">Autre municipalité du Québec (tranches de base)</option><option value="montreal">Montréal</option></select>
<label for="an">Exercice (année du transfert)</label><select id="an">${optionsHtml(Object.keys(BIENVENUE.annees).map((a) => [a, a]), String(BIENVENUE.exercice))}</select>
<label><input type="checkbox" id="fh" style="width:auto"> Première habitation (crédit d'impôt remboursable : estimation)</label>
<button class="go" type="submit">Calculer</button></form>
${SORTIE_HTML}
${OK_RE}
<h2>À savoir</h2>
<p>Le droit de mutation se calcule sur la <em>base d'imposition</em> : le plus élevé du prix payé, du prix inscrit à l'acte et de la valeur marchande (la valeur au rôle d'évaluation multipliée par le facteur comparatif de la municipalité). Les tranches de base (0,5 %, 1 %, 1,5 %) sont indexées chaque 1er janvier ; la Ville de Montréal ajoute des tranches plus élevées au-delà de 552 300 $. D'autres municipalités peuvent fixer un taux plus élevé sur la partie du prix qui dépasse 500 000 $ : pour elles, vérifiez la grille de la ville. Certains transferts sont exonérés (entre conjoints, en ligne directe, etc.).</p>
<p>Le crédit d'impôt remboursable pour l'accès à la propriété rembourse, pour une première habitation, les premiers 5 000 $ de droits de mutation et 25 % de l'excédent, jusqu'à 5 875 $, rétroactivement au 1er janvier 2026 ; les conditions d'admissibilité sont celles de Revenu Québec. Le calcul ci-dessus est une estimation, pas un avis.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    bienvenueModule,
    `${RENDU_JS}
var B=K.B;var S=$("src");S.appendChild(document.createTextNode("Tableaux vérifiés le "+jour(B.verifie)+" : "));
B.source.forEach(function(s,i){if(i)S.appendChild(document.createTextNode(" ; "));var a=document.createElement("a");a.href=s[1];a.rel="noopener noreferrer";a.textContent=s[0];S.appendChild(a)});
$("f").onsubmit=function(e){e.preventDefault();var p=num("pr"),v=num("va");
 if(!(p>=0&&p<=1e10)||(isFinite(v)&&!(v>=0&&v<=1e10))){echec("Vérifiez le prix et la valeur marchande.");return}
 var r=K.calcul({prix:p,valeur:isFinite(v)?v:0,ville:$("vi").value,annee:+$("an").value,premiere:$("fh").checked});
 if(!r.ok){echec(r.erreur);return}
 $("err").textContent="";var rows=r.lignes.map(function(l){return [N(l.taux*100,1)+" % de "+M(l.a-l.de)+" ("+M(l.de)+" à "+M(l.a)+")",M(l.montant)]});
 rows.push(["Base d'imposition",M(r.base)],["Taux moyen",N(r.tauxMoyen*100,2)+" %"]);
 if($("fh").checked)rows.push(["Crédit d'impôt, première habitation (estimation)","− "+M(r.credit)],["Coût net après le crédit",M(r.net)]);
 rendre(M(r.droit),"Droits de mutation à payer à la municipalité, "+(r.base>0?"soit "+N(r.tauxMoyen*100,2)+" % de la base.":""),rows)}`,
    { args: `${JSON.stringify(BIENVENUE)}` }
  ),
});

/* ---------- /voiture-electrique ---------- */
const VOITURE = page({
  path: "/voiture-electrique",
  title: "Voiture électrique ou essence : coût au 100 km et par année (tarif D)",
  desc: "Comparez le coût d'une voiture électrique et d'une voiture à essence : coût au 100 km et par année, économie annuelle et années pour amortir le surcoût d'achat, avec le tarif D d'Hydro-Québec.",
  body: `<h1>Voiture électrique ou essence</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="km">Distance parcourue par année (km)</label><input id="km" inputmode="decimal" autocomplete="off" placeholder="15 000">
<div class="row"><div><label for="l">Essence (L/100 km)</label><input id="l" inputmode="decimal" autocomplete="off" placeholder="8,5"></div>
<div><label for="pl">Prix de l'essence ($/L)</label><input id="pl" inputmode="decimal" autocomplete="off" placeholder="1,75"></div></div>
<div class="row"><div><label for="k">Électrique (kWh/100 km)</label><input id="k" inputmode="decimal" autocomplete="off" placeholder="18"></div>
<div><label for="c">Prix de l'électricité (¢/kWh)</label><input id="c" inputmode="decimal" autocomplete="off" value="${String(TARIF_D.tranche1).replace(".", ",")}"></div></div>
<label><input type="checkbox" id="tx" checked style="width:auto"> Ajouter la TPS et la TVQ au prix de l'électricité</label>
<label for="sc">Surcoût d'achat de l'électrique ($), facultatif</label><input id="sc" inputmode="decimal" autocomplete="off" value="0">
<button class="go" type="submit">Comparer</button></form>
${SORTIE_HTML}
${OK_RE}
<h2>À savoir</h2>
<p>Le prix de l'électricité est prérempli avec la première tranche du tarif D d'Hydro-Québec (jusqu'à 40 kWh par jour), sans les frais d'accès au réseau, qui sont fixes : une recharge à la maison s'ajoute à une consommation déjà là, mais la deuxième tranche (${String(TARIF_D.tranche2).replace(".", ",")} ¢) s'applique si la maison consomme beaucoup. Une borne publique coûte généralement plus cher : entrez son prix. Les consommations (L/100 km et kWh/100 km) se trouvent sur l'étiquette ÉnerGuide ou dans l'ordinateur de bord ; elles varient avec la vitesse, la température et la charge, et l'hiver québécois augmente celle de l'électrique. Assurance, entretien, immatriculation et valeur de revente ne sont pas comptés.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    voitureModule,
    `${RENDU_JS}
var D=${JSON.stringify(TARIF_D)};var S=$("src");S.appendChild(document.createTextNode("Tarif D en vigueur le "+jour(D.entreEnVigueur)+", vérifié le "+jour(D.verifie)+" : "));
var a=document.createElement("a");a.href=D.source[1];a.rel="noopener noreferrer";a.textContent=D.source[0];S.appendChild(a);
$("f").onsubmit=function(e){e.preventDefault();var km=num("km"),l=num("l"),pl=num("pl"),k=num("k"),c=num("c"),sc=num("sc");if(!isFinite(sc))sc=0;
 if(!(km>=0&&km<=1e6)||!(l>0&&l<=100)||!(pl>=0&&pl<=20)||!(k>0&&k<=200)||!(c>=0&&c<=1000)||!(sc>=0&&sc<=1e7)){echec("Vérifiez la distance, les consommations, les prix et le surcoût.");return}
 $("err").textContent="";var r=K.calcul({km:km,l100:l,prixL:pl,kwh100:k,cents:c,taxes:$("tx").checked,surcout:sc});
 var rows=[["Essence : au 100 km",M(r.ess100)],["Électrique : au 100 km",M(r.el100)],["Essence : par année",M(r.essAn)+" ("+N(r.litresAn,0)+" L)"],["Électrique : par année",M(r.elAn)+" ("+N(r.kwhAn,0)+" kWh)"],["L'électrique coûte",N(r.ratio*100,0)+" % du coût de l'essence"]];
 if(sc>0)rows.push(["Surcoût d'achat de l'électrique",M(sc)],["Années pour l'amortir",r.annees===null?"jamais à ce rythme":N(r.annees,1)+" an"+(r.annees>=2?"s":"")]);
 rendre(r.economie>=0?M(r.economie)+" d'économie par année":M(-r.economie)+" de plus par année avec l'électrique",r.economie>=0?"En roulant à l'électricité plutôt qu'à l'essence, soit "+M(r.economie100)+" de moins aux 100 km.":"L'électrique coûte plus cher à faire rouler avec ces prix.",rows)}`
  ),
});

/* ---------- /frais-de-garde ---------- */
const GARDE_PAGE = page({
  path: "/frais-de-garde",
  title: "Frais de garde : crédit d'impôt du Québec et tarif d'un CPE",
  desc: "Crédit d'impôt remboursable du Québec pour frais de garde d'enfants selon le revenu familial, comparé au tarif réduit d'un CPE ou d'une garderie subventionnée. Estimation, aucune donnée n'est envoyée.",
  body: `<h1>Frais de garde : crédit d'impôt ou CPE</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="rv">Revenu familial ($ par année, avant impôt)</label><input id="rv" inputmode="decimal" autocomplete="off" placeholder="85 000">
<div class="row"><div><label for="n1">Enfants de moins de 7 ans</label><input id="n1" inputmode="numeric" autocomplete="off" value="1"></div>
<div><label for="n2">Autres enfants admissibles (7 à 13 ans)</label><input id="n2" inputmode="numeric" autocomplete="off" value="0"></div></div>
<label for="fr">Frais de garde payés par année dans un service non subventionné ($)</label><input id="fr" inputmode="decimal" autocomplete="off" placeholder="9 000">
<label for="jo">Jours de service par année au CPE (ou en garderie subventionnée)</label><input id="jo" inputmode="numeric" autocomplete="off" value="260">
<button class="go" type="submit">Comparer</button></form>
${SORTIE_HTML}
${OK_RE}
<h2>À savoir</h2>
<p>Le crédit d'impôt remboursable du Québec pour frais de garde couvre un pourcentage (de 67 % à 78 %, selon le revenu familial) des frais payés à un service de garde non subventionné, jusqu'à un plafond par enfant (<span id="pl"></span>). La contribution réduite d'un CPE ou d'une garderie subventionnée n'est pas admissible : c'est le tarif quotidien qui s'applique, sans crédit. Depuis l'année d'imposition 2026, l'enfant doit avoir moins de 14 ans (16 ans avant). Le crédit réel dépend d'autres éléments (frais admissibles, nombre de jours, versements anticipés, déduction fédérale pour frais de garde, non calculée ici) : voir Revenu Québec. Le revenu familial ici est celui du barème de Revenu Québec.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    gardeModule,
    `${RENDU_JS}
var G=K.G;$("pl").textContent=M(G.plafonds.moins7)+" pour un enfant de moins de 7 ans, "+M(G.plafonds.autre)+" pour un autre enfant";
var S=$("src");S.appendChild(document.createTextNode("Barème "+G.annee+", vérifié le "+jour(G.verifie)+" : "));
G.source.forEach(function(s,i){if(i)S.appendChild(document.createTextNode(" ; "));var a=document.createElement("a");a.href=s[1];a.rel="noopener noreferrer";a.textContent=s[0];S.appendChild(a)});
$("f").onsubmit=function(e){e.preventDefault();var rv=num("rv"),a=num("n1"),b=num("n2"),fr=num("fr"),jo=num("jo");
 if(!(rv>=0&&rv<=1e8)||!(a>=0&&a<=20&&Math.floor(a)===a)||!(b>=0&&b<=20&&Math.floor(b)===b)||a+b<1||!(fr>=0&&fr<=1e6)||!(jo>=1&&jo<=366)){echec("Vérifiez le revenu, le nombre d'enfants (au moins un), les frais et les jours.");return}
 $("err").textContent="";var r=K.comparer({revenu:rv,moins7:a,autres:b,frais:fr,jours:jo}),c=r.credit;
 var rows=[["Taux du crédit pour ce revenu",N(c.taux*100,0)+" %"],["Frais retenus (plafond "+M(c.plafond)+")",M(c.admis)],["Crédit d'impôt du Québec",M(c.credit)],["Coût net en service non subventionné",M(c.net)+" par année ; "+M(c.net/12)+" par mois"],["Tarif d'un CPE ("+N(G.cpe.tarifJour)+" $ par jour × "+jo+" jours × "+(a+b)+" enfant"+(a+b>1?"s":"")+")",M(r.cpe.annuel)+" par année ; "+M(r.cpe.mensuel)+" par mois"]];
 rendre(r.ecart>0?"Le CPE coûte "+M(r.ecart)+" de moins par année":r.ecart<0?"Le service non subventionné coûte "+M(-r.ecart)+" de moins par année":"Même coût",r.ecart>0?"Même après le crédit d'impôt, le service non subventionné revient plus cher que la contribution réduite.":"Après le crédit d'impôt, le service non subventionné revient moins cher que la contribution réduite.",rows)}`,
    { args: `${JSON.stringify(GARDE)}` }
  ),
});

/* ---------- /celi ---------- */
const CELI_PAGE = page({
  path: "/celi",
  title: "Droits de cotisation au CELI et au CELIAPP",
  desc: "Calculez vos droits de cotisation au CELI selon votre année de naissance, votre arrivée au Canada et vos cotisations passées, et ce qu'il reste au CELIAPP. Estimation, aucune donnée n'est envoyée.",
  body: `<h1>CELI et CELIAPP : vos droits de cotisation</h1>${NOTE_LOCAL}
<form class="card" id="f-celi" data-live novalidate><h2>CELI</h2>
<div class="row"><div><label for="na">Année de naissance</label><input id="na" inputmode="numeric" autocomplete="off" placeholder="1990"></div>
<div><label for="ar">Année d'arrivée au Canada (facultatif)</label><input id="ar" inputmode="numeric" autocomplete="off" placeholder="2015"></div></div>
<div class="row"><div><label for="co">Total cotisé à vie ($), cette année comprise</label><input id="co" inputmode="decimal" autocomplete="off" value="0"></div>
<div><label for="ra">Total retiré avant cette année ($)</label><input id="ra" inputmode="decimal" autocomplete="off" value="0"></div></div>
<div class="row"><div><label for="rc">Retiré cette année ($)</label><input id="rc" inputmode="decimal" autocomplete="off" value="0"></div>
<div><label for="an">Année du calcul</label><input id="an" inputmode="numeric" autocomplete="off" value="${CELI.annee}"></div></div>
<button class="go" type="submit">Calculer</button>
<div id="o1" aria-live="polite"></div></form>
<form class="card" id="f-celiapp" data-live novalidate><h2>CELIAPP (première propriété)</h2>
<div class="row"><div><label for="oa">Année d'ouverture du premier CELIAPP</label><input id="oa" inputmode="numeric" autocomplete="off" placeholder="2024"></div>
<div><label for="cc">Total cotisé ou transféré ($), cette année comprise</label><input id="cc" inputmode="decimal" autocomplete="off" value="0"></div></div>
<label for="aa">Année du calcul</label><input id="aa" inputmode="numeric" autocomplete="off" value="${CELI.annee}">
<button class="go" type="submit">Calculer</button>
<div id="o2" aria-live="polite"></div></form>
${OK_RE}
<h2>À savoir</h2>
<p>CELI : les droits s'accumulent à partir de l'année où l'on atteint 18 ans ou, si c'est plus tard, de l'année où l'on devient résident du Canada, sans remonter avant 2009. Les retraits sont remis dans les droits le 1er janvier de l'année suivante : retirer cette année ne libère rien avant. Cotiser au-delà des droits est pénalisé (1 % par mois). Vos droits exacts sont dans Mon dossier de l'ARC, que seule l'ARC tient à jour ; ce calcul en donne une estimation.</p>
<p>CELIAPP : ${milliers(CELI.celiapp.annuel)} $ de droits par année à partir de l'ouverture du compte, plus un report des droits inutilisés d'au plus ${milliers(CELI.celiapp.report)} $, et un plafond à vie de ${milliers(CELI.celiapp.vie)} $. Sans l'historique année par année, l'outil suppose que les cotisations ont été faites le plus tôt possible : c'est l'estimation la plus prudente.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    celiModule,
    `${RENDU_JS}
var C=K.C;var S=$("src");S.appendChild(document.createTextNode("Plafonds vérifiés le "+jour(C.verifie)+" : "));
C.source.forEach(function(s,i){if(i)S.appendChild(document.createTextNode(" ; "));var a=document.createElement("a");a.href=s[1];a.rel="noopener noreferrer";a.textContent=s[0];S.appendChild(a)});
function ligne(a,b){var p=document.createElement("p");var s=document.createElement("strong");s.textContent=a;p.appendChild(s);p.appendChild(document.createTextNode(" "+b));return p}
function une(id,f){var o=$(id);o.textContent="";f(o)}
function celi(){var na=num("na"),ar=num("ar"),co=num("co"),ra=num("ra"),rc=num("rc"),an=num("an");$("err").textContent="";
 if(!isFinite(na)||!isFinite(co)||!isFinite(ra)||!isFinite(rc)||!isFinite(an)){une("o1",function(){});return}
 if(!(na>=1900&&na<=an&&Math.floor(na)===na)||(isFinite(ar)&&!(ar>=1900&&ar<=an))||co<0||ra<0||rc<0||an<2009||an>2200){une("o1",function(o){o.appendChild(ligne("Vérifiez","l'année de naissance, l'année d'arrivée et les montants."))});return}
 var r=K.droits({naissance:na,arrivee:isFinite(ar)?ar:0,annee:an,cotise:co,retraitsAvant:ra,retraitsCetteAnnee:rc});
 une("o1",function(o){if(!r.ok){o.appendChild(ligne("Impossible :",r.erreur));return}
  o.appendChild(ligne(r.disponibles>=0?"Droits disponibles : "+M(r.disponibles):"Excédent : "+M(-r.disponibles),r.disponibles>=0?"("+M(r.cumul)+" de droits cumulés depuis "+r.debut+", moins "+M(co)+" cotisés, plus "+M(ra)+" retirés avant cette année.)":"Cotisations au-delà des droits : l'ARC impose 1 % par mois sur l'excédent."));
  o.appendChild(ligne("Plafond de "+an+" :",M(r.plafondAnnee)));
  if(rc>0)o.appendChild(ligne("Au 1er janvier prochain :",M(r.auPremierJanvier)+" (les "+M(rc)+" retirés cette année y sont remis, avant le nouveau plafond)."));
  var d=document.createElement("details"),s=document.createElement("summary"),t=document.createElement("p");s.textContent="Plafonds année par année depuis "+r.debut;t.textContent=r.lignes.map(function(l){return l.annee+" : "+M(l.plafond)}).join(" ; ");d.appendChild(s);d.appendChild(t);o.appendChild(d)})}
function celiapp(){var oa=num("oa"),cc=num("cc"),aa=num("aa");$("err").textContent="";
 if(!isFinite(oa)||!isFinite(cc)||!isFinite(aa)){une("o2",function(){});return}
 if(!(oa>=2000&&oa<=aa&&Math.floor(oa)===oa)||cc<0||aa>2200){une("o2",function(o){o.appendChild(ligne("Vérifiez","l'année d'ouverture et les montants."))});return}
 var r=K.celiapp({ouverture:oa,annee:aa,cotise:cc});
 une("o2",function(o){if(!r.ok){o.appendChild(ligne("Impossible :",r.erreur));return}
  o.appendChild(ligne("Droits disponibles cette année : "+M(r.disponibles),"(droits de "+aa+" : "+M(r.droitsAnnee)+"; il reste "+M(r.restantVie)+" avant le plafond à vie.)"));
  if(r.excedent>0)o.appendChild(ligne("Attention :",M(r.excedent)+" de cotisations dépassent les droits estimés."))})}
["na","ar","co","ra","rc","an"].forEach(function(k){$(k).oninput=celi;$(k).onchange=celi});["oa","cc","aa"].forEach(function(k){$(k).oninput=celiapp;$(k).onchange=celiapp});
$("f-celi").onsubmit=function(e){e.preventDefault();celi()};$("f-celiapp").onsubmit=function(e){e.preventDefault();celiapp()};celi();celiapp()`,
    { args: `${JSON.stringify(CELI)}` }
  ),
});

/* ---------- /partage-facture ---------- */
const PARTAGE = page({
  path: "/partage-facture",
  title: "Partage de facture : qui doit combien à qui, avec le moins de virements",
  desc: "Partagez une dépense entre amis, en voyage ou en colocation : le nombre minimal de virements pour que tout le monde soit quitte. Les noms et les montants ne quittent pas votre appareil.",
  body: `<h1>Partage de facture</h1>
<p class="mut">Les noms et les montants restent sur votre appareil : rien n'est envoyé, gardé ni journalisé, et il n'y a aucun traceur. Pour cette raison, cet outil n'a pas de version par adresse : il exige JavaScript.</p>
<noscript><p class="card"><strong>JavaScript est désactivé :</strong> ce calcul se fait dans votre navigateur, pour que rien ne soit envoyé au serveur.</p></noscript>
<form class="card" id="f" novalidate>
<p>Inscrivez ce que chacun a payé. Une part de 1 = une part égale ; mettez 0,5 pour une demi-part (un enfant) ou 2 pour deux parts.</p>
<table><thead><tr><th>Nom</th><th>A payé ($)</th><th>Parts</th><th></th></tr></thead><tbody id="g"></tbody></table>
<button type="button" class="go" id="add" style="background:var(--card);color:var(--fg);border:1px solid var(--bd)">Ajouter une personne</button>
<button class="go" type="submit">Calculer</button></form>
<div class="card" id="out" aria-live="polite" hidden><p class="big" id="v"></p><p id="c"></p><table><tbody id="t"></tbody></table></div>
${OK_RE}
<h2>À savoir</h2>
<p>Le total payé est réparti selon les parts, au sou près (le reste de la division est attribué aux plus grandes fractions). Chacun a un solde : positif, on lui doit ; négatif, il doit. Le programme cherche la façon de régler tous les soldes avec le plus petit nombre de virements (jusqu'à 16 personnes), ce qui est parfois moins que la méthode « le plus endetté paie le plus à recevoir ».</p>`,
  script: withK(
    partageModule,
    `${RENDU_JS}
var G=$("g"),n=0;
function ligne(nom,paye,parts){n++;var tr=document.createElement("tr");
 [["text",nom,"Nom","16"],["text",paye,"Montant payé","decimal"],["text",parts,"Parts","decimal"]].forEach(function(c){var td=document.createElement("td"),i=document.createElement("input");
  i.type="text";i.value=c[1];i.setAttribute("aria-label",c[2]+" de la personne "+n);if(c[3]==="decimal")i.inputMode="decimal";i.autocomplete="off";i.style.minWidth="4rem";td.appendChild(i);tr.appendChild(td)});
 var td=document.createElement("td"),b=document.createElement("button");b.type="button";b.textContent="Retirer";b.onclick=function(){if(G.children.length>2)G.removeChild(tr)};td.appendChild(b);tr.appendChild(td);G.appendChild(tr)}
ligne("Alex","","1");ligne("Sam","","1");ligne("Camille","","1");
$("add").onclick=function(){if(G.children.length<K.MAX)ligne("","","1")};
function nb(s){s=s.trim().replace(/[\\s\\u00a0$]/g,"").replace(",",".");return s===""?0:Number(s)}
$("f").onsubmit=function(e){e.preventDefault();var P=[].map.call(G.children,function(tr,i){var c=tr.querySelectorAll("input");return {nom:c[0].value.trim()||"Personne "+(i+1),paye:nb(c[1].value),poids:c[2].value.trim()===""?1:nb(c[2].value)}});
 if(P.some(function(p){return !isFinite(p.paye)||p.paye<0||p.paye>1e9||!isFinite(p.poids)})){echec("Vérifiez les montants et les parts : des nombres positifs.");return}
 var r=K.calculer(P);if(!r.ok){echec(r.erreur);return}
 $("err").textContent="";var rows=[];
 P.forEach(function(p,i){rows.push([p.nom,"a payé "+M(r.paye[i]/100)+", sa part est de "+M(r.dues[i]/100)+" : "+(r.solde[i]>0?"on lui doit "+M(r.solde[i]/100):r.solde[i]<0?"il doit "+M(-r.solde[i]/100):"quitte")])});
 r.virements.forEach(function(v){rows.push(["Virement",P[v.de].nom+" → "+P[v.a].nom+" : "+M(v.cents/100)])});
 rendre(r.virements.length?r.virements.length+" virement"+(r.virements.length>1?"s":"")+" pour tout régler":"Tout le monde est déjà quitte","Total des dépenses : "+M(r.totalCents/100)+".",rows)}`
  ),
});

/* ---------- /calcul-de-dates ---------- */
const DATES = page({
  path: "/calcul-de-dates",
  title: "Calcul de dates : âge exact, jours entre deux dates, date plus ou moins N jours",
  desc: "Calculez un âge exact en années, mois et jours, le nombre de jours entre deux dates, ou une date plus ou moins un nombre de jours, de semaines, de mois ou d'années. Aucune donnée n'est envoyée.",
  body: `<h1>Calcul de dates</h1>${NOTE_LOCAL}
<form class="card" id="f-age" data-live novalidate><h2>Âge exact</h2>
<div class="row"><div><label for="nn">Date de naissance</label><input id="nn" type="date"></div><div><label for="au">Au (par défaut aujourd'hui)</label><input id="au" type="date"></div></div>
<p class="big" id="r1" aria-live="polite"></p><p id="d1"></p></form>
<form class="card" id="f-entre" data-live novalidate><h2>Jours entre deux dates</h2>
<div class="row"><div><label for="e1">De</label><input id="e1" type="date"></div><div><label for="e2">À</label><input id="e2" type="date"></div></div>
<p class="big" id="r2" aria-live="polite"></p><p id="d2"></p></form>
<form class="card" id="f-plus" data-live novalidate><h2>Date plus ou moins</h2>
<div class="row"><div><label for="p0">À partir du</label><input id="p0" type="date"></div><div><label for="pn">Nombre (négatif pour reculer)</label><input id="pn" inputmode="numeric" autocomplete="off" value="90"></div></div>
<label for="pu">Unité</label><select id="pu"><option value="jours">jours</option><option value="semaines">semaines</option><option value="mois">mois</option><option value="ans">années</option></select>
<p class="big" id="r3" aria-live="polite"></p><p id="d3"></p></form>
${OK_RE}
<h2>À savoir</h2>
<p>Les dates sont comptées au calendrier grégorien, sans heure ni fuseau horaire. Un mois ajouté à un 31 donne la fin du mois suivant s'il est plus court (31 janvier + 1 mois = 28 février, ou 29 les années bissextiles) ; les personnes nées un 29 février ont leur anniversaire le 28 février les années non bissextiles. Pour compter seulement les jours de travail, voir <a href="/jours-ouvrables">les jours ouvrables</a>.</p>`,
  script: withK(
    datesModule,
    `var fd=function(s){return new Date(s+"T00:00:00Z").toLocaleDateString("fr-CA",{timeZone:"UTC",weekday:"long",day:"numeric",month:"long",year:"numeric"})};
var N=function(x){return x.toLocaleString("fr-CA")};var pl=function(n,u,p){return n+" "+(n>1?(p||u+"s"):u)};
var t0=new Date(),auj=t0.getFullYear()+"-"+String(t0.getMonth()+1).padStart(2,"0")+"-"+String(t0.getDate()).padStart(2,"0");
if(!$("au").value)$("au").value=auj;if(!$("p0").value)$("p0").value=auj;
function up(){var a,b,r;$("err").textContent="";
 a=$("nn").value;b=$("au").value;r=a&&b?K.age(a,b):null;
 $("r1").textContent=r&&r.ok?pl(r.ans,"an")+(r.mois?", "+pl(r.mois,"mois","mois"):"")+(r.jours?" et "+pl(r.jours,"jour"):""):"";
 $("d1").textContent=r?(r.ok?"Soit "+N(r.totalJours)+" jours ("+N(r.semaines)+" semaines). Né"+" un "+r.nee+". Prochain anniversaire : "+fd(r.prochain)+" ("+(r.joursAvant===0?"aujourd'hui":"dans "+pl(r.joursAvant,"jour"))+"), "+r.ageProchain+" ans.":r.erreur):"";
 a=$("e1").value;b=$("e2").value;r=a&&b?K.entre(a,b):null;
 $("r2").textContent=r&&r.ok?pl(r.jours,"jour"):"";
 $("d2").textContent=r?(r.ok?"Soit "+pl(r.semaines,"semaine")+(r.resteJours?" et "+pl(r.resteJours,"jour"):"")+", ou "+(r.ans?pl(r.ans,"an")+", ":"")+pl(r.mois,"mois","mois")+" et "+pl(r.joursEcart,"jour")+". Du "+fd(r.debut)+" au "+fd(r.fin)+(r.inverse?" (les dates étaient dans l'ordre inverse).":"."):r.erreur):"";
 a=$("p0").value;var n=num("pn");r=a&&isFinite(n)&&Math.floor(n)===n&&Math.abs(n)<=1e6?K.ajouter(a,n,$("pu").value):null;
 $("r3").textContent=r&&r.ok?fd(r.date):"";$("d3").textContent=r?(r.ok?"":r.erreur):""}
["nn","au","e1","e2","p0","pn","pu"].forEach(function(k){$(k).oninput=up;$(k).onchange=up});up()`
  ),
});

/* ======================= Lot 2 : six outils de plus ======================= */
/* ---------- /loyer ---------- */
const LOYER = page({
  path: "/loyer",
  title: "Augmentation de loyer au Québec : le calcul du TAL (2026)",
  desc: "Estimez l'augmentation de loyer selon la méthode du Tribunal administratif du logement : pourcentage de base, services aux aînés, hausses de taxes et d'assurances, dépenses d'immobilisation. Aucune donnée n'est envoyée.",
  body: `<h1>Augmentation de loyer (calcul du TAL)</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="lo">Loyer mensuel actuel ($)</label><input id="lo" inputmode="decimal" autocomplete="off" placeholder="950">
<label for="bl">Le bail renouvelé commence</label><select id="bl">${optionsHtml(TAL.periodes.map((p) => [String(p.annee), `entre le ${p.debut.slice(8)} ${["", "janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"][+p.debut.slice(5, 7)]} ${p.debut.slice(0, 4)} et le ${+p.fin.slice(8)} ${["", "janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"][+p.fin.slice(5, 7)]} ${p.fin.slice(0, 4)} (base ${String(p.base * 100).replace(".", ",")} %)`]), String(TAL.annee))}</select>
<label for="sv">Part du loyer qui paie des services rattachés à la personne (aînés : repas, soins), $ par mois</label><input id="sv" inputmode="decimal" autocomplete="off" value="0">
<div class="row"><div><label for="ta">Taxes foncières de l'immeuble, année précédente ($)</label><input id="ta" inputmode="decimal" autocomplete="off" value="0"></div>
<div><label for="tb">Taxes foncières, cette année ($)</label><input id="tb" inputmode="decimal" autocomplete="off" value="0"></div></div>
<div class="row"><div><label for="aa">Assurances de l'immeuble, année précédente ($)</label><input id="aa" inputmode="decimal" autocomplete="off" value="0"></div>
<div><label for="ab">Assurances, cette année ($)</label><input id="ab" inputmode="decimal" autocomplete="off" value="0"></div></div>
<label for="im">Dépenses d'immobilisation (travaux majeurs), coût total ($)</label><input id="im" inputmode="decimal" autocomplete="off" value="0">
<label for="nl">Nombre de logements de l'immeuble</label><input id="nl" inputmode="numeric" autocomplete="off" value="1">
<button class="go" type="submit">Calculer</button></form>
${SORTIE_HTML}
${OK_RE}
<h2>À savoir</h2>
<p>Ce sont les critères que le Tribunal applique quand le locateur lui demande de fixer le loyer ; locateur et locataire sont libres de s'entendre sur autre chose. Pour un avis de modification de bail donné à compter du 1er janvier 2026 : le loyer est indexé selon l'indice des prix à la consommation du Québec (moyenne sur trois ans) ; la partie du loyer qui paie des services rattachés à la personne même du locataire (aînés) l'est selon un indicateur de coût des soins de santé ; un ajustement s'ajoute si la hausse des taxes ou des assurances dépasse le pourcentage de base ; les dépenses d'immobilisation comptent pour 5 % par année. Les ajustements sont ici répartis par logement et par mois : c'est une estimation, pas le calcul officiel. Pour une demande réelle, utilisez l'outil du TAL. Les avis donnés avant le 1er janvier 2026 relèvent de l'ancienne méthode, non reprise ici.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    loyerModule,
    `${RENDU_JS}
var T=K.T;var S=$("src");S.appendChild(document.createTextNode("Pourcentages vérifiés le "+jour(T.verifie)+" : "));
T.source.forEach(function(s){var a=document.createElement("a");a.href=s[1];a.rel="noopener noreferrer";a.textContent=s[0];S.appendChild(a)});
function nb(id){var v=num(id);return isFinite(v)?v:0}
$("f").onsubmit=function(e){e.preventDefault();var lo=num("lo"),nl=num("nl");
 if(!(lo>0&&lo<=1e6)||!(nl>=1&&nl<=10000&&Math.floor(nl)===nl)||[nb("sv"),nb("ta"),nb("tb"),nb("aa"),nb("ab"),nb("im")].some(function(x){return x<0||x>1e10})){echec("Vérifiez le loyer, le nombre de logements et les montants (positifs).");return}
 var r=K.calcul({loyer:lo,annee:+$("bl").value,services:nb("sv"),taxesAvant:nb("ta"),taxesApres:nb("tb"),assurAvant:nb("aa"),assurApres:nb("ab"),immo:nb("im"),logements:nl});
 if(!r.ok){echec(r.erreur);return}
 $("err").textContent="";var rows=[["Pourcentage de base ("+N(r.pourcentageBase*100,1)+" %) sur le loyer",M(r.base)]];
 if(r.services>0)rows.push(["Services rattachés à la personne ("+N(r.periode.services*100,1)+" %)",M(r.services)]);
 if(r.taxes>0)rows.push(["Taxes : part de la hausse au-delà de la base",M(r.taxes)]);if(r.assurances>0)rows.push(["Assurances : part de la hausse au-delà de la base",M(r.assurances)]);
 if(r.immobilisation>0)rows.push(["Dépenses d'immobilisation ("+N(r.periode.immobilisation*100,0)+" %, par logement)",M(r.immobilisation)]);
 rows.push(["Augmentation mensuelle",M(r.total)],["Nouveau loyer mensuel",M(r.nouveau)]);
 rendre(M(r.nouveau)+" par mois","Augmentation de "+M(r.total)+" par mois, soit "+N(r.pourcentage*100,1)+" % (estimation).",rows)}`,
    { args: `${JSON.stringify(TAL)}` }
  ),
});

/* ---------- /rqap ---------- */
const RQAP_PAGE = page({
  path: "/rqap",
  title: "RQAP : semaines et prestations d'assurance parentale (régime de base ou particulier)",
  desc: "Estimez vos prestations du Régime québécois d'assurance parentale : semaines et montant hebdomadaire selon le revenu, le régime de base ou particulier, maternité ou paternité. Aucune donnée n'est envoyée.",
  body: `<h1>RQAP : semaines et prestations</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="rv">Revenu annuel assurable ($)</label><input id="rv" inputmode="decimal" autocomplete="off" placeholder="65 000">
<label for="rg">Régime</label><select id="rg">${optionsHtml(Object.keys(RQAP.regimes).map((k) => [k, RQAP.regimes[k].nom]))}</select>
<label for="pa">Vous êtes</label><select id="pa"><option value="naissance">le parent qui a donné naissance (maternité)</option><option value="autre">l'autre parent (paternité)</option></select>
<label for="pt">Semaines parentales partageables que vous prenez (facultatif : toutes par défaut)</label><input id="pt" inputmode="numeric" autocomplete="off" placeholder="toutes">
<button class="go" type="submit">Calculer</button></form>
${SORTIE_HTML}
${OK_RE}
<h2>À savoir</h2>
<p>Le revenu hebdomadaire moyen est le revenu assurable de la période de référence divisé par 52 (le maximum assurable est de ${milliers(RQAP.maximum)} $ en ${RQAP.annee}) ; la prestation est un pourcentage de ce revenu : plus de semaines à un pourcentage plus bas avec le régime de base, moins de semaines à un pourcentage plus élevé avec le régime particulier. Les semaines parentales se partagent entre les parents. Des semaines additionnelles (par exemple ${RQAP.regimes.base.additionnelles[0]} semaines en régime de base si chaque parent a pris au moins ${RQAP.regimes.base.seuilAdditionnel} semaines parentales), les naissances multiples, les parents seuls, la majoration pour faible revenu et l'adoption ne sont pas calculées ici. Pour le montant exact : le simulateur du RQAP.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    rqapModule,
    `${RENDU_JS}
var R=K.R;var S=$("src");S.appendChild(document.createTextNode("Régimes vérifiés le "+jour(R.verifie)+" : "));
R.source.forEach(function(s,i){if(i)S.appendChild(document.createTextNode(" ; "));var a=document.createElement("a");a.href=s[1];a.rel="noopener noreferrer";a.textContent=s[0];S.appendChild(a)});
$("f").onsubmit=function(e){e.preventDefault();var rv=num("rv"),pt=num("pt");
 if(!(rv>=2000&&rv<=1e8)||(isFinite(pt)&&!(pt>=0&&pt<=32&&Math.floor(pt)===pt))){echec("Vérifiez le revenu (au moins 2 000 $, le seuil d'admissibilité) et les semaines parentales (entier).");return}
 var r=K.calcul({revenu:rv,regime:$("rg").value,parent:$("pa").value,parentales:isFinite(pt)?pt:undefined});
 if(!r.ok){echec(r.erreur);return}
 $("err").textContent="";var rows=r.lignes.map(function(l){return [l.nom+" : "+l.semaines+" semaine"+(l.semaines>1?"s":"")+" à "+N(l.pourcentage*100,0)+" %",M(l.hebdo)+" par semaine ; "+M(l.total)]});
 rows.push(["Revenu hebdomadaire moyen"+(r.plafonne?" (plafonné au maximum assurable)":""),M(r.hebdoMoyen)],["Cotisation annuelle du salarié ("+N(R.cotisation.salarie*100,3)+" %)",M(r.cotisation)]);
 rendre(M(r.total)+" en "+r.semaines+" semaines","Prestations brutes estimées, "+r.regime.nom+".",rows)}`,
    { args: `${JSON.stringify(RQAP)}` }
  ),
});

/* ---------- /assurance-emploi ---------- */
const AE_PAGE = page({
  path: "/assurance-emploi",
  title: "Assurance-emploi : prestation hebdomadaire et maximum assurable",
  desc: "Estimez votre prestation hebdomadaire d'assurance-emploi (55 % de la rémunération hebdomadaire moyenne assurable) et voyez le maximum assurable. Aucune donnée n'est envoyée.",
  body: `<h1>Assurance-emploi : prestation hebdomadaire</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="rm">Rémunération assurable moyenne ($)</label><input id="rm" inputmode="decimal" autocomplete="off" placeholder="55 000">
<label for="pe">Ce montant est</label><select id="pe"><option value="annuel">annuel</option><option value="hebdomadaire">hebdomadaire</option></select>
<button class="go" type="submit">Calculer</button></form>
${SORTIE_HTML}
${OK_RE}
<h2>À savoir</h2>
<p>Le taux de base est de 55 % de la rémunération hebdomadaire moyenne assurable, jusqu'à un maximum de ${milliers(AE.maximumHebdo)} $ par semaine (le maximum de la rémunération annuelle assurable est de ${milliers(AE.maximumAssurable)} $ en ${AE.annee}). Service Canada calcule la moyenne sur les meilleures semaines des 52 dernières (de 14 à 22 semaines selon le taux de chômage de la région) : si votre revenu a varié, entrez cette moyenne en hebdomadaire. Le nombre de semaines (de 14 à 45) dépend de la région et des heures accumulées ; le supplément familial pour les faibles revenus et l'impôt retenu ne sont pas calculés ici. Au Québec, les prestations de maternité, de paternité et parentales relèvent du <a href="/rqap">RQAP</a>.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    aeModule,
    `${RENDU_JS}
var A=K.A;var S=$("src");S.appendChild(document.createTextNode("Taux et maximum vérifiés le "+jour(A.verifie)+" : "));
A.source.forEach(function(s){var a=document.createElement("a");a.href=s[1];a.rel="noopener noreferrer";a.textContent=s[0];S.appendChild(a)});
$("f").onsubmit=function(e){e.preventDefault();var v=num("rm");
 if(!(v>=0&&v<=1e8)){echec("Vérifiez le montant.");return}
 var r=K.calcul({remuneration:v,periode:$("pe").value});$("err").textContent="";
 rendre(M(r.prestation)+" par semaine","Prestation de base estimée, avant impôt : "+M(r.annuel)+" pour 52 semaines de versement.",[["Rémunération hebdomadaire moyenne",M(r.moyenne)],["Rémunération assurable (maximum "+M(A.maximumAssurable/52)+")",M(r.assurable)+(r.plafonne?" : plafonnée":"")],["Taux de prestation",N(A.taux*100,0)+" %"],["Prestation maximale",M(A.maximumHebdo)+" par semaine"]])}`,
    { args: `${JSON.stringify(AE)}` }
  ),
});

/* ---------- /allocations-enfants ---------- */
const ENFANTS_PAGE = page({
  path: "/allocations-enfants",
  title: "Allocations pour enfants : ACE (fédérale) et Allocation famille (Québec)",
  desc: "Estimez l'Allocation canadienne pour enfants (ACE) selon le revenu familial net et l'âge des enfants, et l'Allocation famille du Québec selon le revenu, le nombre d'enfants et la situation familiale.",
  body: `<h1>Allocations pour enfants</h1>${NOTE_LOCAL}
<form class="card" id="f-ace" data-live novalidate><h2>Allocation canadienne pour enfants (ACE)</h2>
<label for="rf">Revenu familial net rajusté de ${ENFANTS.anneeBase} ($)</label><input id="rf" inputmode="decimal" autocomplete="off" placeholder="75 000">
<div class="row"><div><label for="m6">Enfants de moins de 6 ans</label><input id="m6" inputmode="numeric" autocomplete="off" value="1"></div><div><label for="m7">Enfants de 6 à 17 ans</label><input id="m7" inputmode="numeric" autocomplete="off" value="0"></div></div>
<p class="big" id="r1" aria-live="polite"></p><p id="d1"></p></form>
<form class="card" id="f-af" data-live novalidate><h2>Allocation famille (Québec)</h2>
<label for="rq">Revenu familial de ${ENFANTS.anneeBase}, ligne 275 ($)</label><input id="rq" inputmode="decimal" autocomplete="off" placeholder="75 000">
<label for="cp">Situation</label><select id="cp"><option value="couple">couple</option><option value="monoparentale">famille monoparentale</option></select>
<div class="row"><div><label for="ne">Enfants de moins de 18 ans</label><input id="ne" inputmode="numeric" autocomplete="off" value="1"></div><div><label for="ns">dont de 4 à 16 ans</label><input id="ns" inputmode="numeric" autocomplete="off" value="0"></div><div><label for="nh">dont handicapés</label><input id="nh" inputmode="numeric" autocomplete="off" value="0"></div></div>
<p class="big" id="r2" aria-live="polite"></p><p id="d2"></p></form>
${OK_RE}
<h2>À savoir</h2>
<p>Montants pour la période de versement de ${ENFANTS.periode}, calculés d'après le revenu de ${ENFANTS.anneeBase} ; ils sont recalculés chaque juillet. L'ACE n'est pas imposable ; elle diminue avec le revenu familial net rajusté, selon le nombre d'enfants. L'Allocation famille est réduite au-delà d'un seuil de revenu (${milliers(ENFANTS.af.seuilCouple)} $ pour un couple, ${milliers(ENFANTS.af.seuilMono)} $ pour une famille monoparentale) sans descendre sous un minimum ; le supplément pour l'achat de fournitures scolaires (${ENFANTS.af.scolaire} $ par enfant de 4 à 16 ans) et le supplément pour enfant handicapé (${ENFANTS.af.handicapMensuel} $ par mois) ne dépendent pas du revenu. La garde partagée, la prestation pour enfants handicapés fédérale et le soutien aux enfants handicapés nécessitant des soins exceptionnels ne sont pas calculés. Estimation : voir l'ARC et Retraite Québec.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    enfantsModule,
    `${RENDU_JS}
var E=K.E;var S=$("src");S.appendChild(document.createTextNode("Montants vérifiés le "+jour(E.verifie)+" : "));
E.source.forEach(function(s,i){if(i)S.appendChild(document.createTextNode(" ; "));var a=document.createElement("a");a.href=s[1];a.rel="noopener noreferrer";a.textContent=s[0];S.appendChild(a)});
function ent(id){var v=num(id);return isFinite(v)&&v>=0&&v<=50&&Math.floor(v)===v?v:NaN}
function up(){var rf=num("rf"),a=ent("m6"),b=ent("m7"),r=null;$("err").textContent="";
 if(isFinite(rf)&&rf>=0&&rf<=1e9&&isFinite(a)&&isFinite(b))r=K.ace({revenu:rf,moins6:a,de6a17:b});
 $("r1").textContent=r&&r.ok?M(r.annuel)+" par année":"";$("d1").textContent=r?(r.ok?"Soit "+M(r.mensuel)+" par mois (maximum "+M(r.maximum)+", réduction de "+M(r.reduction)+").":r.erreur):"";
 var rq=num("rq"),n=ent("ne"),s=ent("ns"),h=ent("nh");r=null;
 if(isFinite(rq)&&rq>=0&&rq<=1e9&&isFinite(n)&&isFinite(s)&&isFinite(h))r=K.af({revenu:rq,famille:$("cp").value,enfants:n,scolaires:s,handicapes:h});
 $("r2").textContent=r&&r.ok?M(r.total)+" par année":"";$("d2").textContent=r?(r.ok?"Dont "+M(r.base)+" d'allocation de base ("+M(r.mensuelBase)+" par mois)"+(r.scolaire?", "+M(r.scolaire)+" de fournitures scolaires":"")+(r.handicap?", "+M(r.handicap)+" pour enfant handicapé":"")+". Minimum atteint à partir de "+M(r.revenuMinimum)+" de revenu.":r.erreur):""}
["rf","m6","m7","rq","cp","ne","ns","nh"].forEach(function(k){$(k).oninput=up;$(k).onchange=up});up()`,
    { args: `${JSON.stringify(ENFANTS)}` }
  ),
});

/* ---------- /remboursement-maison-neuve ---------- */
const MAISON_PAGE = page({
  path: "/remboursement-maison-neuve",
  title: "Remboursement de TPS et de TVQ sur une maison neuve",
  desc: "Estimez les remboursements de TPS (habitation neuve, première habitation) et de TVQ pour une maison neuve au Québec, selon le prix et la valeur marchande. Aucune donnée n'est envoyée.",
  body: `<h1>Remboursement de TPS et de TVQ sur une maison neuve</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="pr">Prix d'achat, taxes non comprises ($)</label><input id="pr" inputmode="decimal" autocomplete="off" placeholder="450 000">
<label for="va">Juste valeur marchande ($), facultatif (par défaut le prix)</label><input id="va" inputmode="decimal" autocomplete="off" placeholder="prix">
<label><input type="checkbox" id="fh" style="width:auto"> Première habitation (remboursement de la TPS pour les acheteurs d'une première habitation)</label>
<button class="go" type="submit">Calculer</button></form>
${SORTIE_HTML}
${OK_RE}
<h2>À savoir</h2>
<p>TPS : le remboursement pour habitations neuves rend ${MAISON.tps.rhn.taux * 100} % de la TPS, jusqu'à ${milliers(MAISON.tps.rhn.maximum)} $, pour une juste valeur marchande d'au plus ${milliers(MAISON.tps.rhn.pleinJusqua)} $, et diminue jusqu'à zéro à ${milliers(MAISON.tps.rhn.nulA)} $. Pour une première habitation, le remboursement rend toute la TPS jusqu'à ${milliers(MAISON.tps.premiere.maximum)} $ pour une valeur d'au plus ${milliers(MAISON.tps.premiere.pleinJusqua)} $, diminuant jusqu'à zéro à ${milliers(MAISON.tps.premiere.nulA)} $. TVQ : un remboursement partiel de ${MAISON.tvq.tauxRemboursement * 100} % de la TVQ, jusqu'à environ ${milliers(MAISON.tvq.maximum)} $, pour une habitation de ${milliers(MAISON.tvq.pleinJusqua)} $ ou moins, qui diminue jusqu'à zéro à ${milliers(MAISON.tvq.nulA)} $ ; elle exige que vous occupiez l'habitation comme résidence principale. Le calcul suppose l'habitation admissible, la décroissance en ligne droite et les deux remboursements non cumulables au-delà de la TPS payée ; il ne remplace pas les formulaires de l'ARC et de Revenu Québec.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    maisonModule,
    `${RENDU_JS}
var Q=K.M;var S=$("src");S.appendChild(document.createTextNode("Règles vérifiées le "+jour(Q.verifie)+" : "));
Q.source.forEach(function(s,i){if(i)S.appendChild(document.createTextNode(" ; "));var a=document.createElement("a");a.href=s[1];a.rel="noopener noreferrer";a.textContent=s[0];S.appendChild(a)});
$("f").onsubmit=function(e){e.preventDefault();var p=num("pr"),v=num("va");
 if(!(p>0&&p<=1e10)||(isFinite(v)&&!(v>=0&&v<=1e10))){echec("Vérifiez le prix et la valeur marchande.");return}
 var r=K.calcul({prix:p,valeur:isFinite(v)?v:0,premiere:$("fh").checked});if(!r.ok){echec(r.erreur);return}
 $("err").textContent="";var rows=[["TPS sur le prix (5 %)",M(r.tps)],["TVQ sur le prix (9,975 %)",M(r.tvq)],["Remboursement pour habitations neuves (TPS)",M(r.rhn)]];
 if($("fh").checked)rows.push(["Remboursement première habitation (TPS)",M(r.premiere)]);
 rows.push(["Remboursement fédéral total",M(r.federal)],["Remboursement partiel de la TVQ",M(r.quebec)],["Taxes nettes à payer",M(r.net)]);
 rendre(M(r.total)+" remboursés","TPS : "+M(r.federal)+" ; TVQ : "+M(r.quebec)+" (estimation, valeur marchande retenue : "+M(r.valeur)+").",rows)}`,
    { args: `${JSON.stringify(MAISON)}` }
  ),
});

/* ---------- /fuseaux-horaires ---------- */
const FUSEAUX = page({
  path: "/fuseaux-horaires",
  title: "Fuseaux horaires : heure d'une réunion dans plusieurs villes (heure avancée comprise)",
  desc: "Quelle heure est-il chez eux à l'heure de votre réunion ? Convertissez une date et une heure entre plusieurs villes, passage à l'heure avancée compris, et trouvez les heures de bureau communes.",
  body: `<h1>Fuseaux horaires et réunions</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<div class="row"><div><label for="da">Date</label><input id="da" type="date"></div><div><label for="he">Heure</label><input id="he" type="time" value="14:00"></div></div>
<label for="dp">Ville de départ</label><select id="dp">${optionsHtml(fuseauxModule().VILLES.map((v) => [v.id, v.nom]), "montreal")}</select>
${[2, 3, 4, 5].map((i) => `<label for="v${i}">Ville ${i}${i === 2 ? "" : " (facultatif)"}</label><select id="v${i}"><option value="">—</option>${optionsHtml(fuseauxModule().VILLES.map((v) => [v.id, v.nom]), i === 2 ? "paris" : "")}</select>`).join("\n")}
<button class="go" type="submit">Convertir</button></form>
${SORTIE_HTML}
${OK_RE}
<h2>À savoir</h2>
<p>Les heures viennent de la base de données de fuseaux horaires de votre navigateur (IANA) : le passage à l'heure avancée est compris, et il n'a pas lieu le même jour partout (Amérique du Nord : deuxième dimanche de mars et premier dimanche de novembre ; Europe : derniers dimanches de mars et d'octobre ; Arizona, Hawaï, l'Asie et plusieurs pays n'en ont pas). Pendant quelques semaines par année, l'écart entre le Québec et l'Europe change d'une heure. Les « heures de bureau » comptées ici vont de 8 h à 18 h. Le nom d'une ville vaut pour tout son fuseau.</p>`,
  script: withK(
    fuseauxModule,
    `${RENDU_JS}
var t0=new Date();if(!$("da").value)$("da").value=t0.getFullYear()+"-"+String(t0.getMonth()+1).padStart(2,"0")+"-"+String(t0.getDate()).padStart(2,"0");
var fd=function(s){return new Date(s+"T00:00:00Z").toLocaleDateString("fr-CA",{timeZone:"UTC",weekday:"long",day:"numeric",month:"long",year:"numeric"})};
$("f").onsubmit=function(e){e.preventDefault();var vs=["v2","v3","v4","v5"].map(function(k){return $(k).value}).filter(function(x){return x});
 if(!$("da").value||!$("he").value||!vs.length){echec("Choisissez la date, l'heure et au moins une autre ville.");return}
 var o={jour:$("da").value,heure:$("he").value,depart:$("dp").value,villes:vs},r=K.convertir(o);if(!r.ok){echec(r.erreur);return}
 $("err").textContent="";var rows=[[r.depart.nom+" (départ), "+K.etiquette(r.depart.decalage)+(r.depart.avancee?", heure avancée":""),r.depart.heure]];
 r.lignes.forEach(function(l){rows.push([l.nom+", "+K.etiquette(l.decalage)+(l.avancee?", heure avancée":""),l.heure+(l.deltaJour?(l.deltaJour>0?" (le lendemain)":" (la veille)"):"")+(l.bureau?" : heures de bureau":" : hors des heures de bureau")])});
 var f=K.fenetres(o);rows.push(["Heures de départ où tout le monde est entre 8 h et 18 h",f.length?f[0]+" à "+f[f.length-1]+" (heure de "+r.depart.nom+")":"aucune"]);
 var avert=r.existe?(r.repete?"Cette heure se répète (fin de l'heure avancée) : on retient la première.":""):"Cette heure n'existe pas (passage à l'heure avancée) : on retient l'heure suivante.";
 rendre(r.depart.heure+" à "+r.depart.nom,fd(r.depart.jour)+(avert?". "+avert:""),rows)}`
  ),
});

/* ======================= Lot 3 : sept outils de plus ======================= */
const SRC_JS = (cle, texte) => `var S=$("src");S.appendChild(document.createTextNode(${JSON.stringify(texte)}+jour(${cle}.verifie)+" : "));
${cle}.source.forEach(function(s,i){if(i)S.appendChild(document.createTextNode(" ; "));var a=document.createElement("a");a.href=s[1];a.rel="noopener noreferrer";a.textContent=s[0];S.appendChild(a)});`;
const FD_JS = `var fd=function(s){return new Date(s+"T00:00:00Z").toLocaleDateString("fr-CA",{timeZone:"UTC",weekday:"long",day:"numeric",month:"long",year:"numeric"})};
var fdc=function(s){return new Date(s+"T00:00:00Z").toLocaleDateString("fr-CA",{timeZone:"UTC",weekday:"long",day:"numeric",month:"long"})};`;
const pctTxt = (x) => String(Math.round(x * 1000) / 10).replace(".", ",");

/* ---------- /vacances-feries ---------- */
const VACANCES_PAGE = page({
  path: "/vacances-feries",
  title: "Indemnité de vacances et jours fériés au Québec (4 % ou 6 %)",
  desc: "Calculez l'indemnité de vacances (4 % ou 6 % du salaire brut selon les années de service), la paie d'un jour férié (1/20 des quatre dernières semaines) et les dates des jours fériés. Normes du travail, CNESST. Aucune donnée n'est envoyée.",
  body: `<h1>Vacances et jours fériés</h1>${NOTE_LOCAL}
<form class="card" id="f-vac" data-live novalidate><h2>Indemnité de vacances</h2>
<label for="sa">Salaire brut gagné pendant l'année de référence ($)</label><input id="sa" inputmode="decimal" autocomplete="off" placeholder="52 000">
<label for="se">Service continu à la fin de l'année de référence</label><select id="se">${optionsHtml(["moins1", "1a3", "3plus"].map((k, i) => [k, VACANCES.paliers[i].nom.charAt(0).toUpperCase() + VACANCES.paliers[i].nom.slice(1)]), "1a3")}</select>
<label for="mo">Mois complets de service (seulement si moins d'un an)</label><input id="mo" inputmode="numeric" autocomplete="off" value="0">
<p class="big" id="r1" aria-live="polite"></p><p id="d1"></p></form>
<form class="card" id="f-fe" data-live novalidate><h2>Paie d'un jour férié</h2>
<label for="s4">Salaire gagné pendant les 4 dernières semaines complètes de paie, heures supplémentaires exclues ($)</label><input id="s4" inputmode="decimal" autocomplete="off" placeholder="3 200">
<p class="big" id="r2" aria-live="polite"></p><p id="d2"></p></form>
<form class="card" id="f-li" data-live novalidate><h2>Les jours fériés d'une année</h2>
<label for="an">Année</label><input id="an" inputmode="numeric" autocomplete="off" placeholder="2026">
<table><tbody id="lt"></tbody></table></form>
${OK_RE}
<h2>À savoir</h2>
<p>L'indemnité de vacances est un minimum de la Loi sur les normes du travail : ${pctTxt(VACANCES.paliers[0].taux)} % du salaire brut gagné pendant l'année de référence pour moins de trois ans de service continu (au moins deux semaines après un an), ${pctTxt(VACANCES.paliers[2].taux)} % (trois semaines) à partir de trois ans. L'année de référence va, dans la plupart des cas, du ${VACANCES.reference.debut} au ${VACANCES.reference.fin} ; un employeur, un décret ou une convention collective peut en fixer une autre. Pour un service de moins d'un an, le droit est d'un jour de vacances par mois complet de service, jusqu'à deux semaines, et l'indemnité est de ${pctTxt(VACANCES.paliers[0].taux)} %. Un employeur peut offrir mieux.</p>
<p>Chaque jour férié chômé et payé donne une indemnité égale à 1/20 du salaire gagné pendant les ${VACANCES.ferie.semaines} semaines complètes de paie qui précèdent la semaine du congé, sans compter les heures supplémentaires. Une personne qui travaille un jour férié doit recevoir une compensation ; des règles particulières s'appliquent à la fête nationale du 24 juin, et d'autres cas (commission, convention collective) existent : voir la CNESST. Le 1er juillet devient le 2 juillet s'il tombe un dimanche ; l'employeur choisit entre le Vendredi saint et le lundi de Pâques. Estimation, pas un avis juridique.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    vacancesModule,
    `${RENDU_JS}
${SRC_JS("K.V", "Règles vérifiées le ")}
${FD_JS}
function up(){var sa=num("sa"),mo=num("mo"),r=null;$("err").textContent="";
 if(isFinite(sa)&&sa>=0&&sa<=1e8)r=K.vacances({salaire:sa,service:$("se").value,mois:isFinite(mo)?mo:0});
 $("r1").textContent=r&&r.ok?M(r.indemnite)+" d'indemnité ("+pct(r.taux,0).replace(" %","")+" %)":"";
 $("d1").textContent=r?(r.ok?(r.semaines===null?"Droit à "+r.jours+" jour"+(r.jours>1?"s":"")+" de vacances (1 jour par mois complet de service, au plus 2 semaines).":r.semaines+" semaines continues de vacances, soit environ "+M(r.parSemaine)+" par semaine."):r.erreur):"";
 var s4=num("s4"),f=null;if(isFinite(s4)&&s4>=0&&s4<=1e7)f=K.ferie({salaire:s4});
 $("r2").textContent=f?M(f.indemnite)+" pour un jour férié":"";$("d2").textContent=f?"1/20 de "+M(s4)+", soit la moyenne de "+f.semaines+" semaines divisée par "+f.semaines*5+" jours.":"";
 var an=num("an");var T=$("lt");T.textContent="";
 if(isFinite(an)&&an>=1900&&an<=2100&&Math.floor(an)===an)K.feries(an).forEach(function(x){var tr=document.createElement("tr"),a=document.createElement("td"),b=document.createElement("td");a.textContent=x.nom;b.textContent=x.alt?"Vendredi saint : "+fdc(x.date)+" ; lundi de Pâques : "+fdc(x.alt):fd(x.date);tr.appendChild(a);tr.appendChild(b);T.appendChild(tr)})}
if(!$("an").value)$("an").value=String(new Date().getFullYear());
["sa","se","mo","s4","an"].forEach(function(k){$(k).oninput=up;$(k).onchange=up});up()`,
    { args: `${JSON.stringify(VACANCES)}` }
  ),
});

/* ---------- /capacite-emprunt ---------- */
const EMPRUNT_PAGE = page({
  path: "/capacite-emprunt",
  title: "Capacité d'emprunt hypothécaire : test de résistance, ABD et ATD",
  desc: "Estimez le prix d'achat maximal selon vos revenus, vos dettes et votre mise de fonds : test de résistance fédéral (taux de qualification), ratios ABD et ATD, mise de fonds minimale et prime d'assurance. Aucune donnée n'est envoyée.",
  body: `<h1>Capacité d'emprunt hypothécaire</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="rv">Revenu brut annuel du ménage ($)</label><input id="rv" inputmode="decimal" autocomplete="off" placeholder="120 000">
<label for="de">Paiements mensuels de vos dettes : auto, cartes, prêts ($)</label><input id="de" inputmode="decimal" autocomplete="off" value="0">
<label for="mi">Mise de fonds ($)</label><input id="mi" inputmode="decimal" autocomplete="off" placeholder="60 000">
<div class="row"><div><label for="tx">Taux d'intérêt du contrat (%)</label><input id="tx" inputmode="decimal" autocomplete="off" placeholder="4,50"></div>
<div><label for="am">Amortissement (années)</label><input id="am" inputmode="numeric" autocomplete="off" value="25"></div></div>
<div class="row"><div><label for="ta">Taxes foncières et scolaires, par année ($)</label><input id="ta" inputmode="decimal" autocomplete="off" value="3600"></div>
<div><label for="ch">Chauffage, par mois ($)</label><input id="ch" inputmode="decimal" autocomplete="off" value="100"></div></div>
<label for="co">Frais de copropriété, par mois ($), facultatif</label><input id="co" inputmode="decimal" autocomplete="off" value="0">
<button class="go" type="submit">Calculer</button></form>
${SORTIE_HTML}
<p id="lien" hidden><a id="lien-a" href="/hypotheque">Calculer le paiement au taux du contrat avec le calculateur de paiement hypothécaire</a></p>
${OK_RE}
<h2>À savoir</h2>
<p>Les prêteurs qualifient l'emprunteur à un taux plus élevé que celui du contrat : le plus élevé de ${pctTxt(EMPRUNT.resistance.majoration)} points de plus que le taux du contrat et de ${String(EMPRUNT.resistance.plancher * 100).replace(".", ",")} % (le test de résistance du BSIF). Deux ratios limitent le paiement : l'ABD (le paiement hypothécaire, les taxes, le chauffage et la moitié des frais de copropriété) ne dépasse pas ${pctTxt(EMPRUNT.ratios.abd)} % du revenu brut, et l'ATD (l'ABD plus toutes vos autres dettes) ${pctTxt(EMPRUNT.ratios.atd)} %. Ce sont les limites de la SCHL ; un prêteur peut en appliquer d'autres.</p>
<p>La mise de fonds minimale est de ${pctTxt(EMPRUNT.miseDeFonds.taux1)} % de la première tranche de ${milliers(EMPRUNT.miseDeFonds.tranche)} $ du prix, ${pctTxt(EMPRUNT.miseDeFonds.taux2)} % du reste jusqu'à ${milliers(EMPRUNT.miseDeFonds.plafondAssurable)} $, et ${pctTxt(EMPRUNT.miseDeFonds.sansAssurance)} % à partir de ${milliers(EMPRUNT.miseDeFonds.plafondAssurable)} $. Sous ${pctTxt(EMPRUNT.miseDeFonds.sansAssurance)} % de mise de fonds, l'assurance prêt hypothécaire est obligatoire ; sa prime (${EMPRUNT.primes.map((p) => pctTxt(p[1])).join(" %, ")} % du prêt selon la tranche) est ajoutée au prêt, mais la taxe de vente provinciale (au Québec) se paie à part. Non comptés : frais de notaire, droits de mutation (voir la <a href="/taxe-de-bienvenue">taxe de bienvenue</a>), inspection, assurances. Estimation, pas une préautorisation : voir votre prêteur.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    empruntModule,
    `${RENDU_JS}
${SRC_JS("K.E", "Règles vérifiées le ")}
function nb(id){var v=num(id);return isFinite(v)?v:0}
$("f").onsubmit=function(e){e.preventDefault();var rv=num("rv"),mi=num("mi"),tx=num("tx"),am=num("am");
 if(!(rv>0&&rv<=1e7)||!(mi>=0&&mi<=1e9)||!(tx>=0&&tx<=30)||!(am>=5&&am<=40&&Math.floor(am)===am)||[nb("de"),nb("ta"),nb("ch"),nb("co")].some(function(x){return x<0||x>1e7})){echec("Vérifiez le revenu, la mise de fonds, le taux (0 à 30 %), l'amortissement (5 à 40 ans) et les montants (positifs).");$("lien").hidden=true;return}
 var r=K.calcul({revenu:rv,dettes:nb("de"),mise:mi,taux:tx,annees:am,taxes:nb("ta"),chauffage:nb("ch"),condo:nb("co")});
 if(!r.ok){echec(r.erreur);$("lien").hidden=true;return}
 $("err").textContent="";var rows=[["Taux de qualification (test de résistance)",N(r.tauxQualification*100,2)+" %"],["Revenu mensuel brut",M(r.revenuMensuel)],["Paiement hypothécaire maximal ("+r.limite+" : "+(r.limite==="ABD"?"39":"44")+" %)",M(r.paiementMax)+" par mois"]];
 if(r.trop){rendre("Aucune marge","Vos taxes, votre chauffage et vos dettes atteignent déjà les ratios d'endettement : il ne reste rien pour un paiement hypothécaire.",rows);$("lien").hidden=true;return}
 rows.push(["Prêt maximal au taux de qualification",M(r.pretMax)],["Prêt hypothécaire",M(r.pret)]);
 if(r.prime>0)rows.push(["Prime d'assurance ("+N(r.primeTaux*100,2)+" %), ajoutée au prêt",M(r.prime)]);
 rows.push(["Mise de fonds : vous avez / minimum requis",M(r.mise)+" / "+M(r.miseMin)],["ABD / ATD au taux de qualification",N(r.abd*100,1)+" % / "+N(r.atd*100,1)+" %"],["Paiement mensuel au taux du contrat (estimation)",M(r.paiementReel)]);
 var note=r.limiteParMise?" Votre mise de fonds limite le prix : avec plus, vous pourriez acheter plus cher.":"";
 rendre("Prix d'achat jusqu'à "+M(Math.round(r.prix/1000)*1000),"Estimation selon les règles fédérales, arrondie au millier."+note,rows);
 $("lien-a").href="/hypotheque?montant="+Math.round(r.pretTotal)+"&taux="+tx+"&amortissement="+am+"&frequence=mensuelle";$("lien").hidden=false}`,
    { args: `${JSON.stringify(EMPRUNT)}` }
  ),
});

/* ---------- /carte-de-credit ---------- */
const CARTE_PAGE = page({
  path: "/carte-de-credit",
  title: "Rembourser une carte de crédit : durée et intérêts",
  desc: "Combien de temps pour rembourser une carte de crédit, et combien d'intérêts ? Comparez le paiement minimum et un paiement fixe mensuel. Aucune donnée n'est envoyée.",
  body: `<h1>Rembourser une carte de crédit</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="so">Solde de la carte ($)</label><input id="so" inputmode="decimal" autocomplete="off" placeholder="5 000">
<label for="tx">Taux d'intérêt annuel (%)</label><input id="tx" inputmode="decimal" autocomplete="off" value="19,99">
<label for="pf">Paiement fixe par mois ($), facultatif</label><input id="pf" inputmode="decimal" autocomplete="off" placeholder="200">
<div class="row"><div><label for="pc">Paiement minimum : pourcentage du solde (%)</label><input id="pc" inputmode="decimal" autocomplete="off" value="3"></div>
<div><label for="pl">Paiement minimum : au moins ($)</label><input id="pl" inputmode="decimal" autocomplete="off" value="10"></div></div>
<button class="go" type="submit">Calculer</button></form>
${SORTIE_HTML}
${OK_RE}
<h2>À savoir</h2>
<p>Le paiement minimum d'une carte est souvent le plus élevé d'un montant fixe et d'un pourcentage du solde : regardez le relevé de votre émetteur et modifiez les deux champs. Comme le minimum baisse avec le solde, il prolonge la dette pendant des années. Le calcul prend le taux annuel divisé par 12 chaque mois ; l'émetteur calcule l'intérêt au jour le jour et peut le facturer autrement (avances de fonds, nouveaux achats, délai de grâce) : le résultat est une estimation, sans nouvel achat ni frais. Un paiement fixe qui ne dépasse pas l'intérêt mensuel ne rembourse jamais le solde.</p>`,
  script: withK(
    carteModule,
    `${RENDU_JS}
function ans(m){var a=Math.floor(m/12),r=m%12;return (a?a+" an"+(a>1?"s":""):"")+(a&&r?" et ":"")+(r?r+" mois":"")}
$("f").onsubmit=function(e){e.preventDefault();var so=num("so"),tx=num("tx"),pf=num("pf"),pc=num("pc"),pl=num("pl");
 if(!(so>0&&so<=1e7)||!(tx>=0&&tx<=100)||(isFinite(pf)&&!(pf>0&&pf<=1e7))||!(pc>=0&&pc<=100)||!(pl>=0&&pl<=1e5)){echec("Vérifiez le solde, le taux (0 à 100 %), les paiements (positifs).");return}
 var mn=K.rembourser({solde:so,taux:tx,mode:"minimum",pct:pc,plancher:pl}),fx=isFinite(pf)?K.rembourser({solde:so,taux:tx,mode:"fixe",paiement:pf}):null;
 if(!mn.ok){echec(mn.erreur);return}
 $("err").textContent="";var rows=[];
 var ligne=function(titre,r){if(r.jamais)rows.push([titre,"jamais remboursé : le paiement ne couvre pas l'intérêt mensuel de "+M(r.interetMensuel)]);else if(r.tropLong)rows.push([titre,"plus de 100 ans"]);else rows.push([titre,ans(r.mois)+", "+M(r.interets)+" d'intérêts ("+M(r.total)+" au total)"])};
 ligne("Paiement minimum ("+N(pc,1)+" % ou "+M(pl)+" au moins)",mn);
 if(fx)ligne("Paiement fixe de "+M(pf)+" par mois",fx);
 var p=fx||mn,big=p.jamais?"Jamais remboursé à ce rythme":p.tropLong?"Plus de 100 ans":ans(p.mois)+" pour tout rembourser";
 var sub=p.jamais||p.tropLong?"":"Intérêts totaux : "+M(p.interets)+(fx&&mn.interets&&!mn.jamais&&!mn.tropLong?". Avec le minimum seulement : "+M(mn.interets)+" ("+ans(mn.mois)+").":".");
 rendre(big,sub,rows)}`
  ),
});

/* ---------- /chauffage ---------- */
const CHAUFFAGE_PAGE = page({
  path: "/chauffage",
  title: "Chauffage : thermopompe ou plinthes électriques (tarif D d'Hydro-Québec)",
  desc: "Comparez le coût annuel du chauffage aux plinthes et avec une thermopompe, au tarif D d'Hydro-Québec : économie par année et années pour amortir l'installation. Aucune donnée n'est envoyée.",
  body: `<h1>Thermopompe ou plinthes électriques</h1>${NOTE_LOCAL}
<form class="card" id="f" novalidate>
<label for="ch">Électricité de chauffage actuelle aux plinthes (kWh par année)</label><input id="ch" inputmode="decimal" autocomplete="off" placeholder="12 000">
<label for="au">Autre consommation de la maison, sans le chauffage (kWh par année)</label><input id="au" inputmode="decimal" autocomplete="off" value="6000">
<div class="row"><div><label for="cp">Rendement saisonnier de la thermopompe (COP)</label><input id="cp" inputmode="decimal" autocomplete="off" value="2,5"></div>
<div><label for="pa">Part de la chaleur fournie par la thermopompe (%)</label><input id="pa" inputmode="decimal" autocomplete="off" value="80"></div></div>
<label for="in">Coût de la thermopompe installée ($), facultatif</label><input id="in" inputmode="decimal" autocomplete="off" value="0">
<label><input type="checkbox" id="tx" checked style="width:auto"> Ajouter la TPS et la TVQ</label>
<button class="go" type="submit">Comparer</button></form>
${SORTIE_HTML}
${OK_RE}
<h2>À savoir</h2>
<p>Le tarif D d'Hydro-Québec facture ${String(TARIF_D.tranche1).replace(".", ",")} ¢ le kWh jusqu'à ${TARIF_D.seuilKwhParJour} kWh par jour, puis ${String(TARIF_D.tranche2).replace(".", ",")} ¢ : le chauffage s'ajoute au reste de la maison, donc ses derniers kWh coûtent plus cher. Le calcul répartit la consommation également sur 365 jours ; en hiver, vous dépassez ${TARIF_D.seuilKwhParJour} kWh par jour plus souvent, et le chauffage coûte donc un peu plus que l'estimation ici. Les frais d'accès (${String(TARIF_D.fraisAccesParJour).replace(".", ",")} ¢ par jour) sont les mêmes dans les deux cas et ne sont pas comptés.</p>
<p>Une thermopompe produit plus de chaleur qu'elle ne consomme d'électricité (le COP, ou rendement) ; le COP baisse quand il fait très froid. Les valeurs préremplies (COP de 2,5, 80 % de la chaleur) sont des hypothèses à ajuster d'après la fiche de votre appareil : ce ne sont pas des chiffres d'Hydro-Québec. Le reste de la chaleur vient des plinthes. Entretien, crédits et subventions ne sont pas comptés. Estimation.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    chauffageModule,
    `${RENDU_JS}
var D=K.D;var S=$("src");S.appendChild(document.createTextNode("Tarif D en vigueur le "+jour(D.entreEnVigueur)+", vérifié le "+jour(D.verifie)+" : "));
var a=document.createElement("a");a.href=D.source[1];a.rel="noopener noreferrer";a.textContent=D.source[0];S.appendChild(a);
$("f").onsubmit=function(e){e.preventDefault();var ch=num("ch"),au=num("au"),cp=num("cp"),pa=num("pa"),ins=num("in");if(!isFinite(au))au=0;if(!isFinite(ins))ins=0;
 if(!(ch>0&&ch<=1e6)||!(au>=0&&au<=1e6)||!(cp>=1&&cp<=10)||!(pa>=0&&pa<=100)||!(ins>=0&&ins<=1e6)){echec("Vérifiez les kWh, le COP (1 à 10), la part de la thermopompe (0 à 100 %) et le coût.");return}
 var r=K.calcul({chaleur:ch,autres:au,cop:cp,part:pa/100,taxes:$("tx").checked,installation:ins});if(!r.ok){echec(r.erreur);return}
 $("err").textContent="";var rows=[["Plinthes seulement",M(r.plinthes)+" par année ("+N(r.kwhPlinthes,0)+" kWh)"],["Avec la thermopompe",M(r.thermopompe)+" par année ("+N(r.kwhThermopompe,0)+" kWh)"],["Électricité économisée",N(r.kwhEconomises,0)+" kWh par année ("+N(r.pourcent*100,0)+" %)"],["Coût moyen du kWh de chauffage aux plinthes",N(r.centsMoyen,2)+" ¢"]];
 if(ins>0)rows.push(["Coût de la thermopompe installée",M(ins)],["Années pour l'amortir",r.annees===null?"jamais à ce rythme":N(r.annees,1)+" an"+(r.annees>=2?"s":"")]);
 rendre(r.economie>=0?M(r.economie)+" d'économie par année":M(-r.economie)+" de plus par année avec la thermopompe",r.economie>=0?"En chauffant avec la thermopompe plutôt qu'aux plinthes seulement (estimation).":"Avec ces hypothèses, la thermopompe ne fait pas économiser.",rows)}`,
    { args: `${JSON.stringify(TARIF_D)}` }
  ),
});

/* ---------- /interets-composes ---------- */
const FREQ_VERSEMENTS = [[12, "chaque mois"], [26, "aux deux semaines"], [52, "chaque semaine"], [24, "deux fois par mois"], [4, "chaque trimestre"], [1, "chaque année"]];
const FREQ_COMPOSITION = [[12, "mensuelle"], [1, "annuelle"], [2, "semestrielle"], [4, "trimestrielle"], [365, "quotidienne"]];
const composesOpt = (liste, defaut) => optionsHtml(liste.map(([v, t]) => [String(v), t]), String(defaut));
const COMPOSES_PAGE = page({
  path: "/interets-composes",
  title: "Intérêts composés et objectif d'épargne",
  desc: "Combien aurez-vous avec vos versements et les intérêts composés ? Quel versement pour atteindre un objectif ? En combien de temps ? Calcul dans votre navigateur, aucune donnée n'est envoyée.",
  body: `<h1>Intérêts composés et objectif d'épargne</h1>${NOTE_LOCAL}
<form class="card" id="f-avenir" data-live novalidate><h2>Combien aurai-je ?</h2>
<div class="row"><div><label for="ca">Capital de départ ($)</label><input id="ca" inputmode="decimal" autocomplete="off" value="10 000"></div>
<div><label for="vs">Versement ($)</label><input id="vs" inputmode="decimal" autocomplete="off" value="200"></div></div>
<label for="fv">Versements</label><select id="fv">${composesOpt(FREQ_VERSEMENTS, 12)}</select>
<div class="row"><div><label for="tx">Taux annuel (%)</label><input id="tx" inputmode="decimal" autocomplete="off" value="5"></div>
<div><label for="an">Durée (années)</label><input id="an" inputmode="numeric" autocomplete="off" value="20"></div></div>
<div class="row"><div><label for="cm">Composition</label><select id="cm">${composesOpt(FREQ_COMPOSITION, 12)}</select></div>
<div><label for="inf">Inflation annuelle (%), facultatif</label><input id="inf" inputmode="decimal" autocomplete="off" value="0"></div></div>
<p class="big" id="r1" aria-live="polite"></p><p id="d1"></p><table><tbody id="t1"></tbody></table></form>
<form class="card" id="f-versement" data-live novalidate><h2>Quel versement pour atteindre un objectif ?</h2>
<div class="row"><div><label for="ob">Objectif ($)</label><input id="ob" inputmode="decimal" autocomplete="off" value="100 000"></div>
<div><label for="cb">Capital de départ ($)</label><input id="cb" inputmode="decimal" autocomplete="off" value="0"></div></div>
<label for="fb">Versements</label><select id="fb">${composesOpt(FREQ_VERSEMENTS, 12)}</select>
<div class="row"><div><label for="tb">Taux annuel (%)</label><input id="tb" inputmode="decimal" autocomplete="off" value="5"></div>
<div><label for="ab">Durée (années)</label><input id="ab" inputmode="numeric" autocomplete="off" value="20"></div></div>
<label for="mb">Composition</label><select id="mb">${composesOpt(FREQ_COMPOSITION, 12)}</select>
<p class="big" id="r2" aria-live="polite"></p><p id="d2"></p></form>
<form class="card" id="f-duree" data-live novalidate><h2>En combien de temps ?</h2>
<div class="row"><div><label for="oc">Objectif ($)</label><input id="oc" inputmode="decimal" autocomplete="off" value="100 000"></div>
<div><label for="cc">Capital de départ ($)</label><input id="cc" inputmode="decimal" autocomplete="off" value="5 000"></div></div>
<div class="row"><div><label for="vc">Versement ($)</label><input id="vc" inputmode="decimal" autocomplete="off" value="300"></div>
<div><label for="fc">Versements</label><select id="fc">${composesOpt(FREQ_VERSEMENTS, 12)}</select></div></div>
<div class="row"><div><label for="tc">Taux annuel (%)</label><input id="tc" inputmode="decimal" autocomplete="off" value="5"></div>
<div><label for="mc">Composition</label><select id="mc">${composesOpt(FREQ_COMPOSITION, 12)}</select></div></div>
<p class="big" id="r3" aria-live="polite"></p><p id="d3"></p></form>
${OK_RE}
<h2>À savoir</h2>
<p>Les versements se font à la fin de chaque période. Le taux est un taux annuel nominal composé selon la fréquence choisie ; pour des versements à une autre fréquence que la composition, le taux de chaque période est ajusté de façon équivalente. Le résultat suppose un taux constant, sans impôt ni frais : un vrai placement varie, et un compte non enregistré est imposé (voir le <a href="/celi">CELI</a> et le <a href="/reer">REER</a>). Avec une inflation, la « valeur d'aujourd'hui » dit ce que le montant final achèterait en dollars d'aujourd'hui. Estimation, pas un conseil financier.</p>`,
  script: withK(
    composesModule,
    `${RENDU_JS}
var FL=${JSON.stringify(Object.fromEntries(FREQ_VERSEMENTS))};
function ent(id){var v=num(id);return isFinite(v)&&v>=0&&v<=1e9?v:NaN}
function an(m){var a=Math.floor(m/12),r=m%12;return (a?a+" an"+(a>1?"s":""):"")+(a&&r?" et ":"")+(r?r+" mois":"")}
function up(){$("err").textContent="";var T=$("t1");T.textContent="";
 var a=K.avenir({capital:ent("ca"),versement:ent("vs"),n:+$("fv").value,taux:num("tx"),m:+$("cm").value,annees:num("an"),inflation:isFinite(num("inf"))?num("inf"):0});
 $("r1").textContent=a.ok?M(a.final):"";$("d1").textContent=a.ok?"Vous aurez versé "+M(a.verse)+" et gagné "+M(a.interets)+" d'intérêts"+(a.inflation>0?" ; en dollars d'aujourd'hui, "+M(a.reel)+".":"."):(isFinite(ent("ca"))&&isFinite(ent("vs"))?a.erreur:"");
 if(a.ok)a.annuel.forEach(function(x){if(a.annuel.length>40&&x.annee%5&&x.annee!==a.annuel.length)return;var tr=document.createElement("tr"),p=document.createElement("td"),q=document.createElement("td");p.textContent="Année "+x.annee;q.textContent=M(x.solde)+" (dont "+M(x.interets)+" d'intérêts)";tr.appendChild(p);tr.appendChild(q);T.appendChild(tr)});
 var v=K.versement({objectif:ent("ob"),capital:ent("cb"),n:+$("fb").value,taux:num("tb"),m:+$("mb").value,annees:num("ab")});
 $("r2").textContent=v.ok?(v.atteint?"Déjà atteint avec le capital de départ":M(v.versement)+" "+FL[$("fb").value]):"";
 $("d2").textContent=v.ok?(v.atteint?"Le capital de départ seul atteint l'objectif ("+M(v.capitalSeul)+").":"Soit "+M(v.parAnnee)+" par année : "+M(v.verse)+" versés au total, dont "+M(v.interets)+" d'intérêts."):(isFinite(ent("ob"))&&isFinite(ent("cb"))?v.erreur:"");
 var d=K.duree({objectif:ent("oc"),capital:ent("cc"),versement:ent("vc"),n:+$("fc").value,taux:num("tc"),m:+$("mc").value});
 $("r3").textContent=d.ok?(d.atteint?"Déjà atteint":d.jamais?"Jamais à ce rythme":an(Math.ceil(d.annees*12-1e-9))):"";
 $("d3").textContent=d.ok&&!d.atteint&&!d.jamais?"Après "+d.periodes+" versements, vous aurez versé "+M(d.verse)+" au total.":d.ok?"":(isFinite(ent("oc"))&&isFinite(ent("cc"))&&isFinite(ent("vc"))?d.erreur:"")}
["ca","vs","fv","tx","an","cm","inf","ob","cb","fb","tb","ab","mb","oc","cc","vc","fc","tc","mc"].forEach(function(k){$(k).oninput=up;$(k).onchange=up});up()`
  ),
});

/* ---------- /temperature-ressentie ---------- */
const RESSENTIE_PAGE = page({
  path: "/temperature-ressentie",
  title: "Température ressentie : facteur éolien et humidex (Environnement Canada)",
  desc: "Calculez le facteur éolien (froid et vent) et l'humidex (chaleur et humidité) avec les formules d'Environnement et Changement climatique Canada. Aucune donnée n'est envoyée.",
  body: `<h1>Température ressentie</h1>${NOTE_LOCAL}
<form class="card" id="f-froid" data-live novalidate><h2>Facteur éolien (froid et vent)</h2>
<div class="row"><div><label for="te">Température de l'air (°C)</label><input id="te" inputmode="decimal" autocomplete="off" placeholder="-15"></div>
<div><label for="ve">Vent (km/h)</label><input id="ve" inputmode="decimal" autocomplete="off" placeholder="30"></div></div>
<p class="big" id="r1" aria-live="polite"></p><p id="d1"></p></form>
<form class="card" id="f-chaud" data-live novalidate><h2>Humidex (chaleur et humidité)</h2>
<div class="row"><div><label for="tc">Température de l'air (°C)</label><input id="tc" inputmode="decimal" autocomplete="off" placeholder="30"></div>
<div><label for="hr">Humidité relative (%)</label><input id="hr" inputmode="decimal" autocomplete="off" placeholder="60"></div></div>
<label for="pr">Point de rosée (°C), facultatif : remplace l'humidité relative</label><input id="pr" inputmode="decimal" autocomplete="off" placeholder="21">
<p class="big" id="r2" aria-live="polite"></p><p id="d2"></p></form>
${OK_RE}
<h2>À savoir</h2>
<p>Le facteur éolien d'Environnement et Changement climatique Canada est W = 13,12 + 0,6215 T − 11,37 V<sup>0,16</sup> + 0,3965 T V<sup>0,16</sup> (T en °C, V en km/h à 10 m de hauteur), pour une température de 0 °C ou moins et un vent d'au moins 5 km/h ; sous 5 km/h, W = T + [(−1,59 + 0,1345 T) ÷ 5] V. Le résultat est exprimé comme une température sans unité réelle : « −33 » veut dire que ça se ressent comme −33 °C. Avec un vent de plus de 50 km/h, les engelures peuvent venir plus vite que les durées indiquées.</p>
<p>L'humidex est la température de l'air plus 0,5555 × (e − 10), où e est la pression de vapeur en hPa, calculée d'après le point de rosée : e = 6,11 × exp[5417,7530 × (1 ÷ 273,15 − 1 ÷ point de rosée en kelvins)]. Environnement Canada n'affiche l'humidex que lorsque l'air est à 20 °C ou plus et que l'humidex dépasse la température d'au moins un degré. Si vous donnez l'humidité relative plutôt que le point de rosée, le point de rosée est estimé par la formule de Magnus, qui n'est pas celle d'Environnement Canada. Ce sont des indices de confort pour une personne moyenne, pas un avis de santé.</p>`,
  script: withK(
    ressentieModule,
    `${RENDU_JS}
function up(){$("err").textContent="";var te=num("te"),ve=num("ve"),r=isFinite(te)&&isFinite(ve)?K.refroidissement(te,ve):null;
 $("r1").textContent=r&&r.ok?"Ça se ressent comme "+r.arrondi.toString().replace("-","−")+" (facteur éolien)":"";
 $("d1").textContent=r?(r.ok?(r.categorie?"Niveau de risque : "+r.categorie+(r.gel?". La peau exposée peut geler en "+r.gel+".":"."):"Pas de risque particulier au froid."):r.erreur):"";
 var tc=num("tc"),hr=num("hr"),pr=num("pr"),h=null,td=NaN;
 if(isFinite(pr))td=pr;else if(isFinite(tc)&&isFinite(hr)&&hr>0&&hr<=100)td=K.pointDeRosee(tc,hr);
 if(isFinite(tc)&&isFinite(td))h=K.humidex(tc,td);
 $("r2").textContent=h&&h.ok?"Ça se ressent comme "+h.arrondi+" (humidex)":"";
 $("d2").textContent=h?(h.ok?"Point de rosée "+N(td,1)+" °C. "+(h.affiche?(h.categorie?"Confort : "+h.categorie+".":"Peu ou pas d'inconfort."):"Environnement Canada n'affiche pas d'humidex sous 20 °C ou quand il dépasse la température de moins d'un degré."):h.erreur):(isFinite(tc)&&(isFinite(hr)||isFinite(pr))?"Entrez une humidité entre 0 et 100 % ou un point de rosée.":"")}
["te","ve","tc","hr","pr"].forEach(function(k){$(k).oninput=up;$(k).onchange=up});up()`
  ),
});

/* ---------- /delais-bail ---------- */
const BAIL_PAGE = page({
  path: "/delais-bail",
  title: "Délais d'un bail au Québec : avis de hausse, réponse du locataire (TAL)",
  desc: "Les dates limites pour donner l'avis de hausse de loyer ou de non-reconduction d'un bail, la réponse du locataire et la demande au Tribunal administratif du logement. Des dates seulement, pas de conseil juridique. Aucune donnée n'est envoyée.",
  body: `<h1>Délais d'un bail de logement</h1>${NOTE_LOCAL}
<form class="card" id="f-avis" data-live novalidate><h2>Quand donner l'avis ?</h2>
<label for="qu">Qui donne l'avis</label><select id="qu"><option value="locateur">Le locateur (hausse de loyer)</option><option value="locataire">Le locataire (il quitte)</option></select>
<label for="ty">Type de bail</label><select id="ty">${optionsHtml(Object.keys(BAIL.avis).map((k) => [k, BAIL.avis[k].nom.charAt(0).toUpperCase() + BAIL.avis[k].nom.slice(1)]), "long")}</select>
<label for="da">Dernier jour du bail (pour un bail à durée indéterminée : la date de la modification ou du départ)</label><input id="da" type="date">
<label for="au">Aujourd'hui, facultatif (pour savoir où vous en êtes)</label><input id="au" type="date">
<p class="big" id="r1" aria-live="polite"></p><p id="d1"></p></form>
<form class="card" id="f-rep" data-live novalidate><h2>Quand répondre ?</h2>
<label for="re">Date où le locataire a reçu l'avis de modification</label><input id="re" type="date">
<p class="big" id="r2" aria-live="polite"></p><p id="d2"></p>
<label for="rf">Date où le locateur a reçu le refus du locataire</label><input id="rf" type="date">
<p class="big" id="r3" aria-live="polite"></p><p id="d3"></p></form>
${OK_RE}
<h2>À savoir</h2>
<p>Ces dates viennent des délais du Code civil du Québec (art. 1942, 1945 et 1947) tels que le Tribunal administratif du logement les résume : l'avis de modification d'un bail de ${BAIL.avis.long.nom.replace("bail de ", "")} se donne de ${BAIL.avis.long.minMois} à ${BAIL.avis.long.maxMois} mois avant la fin du bail ; pour ${BAIL.avis.court.nom} comme pour ${BAIL.avis.indetermine.nom}, de ${BAIL.avis.court.minMois} à ${BAIL.avis.court.maxMois} mois avant la fin du bail ou la modification, et pour ${BAIL.avis.chambre.nom}, de ${BAIL.avis.chambre.minJours} à ${BAIL.avis.chambre.maxJours} jours. Le locataire répond dans le mois de la réception ; s'il se tait, il est réputé accepter la reconduction aux nouvelles conditions. Le locateur qui reçoit un refus a un mois pour s'adresser au Tribunal. L'avis du locataire qui quitte suit les mêmes fenêtres d'après Éducaloi.</p>
<p>Le calcul compte le « dernier jour du bail » comme finissant à minuit : la référence est le lendemain, on recule du nombre de mois, et on retient le jour le plus prudent aux deux bouts (un avis donné le dernier jour permis est dans les temps). Un mois après la réception tombe au même quantième (un avis reçu le 15 janvier : le 15 février), ou au dernier jour du mois si ce quantième n'existe pas. L'avis est valable selon qu'il est reçu : la poste ou un dimanche peuvent changer la date réelle, ce que cet outil ne calcule pas. Les cas où le locateur veut reprendre le logement, le subdiviser ou l'agrandir suivent d'autres délais, non couverts ici. Ce sont des dates, pas un conseil juridique : pour votre situation, voir le Tribunal administratif du logement ou une personne juriste.</p>
<p class="mut" id="src"></p>`,
  script: withK(
    bailModule,
    `${RENDU_JS}
${SRC_JS("K.B", "Délais vérifiés le ")}
${FD_JS}
var t0=new Date(),y=t0.getFullYear(),aujourdhui=y+"-"+String(t0.getMonth()+1).padStart(2,"0")+"-"+String(t0.getDate()).padStart(2,"0");
if(!$("au").value)$("au").value=aujourdhui;
function ecart(a,b){return Math.round((Date.parse(b+"T00:00:00Z")-Date.parse(a+"T00:00:00Z"))/86400000)}
function up(){$("err").textContent="";
 var r=$("da").value?K.fenetre({qui:$("qu").value,type:$("ty").value,date:$("da").value,aujourdhui:$("au").value}):null,quoi=$("qu").value==="locateur"?"L'avis de modification du bail":"L'avis de non-reconduction du locataire";
 $("r1").textContent=r&&r.ok?"Du "+jour(r.tot)+" au "+jour(r.tard):"";
 var dt="";if(r&&r.ok&&r.statut){var s=r.statut;dt=s==="dans"?"Aujourd'hui, la période est ouverte : il reste "+(ecart(r.aujourdhui,r.tard)+1)+" jour(s), aujourd'hui compris.":s==="avant"?"La période n'est pas encore ouverte : elle commence dans "+ecart(r.aujourdhui,r.tot)+" jour(s).":"La période est passée depuis "+ecart(r.tard,r.aujourdhui)+" jour(s).";}
 $("d1").textContent=r?(r.ok?quoi+" ("+r.type.nom+") doit être donné de "+(r.type.minJours?r.type.minJours+" à "+r.type.maxJours+" jours":r.type.minMois+" à "+r.type.maxMois+" mois")+" avant la "+($("ty").value==="indetermine"?"date visée":"fin du bail")+". "+dt:r.erreur):"";
 var q=$("re").value?K.reponse({reception:$("re").value}):null;
 $("r2").textContent=q&&q.ok?"Réponse du locataire : au plus tard le "+fd(q.limite):"";$("d2").textContent=q?(q.ok?"Un mois après la réception ; sans réponse, le locataire est réputé accepter les modifications.":q.erreur):"";
 var w=$("rf").value?K.tribunal({refus:$("rf").value}):null;
 $("r3").textContent=w&&w.ok?"Demande du locateur au Tribunal : au plus tard le "+fd(w.limite):"";$("d3").textContent=w?(w.ok?"Un mois après la réception du refus ; sinon, le bail est reconduit au même loyer.":w.erreur):""}
["qu","ty","da","au","re","rf"].forEach(function(k){$(k).oninput=up;$(k).onchange=up});up()`,
    { args: `${JSON.stringify(BAIL)}` }
  ),
});
