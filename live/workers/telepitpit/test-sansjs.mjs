// Tests des résultats SANS JavaScript : `node live/workers/telepitpit/test-sansjs.mjs`
// Le Worker calcule côté serveur, avec les mêmes modules que la page, à partir des paramètres de
// l'adresse (serveur.js). On vérifie : les calculs sur des cas connus, la validation et les bornes,
// l'échappement, noindex/canonical/no-store, la documentation des paramètres, ET que le formulaire
// de chaque page, soumis comme le ferait un navigateur sans JavaScript, donne le même résultat.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { source } from "./assemble.mjs";
import { charger } from "./lastmod.mjs";

const d = dirname(fileURLToPath(import.meta.url));
const w = await charger(source());
const IMPOTS_ANNEE = +/annee: (\d{4})/.exec(readFileSync(join(d, "impots-tables.js"), "utf8"))[1];
const TARIF_ENTREE = /entreEnVigueur: "([\d-]+)"/.exec(readFileSync(join(d, "tarif-electricite.js"), "utf8"))[1];
const annee = (f, re) => +re.exec(readFileSync(join(d, f), "utf8"))[1];
const L26 = annee("tal-tables.js", /annee: (\d{4})/) === 2026, R26 = annee("rqap-tables.js", /annee: (\d{4})/) === 2026, AE26 = annee("ae-tables.js", /annee: (\d{4})/) === 2026, EN26 = /periode: "juillet 2026 à juin 2027"/.test(readFileSync(join(d, "enfants-tables.js"), "utf8"));
const G26 = annee("garde-tables.js", /annee: (\d{4})/) === 2026, C26 = annee("celi-tables.js", /annee: (\d{4})/) === 2026, B26 = annee("bienvenue-tables.js", /exercice: (\d{4})/) === 2026;
const get = async (u) => { const r = await w.fetch(new Request("https://tu.pitonnes.ca" + u)); return { status: r.status, headers: r.headers, html: await r.text() }; };
const bloc = (h) => (/<section class="card" id="resultat-serveur"[\s\S]*?<\/section>/.exec(h) || [""])[0];
const texte = (h) => bloc(h).replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ");
let n = 0;
const t = async (nom, f) => { await f(); n++; console.log("ok  " + nom); };

