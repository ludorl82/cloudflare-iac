/**
 * /pige-de-noel : tirage au sort de cadeaux (Père Noël secret), entièrement local.
 *
 * Concaténé APRÈS index.js (STYLE y est défini) au déploiement : voir
 * live/workers-telepitpit.tf. Aucun appel réseau, rien n'est gardé : les noms
 * et le tirage vivent dans la mémoire de la page. Le lien individuel d'un
 * participant porte son résultat dans le fragment (#...) de l'URL, que le
 * navigateur n'envoie jamais au serveur. Les fonctions de calcul sont dans l'objet K,
 * exercé par test-pige.mjs sous Node.
 */
const PIGE_HTML = `<!doctype html><html lang="fr-CA"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Pige de Noël : tirage au sort de cadeaux | tu.pitonnes.ca</title>
<meta name="description" content="Tirage au sort de cadeaux entre amis ou en famille : exclusions (conjoints), budget, résultats secrets en passant le téléphone ou par lien individuel. Rien n'est envoyé ni gardé.">
<link rel="canonical" href="https://tu.pitonnes.ca/pige-de-noel">
${FAVICON_LIENS}
<style>${STYLE}
textarea{width:100%;font:inherit;padding:.7rem;border:1px solid var(--bd);border-radius:8px;background:var(--bg);color:var(--fg)}
.sec{font-size:1.8rem;font-weight:700;text-align:center;margin:1rem 0;word-break:break-word}
.lk{display:flex;gap:.5rem;align-items:center;margin:.35rem 0}.lk span{flex:1;overflow-wrap:anywhere}
.lk button,.alt{font:inherit;padding:.5rem .8rem;border:1px solid var(--bd);border-radius:8px;background:var(--card);color:var(--fg);cursor:pointer}
</style></head><body><main>
<p class="mut"><a href="/">tu.pitonnes.ca</a></p>
<div id="org">
<h1>Pige de Noël</h1>
<p class="mut">Le tirage se fait sur votre appareil avec le générateur aléatoire cryptographique du navigateur. Rien n'est envoyé, gardé ni journalisé, et il n'y a aucun traceur : si vous fermez la page, tout disparaît.</p>
<form class="card" id="f" novalidate>
<label for="ev">Nom de l'événement (facultatif)</label><input id="ev" autocomplete="off" placeholder="Noël chez grand-maman" maxlength="60">
<label for="pp">Participants (un nom par ligne)</label><textarea id="pp" rows="6" placeholder="Alice&#10;Bruno&#10;Chloé&#10;David"></textarea>
<label for="ex">Exclusions (facultatif) : une ligne par groupe qui ne se pigent pas entre eux, noms séparés par une virgule</label>
<textarea id="ex" rows="3" placeholder="Alice, Bruno"></textarea>
<label for="bu">Budget (facultatif)</label><input id="bu" autocomplete="off" placeholder="25 $" maxlength="40">
<label><input type="checkbox" id="nr" checked style="width:auto"> Éviter les échanges directs (si A pige B, B ne pige pas A)</label>
<button class="go" type="submit">Faire le tirage</button></form>
<p class="mut" id="err" role="alert"></p>
<div class="card" id="res" hidden>
<h2>Tirage fait : <span id="cnt"></span> participants</h2>
<p class="mut" id="note"></p>
<p><button class="go" type="button" id="pass">Passer le téléphone : chacun révèle son résultat</button></p>
<h3>Ou un lien par personne</h3>
<p class="mut">Chaque lien contient le résultat d'une seule personne dans la partie après le « # » de l'adresse, que le navigateur n'envoie jamais à un serveur. Mais quiconque a le lien voit le résultat, et l'application de messagerie qui le transporte aussi : pour un secret complet, préférez « passer le téléphone ».</p>
<div id="lks"></div>
</div></div>
<div id="rev" hidden class="card">
<h1 id="rh"></h1><p id="rp"></p><p class="sec" id="rs" aria-live="polite"></p>
<p><button class="go" type="button" id="rb">Révéler</button></p><p class="mut" id="rm"></p>
</div>
<h2 id="info">À savoir</h2>
<p class="mut">Personne ne se pige soi-même et les exclusions sont respectées (par exemple pour les couples). Le tirage est refait au hasard jusqu'à satisfaire les règles, et un message vous dit si elles sont impossibles à respecter. Notez que la personne qui fait le tirage connaît tous les résultats si elle regarde l'écran ; l'option du téléphone qui circule évite de les lire.</p>
</main>
<script>
(function(){
var $=function(i){return document.getElementById(i)};
var K={};
K.randInt=function(n,gv){var lim=Math.floor(4294967296/n)*n,a=new Uint32Array(1);do{gv(a)}while(a[0]>=lim);return a[0]%n};
K.shuffle=function(arr,rnd){var a=arr.slice();for(var i=a.length-1;i>0;i--){var j=rnd(i+1),t=a[i];a[i]=a[j];a[j]=t}return a};
K.norm=function(s){return s.trim().replace(/\\s+/g," ")};
K.key=function(s){return K.norm(s).toLocaleLowerCase("fr-CA")};
// noms : lignes non vides, sans doublon (insensible à la casse)
K.parseNames=function(text){var seen={},out=[],dup=[];text.split(/\\r?\\n/).forEach(function(l){var n=K.norm(l);if(!n)return;var k=K.key(n);if(seen[k]){dup.push(n);return}seen[k]=1;out.push(n)});return {noms:out,doublons:dup}};
// exclusions : chaque ligne = un groupe de noms séparés par , ; / + &  (exclusion mutuelle)
K.parseExcl=function(text,noms){var idx={};noms.forEach(function(n,i){idx[K.key(n)]=i});var forb=noms.map(function(){return {}}),inconnus=[];
 text.split(/\\r?\\n/).forEach(function(l){var parts=l.split(/[,;\\/+&]/).map(K.norm).filter(Boolean);if(parts.length<2)return;var ids=[];
  parts.forEach(function(p){var i=idx[K.key(p)];if(i===undefined)inconnus.push(p);else ids.push(i)});
  ids.forEach(function(a){ids.forEach(function(b){if(a!==b)forb[a][b]=1})})});
 return {interdit:forb,inconnus:inconnus}};
// existence d'un tirage valide : couplage parfait donneur -> receveur (algorithme de Kuhn)
K.possible=function(n,forb){var match=new Array(n).fill(-1);
 var try1=function(u,seen){for(var v=0;v<n;v++){if(v===u||forb[u][v]||seen[v])continue;seen[v]=1;if(match[v]<0||try1(match[v],seen)){match[v]=u;return true}}return false};
 for(var u=0;u<n;u++)if(!try1(u,{}))return false;return true};
// tirage : permutations aléatoires jusqu'à validité ; repli par retour arrière aléatoire
K.draw=function(n,forb,evitRecip,rnd,maxTries){
 if(n<2||!K.possible(n,forb))return null;
 var ok=function(p,recip){for(var i=0;i<n;i++){if(p[i]===i||forb[i][p[i]])return false;if(recip&&p[p[i]]===i)return false}return true};
 var ids=[];for(var i=0;i<n;i++)ids.push(i);
 var passes=evitRecip?[true,false]:[false];
 for(var ps=0;ps<passes.length;ps++){for(var t=0;t<(maxTries||4000);t++){var p=K.shuffle(ids,rnd);if(ok(p,passes[ps]))return {tirage:p,reciproqueEvitee:passes[ps]}}}
 // repli : construction aléatoire avec retour arrière (les règles sont satisfiables, on y arrive)
 var used={},res=new Array(n);
 var bt=function(i){if(i===n)return true;var c=K.shuffle(ids,rnd);for(var k=0;k<n;k++){var v=c[k];if(used[v]||v===i||forb[i][v])continue;used[v]=1;res[i]=v;if(bt(i+1))return true;used[v]=0}return false};
 return bt(0)?{tirage:res,reciproqueEvitee:false}:null};
K.b64=function(s){var u=unescape(encodeURIComponent(s));return btoa(u).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"")};
K.unb64=function(s){var t=s.replace(/-/g,"+").replace(/_/g,"/");while(t.length%4)t+="=";return decodeURIComponent(escape(atob(t)))};
K.lien=function(base,de,a,budget,evenement){return base+"#r="+K.b64(JSON.stringify({d:de,a:a,b:budget||"",e:evenement||""}))};
K.lire=function(hash){if(hash.indexOf("#r=")!==0)return null;try{var o=JSON.parse(K.unb64(hash.slice(3)));return typeof o.d==="string"&&typeof o.a==="string"?o:null}catch(x){return null}};
if(typeof document==="undefined"||!document.getElementById){globalThis.K=K;return}

var rnd=function(n){return K.randInt(n,function(a){crypto.getRandomValues(a)})};
var cur=null;
function show(el,on){$(el).hidden=!on}
function reveal(o,tour){ // o = {d,a,b,e}
 show("org",false);show("rev",true);$("info").hidden=true;
 $("rh").textContent=(o.e?o.e+" : ":"")+"Pige de Noël";$("rp").textContent="C'est le tour de "+o.d+". Assurez-vous que personne d'autre ne regarde l'écran.";
 $("rs").textContent="";$("rm").textContent="";$("rb").textContent="Révéler";$("rb").onclick=function(){
  if($("rs").textContent){ // cacher
   $("rs").textContent="";if(tour){tour()}else{$("rb").textContent="Révéler";$("rm").textContent=""}return}
  $("rs").textContent=o.a;$("rm").textContent=o.b?"Budget : "+o.b+".":"";$("rb").textContent=tour?"Cacher et passer au suivant":"Cacher"}}
function passTour(){var i=0,p=cur.tirage;
 var next=function(){if(i>=cur.noms.length){show("rev",false);show("org",true);$("info").hidden=false;$("note").textContent="Tout le monde a vu son résultat.";return}
  var k=i++;reveal({d:cur.noms[k],a:cur.noms[p[k]],b:cur.budget,e:cur.ev},next)};
 next()}
$("f").onsubmit=function(e){e.preventDefault();$("err").textContent="";show("res",false);
 var P=K.parseNames($("pp").value),noms=P.noms;
 if(P.doublons.length){$("err").textContent="Noms en double : "+P.doublons.join(", ")+". Ajoutez une initiale pour les distinguer.";return}
 if(noms.length<2){$("err").textContent="Il faut au moins deux participants.";return}
 if(noms.length>60){$("err").textContent="60 participants au plus.";return}
 if(noms.some(function(n){return n.length>40})){$("err").textContent="Chaque nom doit faire 40 caractères au plus.";return}
 var X=K.parseExcl($("ex").value,noms);
 if(X.inconnus.length){$("err").textContent="Dans les exclusions, ces noms ne sont pas dans la liste : "+X.inconnus.join(", ")+".";return}
 if(!K.possible(noms.length,X.interdit)){$("err").textContent="Tirage impossible avec ces exclusions : au moins une personne n'aurait personne à qui offrir un cadeau, ou deux personnes devraient se piger la même. Retirez une exclusion ou ajoutez des participants.";return}
 var r=K.draw(noms.length,X.interdit,$("nr").checked,rnd);
 if(!r){$("err").textContent="Le tirage a échoué : réessayez.";return}
 var ev=K.norm($("ev").value),bu=K.norm($("bu").value);
 cur={noms:noms,tirage:r.tirage,budget:bu,ev:ev};
 $("cnt").textContent=noms.length;$("note").textContent=$("nr").checked&&!r.reciproqueEvitee?"Les échanges directs n'ont pas pu être évités avec ces règles.":"";
 var base=location.origin+location.pathname,L=$("lks");L.textContent="";
 noms.forEach(function(n,i){var d=document.createElement("div");d.className="lk";var s=document.createElement("span");s.textContent=n;var b=document.createElement("button");b.type="button";b.textContent="Copier le lien";
  var url=K.lien(base,n,noms[r.tirage[i]],bu,ev);b.onclick=function(){try{navigator.clipboard.writeText(url).then(function(){b.textContent="Copié"},function(){b.textContent="Copie impossible"})}catch(x){b.textContent="Copie impossible"}};
  d.appendChild(s);d.appendChild(b);L.appendChild(d)});
 show("res",true)};
$("pass").onclick=function(){if(cur)passTour()};
var o=K.lire(location.hash);if(o){reveal(o,null);history.replaceState(null,"",location.pathname)}
})();
</script></body></html>`;