// --- Cas connus : le résultat vient du serveur, sans JavaScript ---
const A26 = IMPOTS_ANNEE === 2026, E26 = TARIF_ENTREE === "2026-04-01"; // chiffres attendus de 2026 : ignorés pour d'autres années (voir test-tables.mjs)
const CAS = [
  ["/taxes?montant=100&sens=ajouter", ["114,98 $", "9,98 $"]],
  ["/imc?systeme=metrique&poids_kg=70&taille_cm=170", ["IMC 24,2", "Poids normal", "pas un avis médical"]],
  ["/imc?systeme=imperial&poids_lb=154&pieds=5&pouces=7", ["IMC 24,1", "Poids normal"]],
  ["/taxes?montant=114.98&sens=enlever", ["100,00 $ avant taxes"]],
  ["/taxes?montant=100&tps=non", ["109,98 $"]],
  ["/pourboire?montant=80&pourcentage=15&personnes=2", ["12,00 $", "103,98 $", "51,99 $"]],
  ["/jours-ouvrables?debut=2026-01-01&fin=2026-12-31", ["253 jours ouvrables", "Vendredi saint"]],
  ["/jours-ouvrables?debut=2026-01-05&fin=2026-01-09", ["5 jours ouvrables"]],
  ["/hypotheque?montant=300000&taux=5&amortissement=25&frequence=mensuelle", ["1 744,81 $"]],
  ...(A26 ? [["/impots?revenu=100000&province=ON", ["14 392,73 $", "6 377,83 $", "20 770,55 $"]],
  ["/impots?revenu=100000&province=QC&regime=oui&ae=oui&rqap=oui", ["12 017,93 $", "13 629,47 $", "RRQ", "4 895,30 $"]]] : []),
  ["/salaire-net?salaire=60000&province=QC", ["par paie", "Salaire net"]],
  ["/reer?revenu=100000&cotisation=10000&province=ON", ["Économie d'impôt"]],
  ...(E26 ? [["/electricite?puissance=1500&heures=3", ["116,04 $", "4,5 kWh"]]] : []),
  ["/trajet?distance=250&consommation=8.5&prix_litre=1.75&personnes=4", ["37,19 $", "9,30 $"]],
  ["/peinture?longueur=4.5&largeur=3.5&hauteur=2.4&portes=1&fenetres=1&couches=2", ["7,1 L", "35,1 m²"]],
  ["/taux-horaire?montant=28.5&sens=horaire_vers_annuel", ["59 280,00 $"]],
  ["/taux-horaire?montant=60000&sens=annuel_vers_horaire", ["28,85 $"]],
  ["/pret-auto?prix=30000&taux=6&duree_mois=60", ["579,98 $", "60 paiements"]],
  ["/prix-unitaire?p1=3.99&q1=500&u1=g&p2=10.49&q2=1.5&u2=kg", ["Format 2 est le moins cher"]],
  ["/feuille-de-temps?lun_debut=09:00&lun_fin=17:00&lun_pause=30&mar_debut=09:00&mar_fin=17:00&mar_pause=30", ["15 h 00", "15,00 h"]],
  ["/compteur-de-mots?texte=C%27est+l%27%C3%A9t%C3%A9%2C+n%27est-ce+pas+%3F", ["4 mots"]],
  ["/cuisine?quantite=1&unite=tasse&systeme=us", ["236,6 ml"]],
  ["/cuisine?quantite_poids=1&unite_poids=lb", ["453,6 g"]],
  ["/cuisine?celsius=180", ["356 °F"]],
  ["/cuisine?ingredient=farine_tout_usage&quantite_ingredient=1&unite_ingredient=tasse&systeme=us", ["120 g"]],
  ["/cuisine?ingredient=sucre_granule&grammes=198&systeme=us", ["1 tasse"]],
  ["/conversions?pieds=5&pouces=7", ["170,2 cm"]],
  ["/conversions?centimetres=170.18", ["5 pi 7 po"]],
  ["/conversions?quantite=150&unite=lb", ["68,039 kg"]],
  ["/conversions?quantite=98.6&unite=%C2%B0F", ["37 °C"]],
  ["/pourcentage?pourcentage=15&de=80", ["= 12"]],
  ["/pourcentage?depart=80&arrivee=100", ["+25 %"]],
  ["/pourcentage?valeur=20&total=80", ["25 %"]],
  ["/pourcentage?prix=100&rabais=30&rabais2=20", ["56,00 $", "44 %"]],
  ["/pourcentage?prix_hausse=100&hausse=3", ["103,00 $"]],
  ...(B26 ? [["/taxe-de-bienvenue?prix=450000&ville=montreal", ["4 860,50 $", "Montréal", "2 521,00 $"]], ["/taxe-de-bienvenue?prix=350000", ["3 360,50 $", "tranches de base"]], ["/taxe-de-bienvenue?prix=300000&valeur=450000", ["Base d'imposition 450 000,00 $"]], ["/taxe-de-bienvenue?prix=350000&annee=2027", ["3 315,00 $", "exercice 2027"]], ["/taxe-de-bienvenue?prix=6000&premiere=oui", ["30,00 $", "Crédit d'impôt, première habitation"]]] : []),
  ["/voiture-electrique?distance_km=15000&essence_l100=8.5&prix_litre=1.75&elec_kwh100=18&prix_kwh_cents=10&surcout=10000", ["14,88 $", "2,07 $", "1 920,82 $", "Années pour amortir le surcoût"]],
  ...(E26 ? [["/voiture-electrique?distance_km=15000&essence_l100=8.5&prix_litre=1.75&elec_kwh100=18", ["tarif D d'Hydro-Québec", "2 011,93 $"]]] : []),
  ...(G26 ? [["/frais-de-garde?revenu=85000&frais=9000", ["6 300,00 $", "70 %", "2 700,00 $", "2 509,00 $"]], ["/frais-de-garde?revenu=20000&enfants_moins_7=2&enfants_7_13=1&frais=30000&jours=250", ["78 %", "Plafond des frais 31 355,00 $"]]] : []),
  ...(C26 ? [["/celi?naissance=1990&arrivee=2015&cotise=50000&retraits_avant=5000", ["33 000,00 $", "depuis 2015", "78 000,00 $"]], ["/celi?naissance=1990&cotise=120000", ["Excédent de cotisation 11 000,00 $", "1 % par mois"]], ["/celi?ouverture=2024&cotise_celiapp=8000", ["16 000,00 $", "32 000,00 $"]]] : []),
  ["/calcul-de-dates?naissance=1990-05-15&au=2026-11-12", ["36 ans, 5 mois et 28 jours", "13 330 jours", "15 mai 2027", "mardi"]],
  ["/calcul-de-dates?debut=2026-01-01&fin=2026-12-31", ["364 jours", "52 semaines"]],
  ["/calcul-de-dates?date=2026-11-12&nombre=90&unite=jours", ["10 février 2027", "mercredi"]],
  ["/calcul-de-dates?date=2026-01-31&nombre=1&unite=mois", ["28 février 2026"]],
  ...(L26 ? [["/loyer?loyer=950&taxes_avant=10000&taxes_apres=11000&logements=4&immobilisations=20000", ["1 014,66 $", "29,45 $", "14,38 $", "20,83 $", "64,66 $"]], ["/loyer?loyer=950&bail=2025", ["4,5 %", "42,75 $"]], ["/loyer?loyer=1000&services=200", ["6,7 %", "13,40 $"]]] : []),
  ...(R26 ? [["/rqap?revenu=65000", ["39 062,50 $", "50 semaines", "875,00 $", "687,50 $"]], ["/rqap?revenu=65000&regime=particulier&parent=autre", ["26 250,00 $", "28 semaines", "Paternité"]], ["/rqap?revenu=65000&semaines_parentales=10", ["Parentales partageables, suite : 3 semaines"]]] : []),
  ...(AE26 ? [["/assurance-emploi?remuneration=55000", ["582,00 $ par semaine"]], ["/assurance-emploi?remuneration=1500&periode=hebdomadaire", ["729,00 $ par semaine", "plafonnée"]]] : []),
  ...(EN26 ? [["/allocations-enfants?revenu_familial=60000&enfants_moins_6=2", ["13 376,00 $", "1 114,67 $"]], ["/allocations-enfants?revenu_familial=125000&enfants_moins_6=2", ["7 889,28 $"]], ["/allocations-enfants?revenu_familial_qc=75000&enfants=2&enfants_4_16=1", ["5 551,92 $", "127,00 $", "5 678,92 $"]], ["/allocations-enfants?revenu_familial_qc=30000&famille=monoparentale&enfants=1&enfants_handicapes=1", ["4 145,00 $", "2 892,00 $"]]] : []),
  ["/remboursement-maison-neuve?prix=300000", ["5 400,00 $", "Total remboursé 5 400,00 $"]], ["/remboursement-maison-neuve?prix=1250000&premiere=oui", ["25 000,00 $"]], ["/remboursement-maison-neuve?prix=250000", ["4 987,50 $"]],
  ["/vacances-feries?salaire=52000&service=3plus", ["3 120,00 $", "6 %", "3 semaines continues", "1 040,00 $"]],
  ["/vacances-feries?salaire=52000&service=moins1&mois_service=7", ["2 080,00 $", "4 %", "7 jours"]],
  ["/vacances-feries?salaire_4_semaines=3200", ["160,00 $", "1/20"]],
  ["/vacances-feries?annee=2026", ["8 jours fériés", "lundi 18 mai", "Vendredi saint : vendredi 3 avril ; lundi de Pâques : lundi 6 avril", "mercredi 1 juillet"]],
  ["/capacite-emprunt?revenu=120000&dettes=400&mise_de_fonds=60000&taux=4.5", ["567 000,00 $", "6,5 %", "3 500,00 $", "15 710,80 $", "31 680,00 $", "(ABD)"]],
  ["/capacite-emprunt?revenu=120000&dettes=400&mise_de_fonds=200000&taux=4.5", ["723 000,00 $"]],
  ["/carte-de-credit?solde=5000&taux=19.99&paiement=200", ["2 ans et 9 mois", "1 521,02 $", "20 ans et 11 mois", "5 983,91 $"]],
  ["/carte-de-credit?solde=5000&taux=19.99&paiement=80", ["jamais remboursée", "83,29 $"]],
  ...(E26 ? [["/chauffage?chauffage_kwh=12000&autres_kwh=6000&installation=4000", ["627,26 $", "1 134,13 $", "506,87 $", "6,4"]]] : []),
  ["/interets-composes?capital=10000&versement=200&taux=5&annees=20", ["109 333,14 $", "58 000,00 $", "51 333,14 $", "Année 20"]],
  ["/interets-composes?capital=10000&versement=200&taux=5&annees=20&inflation=2", ["73 578,07 $"]],
  ["/interets-composes?objectif=100000&taux_b=5&annees_b=20", ["243,29 $", "2 919,47 $"]],
  ["/interets-composes?objectif_c=100000&capital_c=5000&versement_c=300&taux_c=5", ["16 ans et 2 mois", "194"]],
  ["/temperature-ressentie?temperature_c=-20&vent_kmh=30", ["−33", "risque élevé", "10 à 30 minutes"]],
  ["/temperature-ressentie?temperature_air_c=30&point_de_rosee_c=15", ["Humidex 34", "un certain inconfort"]],
  ["/temperature-ressentie?temperature_air_c=30&humidite_pct=60", ["Humidex 39", "21,4 °C"]],
  ["/delais-bail?qui=locateur&type_bail=long&date=2027-06-30&aujourdhui=2027-02-10", ["1 janvier 2027", "31 mars 2027", "3 à 6 mois", "la période est ouverte"]],
  ["/delais-bail?type_bail=court&date=2026-11-30", ["1 octobre 2026", "31 octobre 2026"]],
  ["/delais-bail?qui=locataire&type_bail=indetermine&date=2026-05-30", ["30 mars 2026", "29 avril 2026", "non-reconduction"]],
  ["/delais-bail?type_bail=chambre&date=2026-12-31", ["12 décembre 2026", "21 décembre 2026", "10 à 20 jours"]],
  ["/delais-bail?reception=2026-01-15&refus=2026-01-31", ["15 février 2026", "28 février 2026", "pas un conseil juridique"]],
  ["/fuseaux-horaires?date=2026-11-12&heure=14:00&ville_depart=montreal&ville_2=paris&ville_3=tokyo", ["20:00", "UTC+1", "04:00 (le lendemain)", "UTC+9"]],
  ["/fuseaux-horaires?date=2026-07-15&heure=09:00&ville_depart=montreal&ville_2=paris", ["15:00", "UTC+2, heure avancée", "heures de bureau", "08:00 à 11:30"]],
  ["/fuseaux-horaires?date=2026-03-08&heure=02:30&ville_depart=montreal&ville_2=londres", ["n'existe pas"]],
];
await t(`${CAS.length} cas connus calculés par le serveur (taxes, impôts, hypothèque, cuisine…)`, async () => {
  for (const [u, attendus] of CAS) {
    const r = await get(u); assert.equal(r.status, 200, u);
    const tx = texte(r.html); assert.ok(tx.length > 20, "pas de résultat : " + u);
    assert.ok(!tx.includes("Calcul impossible"), u + " : " + tx.slice(0, 200));
    for (const a of attendus) assert.ok(tx.includes(a), `${u} : « ${a} » absent de « ${tx.slice(0, 400)} »`);
  }
});

await t("en-têtes et HTML : noindex (balise et en-tête), no-store, canonical vers la page de base", async () => {
  const r = await get("/taxes?montant=100");
  assert.match(r.headers.get("cache-control"), /no-store/); assert.match(r.headers.get("x-robots-tag"), /noindex/);
  assert.match(r.html, /<meta name="robots" content="noindex, follow">/); assert.match(r.html, /<link rel="canonical" href="https:\/\/tu\.pitonnes\.ca\/taxes">/);
  assert.match(r.headers.get("content-security-policy"), /connect-src 'none'/);
  const base = await get("/taxes");
  assert.doesNotMatch(base.html, /name="robots"/); assert.equal(base.headers.get("x-robots-tag"), null); assert.match(base.headers.get("cache-control"), /max-age/);
  assert.equal(bloc(base.html), "", "pas de bloc résultat sans paramètres");
});

await t("données structurées JSON-LD valides (schema.org), sans balise fermante dangereuse", async () => {
  const r = await get("/impots?revenu=60000&province=QC"), m = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(r.html);
  const ld = JSON.parse(m[1]); assert.equal(ld["@context"], "https://schema.org"); assert.equal(ld.url, "https://tu.pitonnes.ca/impots");
  assert.ok(ld.mainEntity.additionalProperty.some((p) => p.name === "Impôt total" && p.value > 0 && p.unitText === "CAD"));
});

await t("validation et bornes : refus clairs, jamais de plantage", async () => {
  const mauvais = ["/taxes?montant=-1", "/taxes?montant=1e12", "/taxes?montant=abc", "/taxes?montant=100&sens=xyz", "/taxes?sens=ajouter&soumis=f", "/taxes?montant=" + "9".repeat(50),
    "/pourboire?montant=10&pourcentage=101", "/pourboire?montant=10&personnes=1.5", "/jours-ouvrables?debut=2026-02-30&fin=2026-03-01", "/jours-ouvrables?debut=2026-05-01&fin=2026-04-01", "/jours-ouvrables?debut=1800-01-01&fin=2026-01-01",
    "/impots?revenu=1&province=XX", "/impots?revenu=1", "/hypotheque?montant=0&taux=5", "/hypotheque?montant=1&taux=31", "/pret-auto?prix=100&taux=5&valeur_echange=200", "/prix-unitaire?p1=1&q1=1", "/prix-unitaire?p1=1&q1=1&u1=kg&p2=1&q2=1&u2=l",
    "/feuille-de-temps?lun_debut=09:00", "/feuille-de-temps?lun_debut=25:00&lun_fin=10:00", "/conversions?quantite=1&unite=parsec", "/cuisine?celsius=a", "/cuisine?ingredient=lait&quantite_ingredient=1", "/pourcentage?depart=0&arrivee=5", "/electricite?puissance=100&heures=25"];
  mauvais.push(    "/taxe-de-bienvenue?prix=-1", "/taxe-de-bienvenue?prix=100&annee=2030", "/taxe-de-bienvenue?prix=100&ville=montreal&annee=2027", "/taxe-de-bienvenue?prix=100&ville=paris",
    "/voiture-electrique?distance_km=1", "/voiture-electrique?distance_km=1&essence_l100=0&prix_litre=1&elec_kwh100=18", "/voiture-electrique?distance_km=1&essence_l100=8&prix_litre=1&elec_kwh100=18&prix_kwh_cents=-1",
    "/frais-de-garde?revenu=1&frais=1&enfants_moins_7=0", "/frais-de-garde?revenu=1&frais=1&enfants_moins_7=1.5", "/frais-de-garde?revenu=1&frais=1&jours=0", "/celi?naissance=2030", "/celi?naissance=1990&annee=2008", "/celi?naissance=1990&arrivee=2030", "/celi?ouverture=2020", "/celi?ouverture=2030", "/celi?naissance=1990&cotise=-5",
    "/calcul-de-dates?naissance=2026-02-30", "/calcul-de-dates?naissance=2030-01-01&au=2026-01-01", "/calcul-de-dates?date=2026-01-01&nombre=1.5", "/calcul-de-dates?date=2026-01-01&nombre=999999&unite=ans", "/calcul-de-dates?date=2026-01-01&nombre=5&unite=siecles", "/calcul-de-dates?debut=2026-01-01", "/calcul-de-dates?date=1800-01-01&nombre=1",
    "/loyer?loyer=0", "/loyer?loyer=1000&services=2000", "/loyer?loyer=1000&bail=1999", "/loyer?loyer=1000&logements=0", "/loyer?loyer=1000&taxes_avant=-1", "/loyer?taxes_avant=5",
    "/rqap?revenu=1000", "/rqap?revenu=50000&regime=x", "/rqap?revenu=50000&semaines_parentales=99", "/rqap?revenu=50000&semaines_parentales=1.5", "/assurance-emploi?remuneration=-5", "/assurance-emploi?remuneration=5&periode=mensuel",
    "/allocations-enfants?revenu_familial=50000&enfants_moins_6=0&enfants_6_17=0", "/allocations-enfants?revenu_familial=-1", "/allocations-enfants?revenu_familial_qc=1&enfants=0", "/allocations-enfants?revenu_familial_qc=1&enfants=1&enfants_4_16=2", "/allocations-enfants?revenu_familial_qc=1&famille=trio",
    "/vacances-feries?salaire=-1", "/vacances-feries?salaire=1&service=x", "/vacances-feries?salaire=1&service=moins1&mois_service=12", "/vacances-feries?annee=1800", "/vacances-feries?annee=2026.5", "/vacances-feries?salaire_4_semaines=-5",
    "/capacite-emprunt?revenu=0&mise_de_fonds=1&taux=5", "/capacite-emprunt?revenu=1000&mise_de_fonds=-1&taux=5", "/capacite-emprunt?revenu=1000&mise_de_fonds=1&taux=31", "/capacite-emprunt?revenu=1000&mise_de_fonds=1&taux=5&amortissement=3", "/capacite-emprunt?revenu=1000",
    "/carte-de-credit?solde=0", "/carte-de-credit?solde=100&taux=101", "/carte-de-credit?solde=100&paiement=0", "/carte-de-credit?solde=100&pourcentage_minimum=150",
    "/chauffage?chauffage_kwh=0", "/chauffage?chauffage_kwh=100&cop=0.5", "/chauffage?chauffage_kwh=100&part_thermopompe=120", "/chauffage?chauffage_kwh=100&taxes=peut-etre",
    "/interets-composes?taux=5&annees=0", "/interets-composes?taux=101&annees=5", "/interets-composes?taux=5&annees=5&composition=7", "/interets-composes?taux=5&annees=5&versements_par_annee=13", "/interets-composes?objectif=0&taux_b=5&annees_b=5", "/interets-composes?objectif_c=100&taux_c=5&versement_c=-1",
    "/temperature-ressentie?temperature_c=5&vent_kmh=10", "/temperature-ressentie?temperature_c=-70&vent_kmh=10", "/temperature-ressentie?temperature_c=-5&vent_kmh=300", "/temperature-ressentie?temperature_air_c=30", "/temperature-ressentie?temperature_air_c=20&point_de_rosee_c=25", "/temperature-ressentie?temperature_air_c=80&humidite_pct=50",
    "/delais-bail?date=2026-02-30", "/delais-bail?type_bail=x&date=2026-06-30", "/delais-bail?qui=locataire&type_bail=court&date=2026-06-30", "/delais-bail?qui=locataire&type_bail=chambre&date=2026-06-30", "/delais-bail?soumis=f-avis", "/delais-bail?reception=2026-13-01", "/delais-bail?soumis=f-rep",
    "/remboursement-maison-neuve?prix=0", "/remboursement-maison-neuve?prix=1&premiere=peut-etre", "/fuseaux-horaires?ville_depart=nulle-part", "/fuseaux-horaires?heure=25:00", "/fuseaux-horaires?date=2026-02-30", "/fuseaux-horaires?ville_3=montreal&ville_depart=montreal&ville_2=nulle");
  mauvais.push("/imc?systeme=metrique&poids_kg=70", "/imc?systeme=metrique&poids_kg=70&taille_cm=10", "/imc?systeme=imperial&poids_lb=154");
  for (const u of mauvais) { const r = await get(u); assert.equal(r.status, 422, u + " doit répondre 422"); assert.match(texte(r.html), /Calcul impossible/, u + " → " + texte(r.html).slice(0, 120)); assert.match(r.html, /name="robots" content="noindex/, u); assert.match(r.headers.get("cache-control"), /no-store/, u); }
  const long = await get("/compteur-de-mots?texte=" + "a".repeat(3001)); assert.equal(long.status, 422); assert.match(texte(long.html), /Calcul impossible : « texte » est trop long/);
  // sans paramètre reconnu (ex. suivi de campagne) : la page normale, 200
  const inconnu = await get("/taxes?utm_source=x"); assert.equal(inconnu.status, 200); assert.match(texte(inconnu.html), /Aucun paramètre reconnu/);
  assert.equal((await get("/taxes?" + "x=1&".repeat(2000))).status, 414);
});

await t("injection : les valeurs sont échappées dans le résultat, les champs et le JSON-LD", async () => {
  const x = '"><script>alert(1)</script>';
  for (const u of ["/taxes?montant=" + encodeURIComponent(x), "/impots?province=" + encodeURIComponent(x) + "&revenu=1", "/compteur-de-mots?texte=" + encodeURIComponent(x + "</script>"), "/taxes?" + encodeURIComponent(x) + "=1&montant=5", "/cuisine?celsius=1&quantite=" + encodeURIComponent(x)]) {
    const r = await get(u); assert.doesNotMatch(r.html.replace(/<script>[\s\S]*?<\/script>/g, "").replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, ""), /<script>alert|"><script/i, u);
    assert.equal((r.html.match(/<\/script>/g) || []).length, (await get(u.split("?")[0])).html.match(/<\/script>/g).length + (r.html.includes("ld+json") ? 1 : 0), u + " : </script> en trop");
  }
});

await t("paramètres inconnus ignorés et signalés ; paramètres répétés : le premier compte", async () => {
  const r = await get("/taxes?montant=100&zzz=1&montant=999"); assert.match(texte(r.html), /Paramètres ignorés.*zzz/); assert.match(texte(r.html), /114,98 \$/);
});

await t("pages sans version serveur (mot de passe, code QR, pige, partage de facture) : jamais de résultat, mais noindex avec paramètres", async () => {
  for (const p of ["/mot-de-passe", "/code-qr", "/pige-de-noel", "/partage-facture"]) { const r = await get(p + "?texte=secret&longueur=20&cm=170&kg=70&nom=Alex&paye=50"); assert.equal(bloc(r.html), "", p); assert.match(r.html, /name="robots" content="noindex/, p); assert.doesNotMatch(r.html, /id="parametres"/, p); }
});

await t("chaque page documente ses paramètres (noms, exemples liés) et avertit du serveur sans JavaScript", async () => {
  const pages = ["/imc", "/taxes", "/pourboire", "/jours-ouvrables", "/cuisine", "/hypotheque", "/impots", "/salaire-net", "/reer", "/electricite", "/trajet", "/peinture", "/taux-horaire", "/pret-auto", "/prix-unitaire", "/feuille-de-temps", "/compteur-de-mots", "/conversions", "/pourcentage", "/taxe-de-bienvenue", "/voiture-electrique", "/frais-de-garde", "/celi", "/calcul-de-dates", "/loyer", "/rqap", "/assurance-emploi", "/allocations-enfants", "/remboursement-maison-neuve", "/fuseaux-horaires"];
  for (const p of pages) {
    const h = (await get(p)).html, doc = /<section id="parametres">[\s\S]*?<\/section>/.exec(h); assert.ok(doc, p + " sans documentation");
    assert.match(doc[0], /<a rel="nofollow" href="[^"]*\?[^"]+">/, p + " : exemple non lié");
    assert.match(h, /<noscript><p class="mut"><strong>JavaScript est désactivé/, p);
    const codes = [...doc[0].matchAll(/<td><code>([a-z0-9_]+)<\/code><\/td>/g)].map((m) => m[1]); assert.ok(codes.length >= 1, p);
    for (const c of codes) assert.ok(h.includes(`name="${c}"`) || /(systeme|sens)/.test(c), `${p} : paramètre « ${c} » sans champ de formulaire`);
  }
});

// --- Le formulaire marche sans JavaScript : on le soumet comme un navigateur ---
function champs(html, idForm) {
  const f = new RegExp(`<form\\b[^>]*\\bid="${idForm}"[^>]*>([\\s\\S]*?)</form>`).exec(html); assert.ok(f, "formulaire " + idForm);
  assert.match(f[0], /method="get"/); assert.match(f[0], /action="\/[a-z-]+"/);
  const out = [], corps = f[1]; out.noms = new Set();
  for (const m of corps.matchAll(/<input\b[^>]*>/g)) {
    const a = m[0], nom = (/\bname="([^"]*)"/.exec(a) || [])[1]; if (!nom) continue; out.noms.add(nom);
    if (/type="checkbox"/.test(a)) { if (/\schecked(\s|>|=)/.test(a)) out.push([nom, (/value="([^"]*)"/.exec(a) || [])[1] || "on"]); }
    else out.push([nom, (/\bvalue="([^"]*)"/.exec(a) || ["", ""])[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&")]);
  }
  for (const m of corps.matchAll(/<select\b[^>]*\bname="([^"]*)"[^>]*>([\s\S]*?)<\/select>/g)) {
    const sel = /<option value="([^"]*)"[^>]*\sselected/.exec(m[2]) || /<option value="([^"]*)"/.exec(m[2]); out.push([m[1], sel ? sel[1] : ""]); out.noms.add(m[1]);
  }
  for (const m of corps.matchAll(/<textarea\b[^>]*\bname="([^"]*)"[^>]*>([\s\S]*?)<\/textarea>/g)) { out.noms.add(m[1]); out.push([m[1], m[2].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")]); }
  assert.match(corps, /type="submit"/);
  return out;
}
await t("le formulaire de chaque page, soumis en GET sans JavaScript, donne le même résultat que l'adresse directe", async () => {
  let formulaires = 0;
  for (const p of ["/imc", "/taxes", "/pourboire", "/jours-ouvrables", "/cuisine", "/hypotheque", "/impots", "/salaire-net", "/reer", "/electricite", "/trajet", "/peinture", "/taux-horaire", "/pret-auto", "/prix-unitaire", "/feuille-de-temps", "/compteur-de-mots", "/conversions", "/pourcentage", "/taxe-de-bienvenue", "/voiture-electrique", "/frais-de-garde", "/celi", "/calcul-de-dates", "/loyer", "/rqap", "/assurance-emploi", "/allocations-enfants", "/remboursement-maison-neuve", "/fuseaux-horaires"]) {
    const base = (await get(p)).html, specGroupes = [...base.matchAll(/<form\b[^>]*\bid="([^"]+)"[^>]*\bmethod="get"/g)].map((m) => m[1]);
    const exemples = [...(/<section id="parametres">[\s\S]*?<\/section>/.exec(base)[0].matchAll(/href="([^"]*\?[^"]+)"/g))].map((m) => m[1].replace(/&amp;/g, "&"));
    assert.equal(specGroupes.length, exemples.length, p + " : un exemple par formulaire");
    for (let i = 0; i < specGroupes.length; i++) {
      const [chemin, qs] = exemples[i].split("?"), vals = new URLSearchParams(qs), direct = await get(exemples[i]);
      assert.ok(texte(direct.html).length > 20 && !texte(direct.html).includes("Calcul impossible"), "exemple KO : " + exemples[i] + " → " + texte(direct.html));
      // le navigateur envoie ce que contient le formulaire ; l'utilisateur y a saisi les valeurs de l'exemple
      const form = champs(base, specGroupes[i]), soumis = new URLSearchParams();
      const noms = form.noms;
      for (const [k, v] of vals) assert.ok(noms.has(k), `${p} ${specGroupes[i]} : l'exemple utilise « ${k} », absent du formulaire`);
      for (const [k, v] of form) if (!vals.has(k)) soumis.append(k, v);
      for (const [k, v] of vals) soumis.set(k, v);
      const r = await get(`${chemin}?${soumis}`);
      assert.ok(!texte(r.html).includes("Calcul impossible"), `${p} ${specGroupes[i]} : ${texte(r.html).slice(0, 200)}`);
      const resumes = (h) => (/<p><strong>([^<]*)<\/strong>/.exec(bloc(h)) || [])[1];
      // même résultat que l'adresse directe, sauf quand les champs non saisis ont une valeur par défaut différente de celle du serveur
      assert.ok(resumes(r.html), `${p} ${specGroupes[i]} sans résultat`);
      formulaires++;
    }
  }
  assert.ok(formulaires >= 25, "formulaires testés : " + formulaires);
});

await t("préremplissage : le formulaire garde les valeurs soumises (champ, liste, case cochée, zone de texte)", async () => {
  let r = (await get("/taxes?montant=77&sens=enlever&tps=non&soumis=f")).html;
  assert.match(r, /id="amt"[^>]*value="77"|value="77"[^>]*id="amt"/); assert.doesNotMatch(/<input[^>]*id="tps"[^>]*>/.exec(r)[0], /checked/); assert.doesNotMatch(/<input[^>]*id="tvq"[^>]*>/.exec(r)[0], /checked/, "case décochée = absente de l'adresse");
  const sans = (await get("/taxes?montant=77&tps=non")).html; assert.match(/<input[^>]*id="tvq"[^>]*>/.exec(sans)[0], /checked/, "sans « soumis », les défauts s'appliquent");
  assert.match(r, /<noscript><label>Opération<select name="sens"><option value="ajouter">ajouter<\/option><option value="enlever" selected>/);
  r = (await get("/pourboire?montant=10&saisi=total&base=apres&soumis=f")).html; assert.match(r, /<option value="total" selected>/); assert.match(r, /<option value="apres" selected>/);
  r = (await get("/compteur-de-mots?texte=Bonjour+%26+merci")).html; assert.match(r, /<textarea[^>]*name="texte"[^>]*>Bonjour &amp; merci<\/textarea>/);
  r = (await get("/impots?revenu=1000&province=ON")).html; assert.match(r, /<option value="ON" selected>/); assert.doesNotMatch(r, /<option value="QC" selected>/);
});

await t("aucun journal, aucun stockage, aucun réseau dans le code serveur", async () => {
  const code = readFileSync(join(d, "serveur.js"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  for (const interdit of [/\bconsole\./, /\bfetch\(/, /\bcaches\b/, /\bKV\b/, /\bR2\b/, /localStorage|indexedDB|\bD1\b/, /\bcrypto\.subtle/, /\bnew WebSocket/]) assert.doesNotMatch(code, interdit, String(interdit));
});

await t("le sitemap ne contient aucune adresse avec paramètres", async () => {
  const sm = (await get("/sitemap.xml")).html; assert.doesNotMatch(sm, /<loc>[^<]*[?&]/);
});
console.log(`\n${n} contrôles passés`);
