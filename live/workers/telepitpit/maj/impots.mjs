// Mise à jour annuelle de impots-tables.js : analyseurs des sources, contrôles, générateur.
//
// Principe : le jeu de données ouvert (MashxLabz/canada-tax-data, un JSON par année) PROPOSE la table ;
// chaque champ est ensuite recoupé avec les documents OFFICIELS lus directement (ARC : page des paliers,
// T4127, T4032 de janvier, taux de l'AE et du RPC ; Finances Québec : paramètres du régime d'imposition).
// Rien n'est écrit si un contrôle échoue : le résultat est « refusé » avec les raisons, et la personne
// responsable est alertée. Revenu Québec refuse les robots : sa TP-1015.F n'est PAS lue (voir README.md).
import { egal, arr, htmlTexte, lire, nombre, nombreFr, pdfTexte } from "./lib.mjs";

export const sourcesImpots = (annee) => {
  const u = urlsImpots(annee);
  return [
    ["Jeu de données ouvert MashxLabz/canada-tax-data (CC BY 4.0), recoupé avec les documents officiels ci-dessous", "https://github.com/MashxLabz/canada-tax-data"],
    [`ARC : taux et paliers ${annee}`, u.paliers],
    ["ARC : T4127, formules de retenues (tableau 8.2 : montants personnels, surtaxe de l'Ontario) et T4032 de janvier de chaque province", "https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas.html"],
    ["ARC : taux et maximums de l'AE (Québec compris)", u.ae],
    ["ARC : cotisations au RPC", u.rpc],
    [`Finances Québec : paramètres du régime d'imposition des particuliers ${annee}`, u.financesQc(annee)],
  ];
};

export const CODES = ["QC", "ON", "AB", "BC", "MB", "NB", "NL", "NS", "PE", "SK", "NT", "NU", "YT"];
const NOMS_CRA = { Federal: "FED", Alberta: "AB", "British Columbia": "BC", Manitoba: "MB", "New Brunswick": "NB", "Newfoundland and Labrador": "NL", "Northwest Territories": "NT", "Nova Scotia": "NS", Nunavut: "NU", Ontario: "ON", "Prince Edward Island": "PE", Saskatchewan: "SK", Yukon: "YT" };

export const urlsImpots = (annee) => ({
  jeu: `https://raw.githubusercontent.com/MashxLabz/canada-tax-data/main/ca-tax-${annee}.json`,
  paliers: "https://www.canada.ca/en/revenue-agency/services/tax/individuals/tax-rates-brackets/current-year.html",
  t4127: "https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4127-payroll-deductions-formulas/t4127-jul/t4127-jul-payroll-deductions-formulas.html",
  t4032: (code) => `https://www.canada.ca/en/revenue-agency/services/forms-publications/payroll/t4032-payroll-deductions-tables/t4032${code.toLowerCase()}-jan/t4032${code.toLowerCase()}-january-general-information.html`,
  ae: "https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/payroll-deductions-contributions/employment-insurance-ei/ei-premium-rates-maximums.html",
  rpc: "https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/payroll/payroll-deductions-contributions/canada-pension-plan-cpp/cpp-contribution-rates-maximums-exemptions.html",
  financesQc: (annee) => `https://cdn-contenu.quebec.ca/cdn-contenu/adm/min/finances/publications-adm/parametres/AUTFR_RegimeImpot${annee}.pdf`,
});

// ---------- Analyseurs (source officielle brute -> chiffres normalisés) ----------

/** Page des paliers de l'ARC : { FED: [[0,.14],...], AB: [...], ... } (le Québec n'y figure pas). */
export function parseCraPaliers(html, annee) {
  const out = {};
  for (const m of html.matchAll(/<table\b[\s\S]*?<\/table>/g)) {
    const cap = /<caption[^>]*>([^<]*?)\s+rate:\s*(\d{4})\s*<\/caption>/.exec(m[0]);
    if (!cap || +cap[2] !== annee) continue;
    const code = NOMS_CRA[htmlTexte(cap[1])];
    if (!code) continue;
    const corps = /<tbody[\s\S]*?<\/tbody>/.exec(m[0]);
    if (!corps) continue;
    out[code] = [...corps[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map((r) => {
      const td = [...r[1].matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((x) => htmlTexte(x[1]));
      return [Math.floor(nombre(td[0])), arr(nombre(td[2]) / 100)];
    });
  }
  return out;
}

/** T4127, tableau 8.2 : montant personnel et taux d'indexation par territoire ; surtaxe de l'Ontario. */
export function parseT4127(html) {
  const out = {};
  let dernier = null;
  for (const r of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const td = [...r[1].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((x) => htmlTexte(x[1]));
    const code = td[0] === "Federal" ? "FED" : CODES.includes(td[0]) ? td[0] : null;
    if (!code) {
      // Les deux paliers de la surtaxe de l'Ontario suivent sur les lignes suivantes (rowspan) : « 5,818 | 0.200 », « 7,446 | 0.360 ».
      if (dernier === "ON" && /^[\d,]{4,}$/.test(td[0]) && /^0\.\d+$/.test(td[1] ?? "")) (out.ON.surtaxe ??= []).push([nombre(td[0]), +td[1]]);
      else if (td[0]) dernier = null;
      continue;
    }
    dernier = code;
    out[code] = { bpa: /^[\d,]+$/.test(td[1]) ? nombre(td[1]) : td[1], indice: td[2] && /^\d/.test(td[2]) ? nombre(td[2]) : null };
  }
  return out;
}

/** T4032 de janvier d'une province : paliers (Chart 2) et montant personnel, pour l'année donnée. */
export function parseT4032(html, annee) {
  const t = htmlTexte(html);
  const bpa = new RegExp(`For ${annee}, the .{3,60}? non.refundable basic personal tax credit is \\$([\\d,]+)`).exec(t);
  const rangs = [...t.matchAll(/([\d,]+\.\d\d) (?:([\d,]+\.\d\d)|and over) (0\.\d+) ([\d,]+)/g)].map((m) => [Math.floor(nombre(m[1])), arr(+m[3])]);
  const tableaux = [];
  for (const r of rangs) {
    if (r[0] === 0) tableaux.push([[0, r[1]]]);
    else if (tableaux.length && r[0] > tableaux.at(-1).at(-1)[0]) tableaux.at(-1).push(r); // les seuils croissent ; une ligne qui recule n'est plus un palier
  }
  return { bpa: bpa ? nombre(bpa[1]) : null, paliers: tableaux[1] ?? null }; // 0 = fédéral, 1 = provincial
}

/** Taux de l'assurance-emploi : { fed: {mie, taux}, qc: {mie, taux} } pour l'année. */
export function parseAe(html, annee) {
  const t = htmlTexte(html);
  const iq = t.lastIndexOf("Quebec EI premium rates and maximums");
  const idxF = [...t.matchAll(/Federal EI premium rates and maximums/g)].at(-1)?.index ?? -1;
  const ligne = (s) => {
    const m = new RegExp(`(?:New )?${annee} \\$([\\d,]+) ([\\d.]+) \\$([\\d,.]+) \\$([\\d,.]+)`).exec(s);
    return m ? { mie: nombre(m[1]), taux: arr(+m[2] / 100, 6), maxEmploye: nombre(m[3]) } : null;
  };
  return { fed: idxF >= 0 && iq > idxF ? ligne(t.slice(idxF, iq)) : null, qc: iq >= 0 ? ligne(t.slice(iq)) : null };
}

/** Cotisations au RPC : { ympe, exemption, taux, maxEmploye } pour l'année. */
export function parseRpc(html, annee) {
  const t = htmlTexte(html);
  const m = new RegExp(`(?:New )?${annee} \\$([\\d,]+) \\$([\\d,]+) \\$([\\d,]+) ([\\d.]+) \\$([\\d,.]+) \\$([\\d,.]+)`).exec(t);
  return m ? { ympe: nombre(m[1]), exemption: nombre(m[2]), taux: arr(+m[4] / 100, 6), maxEmploye: nombre(m[5]) } : null;
}

/** Finances Québec, « Paramètres du régime d'imposition des particuliers » (texte du PDF). */
export function parseFinancesQc(texte, annee) {
  const t = texte.replace(/\s+/g, " ");
  if (!t.includes(`${annee - 1} ${annee}`)) return null;
  const deux = (etiquette) => {
    const m = new RegExp(`${etiquette}\\s+((?:\\d{1,3}(?: \\d{3})*) (?:\\d{1,3}(?: \\d{3})*))(?= [–▪A-Za-zÀ-ÿ]|$)`).exec(t);
    if (!m) return null;
    const jetons = m[1].split(" ");
    const moitie = jetons.length / 2;
    if (!Number.isInteger(moitie)) return null;
    return { avant: nombreFr(jetons.slice(0, moitie).join("")), apres: nombreFr(jetons.slice(moitie).join("")) };
  };
  const s1 = deux("Seuil maximal de la première tranche de revenu imposable"), s2 = deux("Seuil maximal de la deuxième tranche de revenu imposable"), s3 = deux("Seuil maximal de la troisième tranche de revenu imposable"), bpa = deux("Montant personnel de base");
  if (!s1 || !s2 || !s3 || !bpa) return null;
  return { seuils: [s1.apres, s2.apres, s3.apres], seuilsAvant: [s1.avant, s2.avant, s3.avant], bpa: bpa.apres, bpaAvant: bpa.avant };
}

// ---------- Chargement des sources ----------

/** Lit toutes les sources sur le réseau. Rend { jeu, officiel, erreurs } : une source illisible n'arrête pas les autres. */
export async function chargerImpots(annee, lecteur = lire) {
  const u = urlsImpots(annee), erreurs = [], officiel = { t4032: {} };
  const essai = async (nom, f) => { try { return await f(); } catch (e) { erreurs.push(`${nom} : ${e.message}`); return null; } };
  const jeu = await essai("jeu de données", async () => JSON.parse(await lecteur(u.jeu)));
  officiel.cra = await essai("ARC, paliers", async () => parseCraPaliers(await lecteur(u.paliers), annee));
  officiel.t4127 = await essai("ARC, T4127", async () => parseT4127(await lecteur(u.t4127)));
  officiel.ae = await essai("ARC, assurance-emploi", async () => parseAe(await lecteur(u.ae), annee));
  officiel.rpc = await essai("ARC, RPC", async () => parseRpc(await lecteur(u.rpc), annee));
  officiel.financesQc = await essai("Finances Québec", async () => parseFinancesQc(pdfTexte(await lecteur(u.financesQc(annee), { binaire: true })), annee));
  for (const code of CODES.filter((c) => c !== "QC")) {
    const r = await essai(`ARC, T4032 ${code}`, async () => parseT4032(await lecteur(u.t4032(code)), annee));
    if (r) officiel.t4032[code] = r;
  }
  return { jeu, officiel, erreurs };
}

// ---------- Candidat : la table proposée par le jeu de données ----------

const paliersDuJeu = (br) => br.map((b, i) => [i === 0 ? 0 : br[i - 1].upTo, b.rate]);

export function candidatDepuisJeu(jeu, precedent, annee, jour) {
  const p = jeu.parameters, f = p.federal, T = { annee, verifie: jour, sources: sourcesImpots(annee) };
  T.federal = { brackets: paliersDuJeu(f.brackets), bpaMax: f.bpaMax, bpaMin: f.bpaMin, bpaFrom: f.bpaPhaseStart, bpaTo: f.bpaPhaseEnd, creditRate: f.lowestRate };
  T.abattementQuebec = f.abatementQC;
  T.provinces = {};
  for (const code of CODES) {
    const j = p.provinces[code], prev = precedent.provinces[code];
    if (!j || !prev) throw new Error(`province absente : ${code}`);
    const o = { nom: prev.nom, bpa: j.bpaMirrorsFederal ? "federal" : j.bpa, creditRate: j.lowestRate, brackets: paliersDuJeu(j.brackets) };
    if (j.bpaPhaseStart !== undefined) o.bpaReduit = [j.bpaPhaseStart, j.bpaPhaseEnd];
    if (code === "ON") o.surtaxe = p.onSurtax.map((s) => [s.over, s.rate]);
    T.provinces[code] = o;
  }
  T.cotisations = {
    rpc: { taux: arr(p.cpp.baseRate + p.cpp.enhRate), exemption: p.cpp.exemption, max1: p.cpp.ympe, taux2: p.cpp.cpp2Rate, max2: p.cpp.yampe },
    rrq: { taux: arr(p.qpp.baseRate + p.qpp.firstAddRate), exemption: p.qpp.exemption, max1: p.qpp.ympe, taux2: p.qpp.qpp2Rate, max2: p.qpp.yampe },
    ae: { taux: p.ei.rate, max: p.ei.mie },
    aeQc: { taux: p.eiQC.rate, max: p.eiQC.mie },
    rqap: { taux: p.qpip.rate, max: p.qpip.mie },
  };
  return T;
}

// ---------- Contrôles ----------

const dansFenetre = (x, ref, bas, haut) => ref === 0 ? x === 0 : x / ref >= bas && x / ref <= haut;
const jours = (a, b) => (Date.parse(a) - Date.parse(b)) / 86400000;

/**
 * Rend { raisons, avertissements, recoupes, nonRecoupes }. Il y a refus dès qu'une raison existe.
 * `acceptes` : écarts connus entre sources officielles, acceptés explicitement pour cette année
 * (ecarts-acceptes.json) : ils deviennent des avertissements, avec la justification.
 */
export function controlerImpots({ jeu, candidat, precedent, officiel, annee, jour, acceptes = [] }) {
  const raisons = [], avertissements = [], recoupes = [], nonRecoupes = [], notes = {};
  const sp = (x) => String(x).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const accepte = (champ) => acceptes.find((a) => a.annee === annee && a.champ === champ);
  const ecart = (champ, msg) => { const a = accepte(champ); if (a) { avertissements.push(`${msg} — accepté : ${a.raison}`); if (a.avertissement) notes[champ.split(".")[0]] = a.avertissement; } else raisons.push(`écart suspect : ${msg}`); };
  const ok = (m) => recoupes.push(m);

  // A. le jeu de données lui-même
  if (jeu.taxYear !== annee) raisons.push(`le jeu de données est pour ${jeu.taxYear}, pas ${annee}`);
  const v = Date.parse(jeu.verified);
  if (!Number.isFinite(v)) raisons.push("date « verified » du jeu illisible");
  else if (jours(jour, jeu.verified) > 200) raisons.push(`jeu de données non revérifié depuis ${Math.round(jours(jour, jeu.verified))} jours (${jeu.verified})`);
  else if (jours(jeu.verified, jour) > 1) raisons.push(`date « verified » dans le futur : ${jeu.verified}`);
  if (!/CC-BY|CC BY/i.test(String(jeu.licence ?? jeu.license ?? ""))) avertissements.push("licence du jeu de données non reconnue (attendu : CC BY 4.0)");

  // B. cohérence interne et plausibilité par rapport à la table de l'année précédente
  const tous = [["FED", candidat.federal.brackets, precedent.federal.brackets], ...CODES.map((c) => [c, candidat.provinces[c].brackets, precedent.provinces[c].brackets])];
  const ecartAnnee = annee - precedent.annee;
  for (const [code, nv, anc] of tous) {
    if (nv[0][0] !== 0 || nv.some((x, i) => i && (x[0] <= nv[i - 1][0] || x[1] <= nv[i - 1][1])) || nv.some((x) => !(x[1] > 0 && x[1] < 0.6))) { raisons.push(`${code} : paliers incohérents (seuils ou taux non croissants)`); continue; }
    if (nv.length !== anc.length) { raisons.push(`écart suspect : ${code} : le nombre de paliers passe de ${anc.length} à ${nv.length}`); continue; }
    nv.forEach((x, i) => {
      if (x[1] !== anc[i][1]) raisons.push(`écart suspect : ${code} palier ${i + 1} : taux ${anc[i][1]} → ${x[1]} (à confirmer par une source officielle avant d'accepter)`);
      if (i && ecartAnnee >= 1 && !dansFenetre(x[0], anc[i][0], 1, 1.06)) raisons.push(`écart suspect : ${code} palier ${i + 1} : seuil ${anc[i][0]} → ${x[0]} (indexation attendue entre 0 % et 6 %)`);
    });
  }
  for (const code of CODES) {
    const n = candidat.provinces[code].bpa, a = precedent.provinces[code].bpa;
    if (typeof n === "number" && typeof a === "number" && !(n > 0) ) raisons.push(`${code} : montant personnel invalide`);
    if (typeof n === "number" && typeof a === "number" && ecartAnnee >= 1 && !dansFenetre(n, a, 0.9, 1.15)) raisons.push(`écart suspect : ${code} montant personnel ${a} → ${n} (hors de la fenêtre −10 % / +15 %)`);
  }
  const c = candidat.cotisations, pc = precedent.cotisations;
  for (const [k, fen] of [["rpc", [0.9, 1.1]], ["rrq", [0.9, 1.1]]]) {
    if (!dansFenetre(c[k].max1, pc[k].max1, 1, 1.08)) raisons.push(`écart suspect : ${k} maximum des gains ${pc[k].max1} → ${c[k].max1}`);
    if (Math.abs(c[k].taux - pc[k].taux) > 0.006) raisons.push(`écart suspect : ${k} taux ${pc[k].taux} → ${c[k].taux} (plus de 0,6 point)`);
    void fen;
  }
  for (const k of ["ae", "aeQc"]) {
    if (!dansFenetre(c[k].max, pc[k].max, 1, 1.08)) raisons.push(`écart suspect : ${k} maximum assurable ${pc[k].max} → ${c[k].max}`);
    if (Math.abs(c[k].taux - pc[k].taux) > 0.0015) raisons.push(`écart suspect : ${k} taux ${pc[k].taux} → ${c[k].taux} (plus de 0,15 point)`);
  }
  if (!dansFenetre(c.rqap.max, pc.rqap.max, 1, 1.08) || Math.abs(c.rqap.taux - pc.rqap.taux) > 0.001) raisons.push(`écart suspect : RQAP ${pc.rqap.taux}/${pc.rqap.max} → ${c.rqap.taux}/${c.rqap.max}`);
  if (candidat.abattementQuebec !== precedent.abattementQuebec) raisons.push(`écart suspect : abattement du Québec ${precedent.abattementQuebec} → ${candidat.abattementQuebec}`);

  // C. recoupement avec les documents officiels
  const off = officiel;
  if (!off.cra) raisons.push("source officielle illisible : page des paliers de l'ARC");
  else {
    for (const [code, nv] of tous.map((x) => [x[0], x[1]])) {
      if (code === "QC") continue;
      const o = off.cra[code];
      if (!o) { raisons.push(`ARC : paliers de ${code} introuvables dans la page`); continue; }
      if (egal(o, nv)) ok(`${code} : paliers = page des paliers de l'ARC`);
      else ecart(`${code}.brackets`, `${code} : paliers du jeu ${JSON.stringify(nv)} ≠ page des paliers de l'ARC ${JSON.stringify(o)}`);
    }
  }
  for (const [code, t] of Object.entries(off.t4032 ?? {})) {
    if (t.paliers) { if (egal(t.paliers, candidat.provinces[code].brackets)) ok(`${code} : paliers = T4032 de janvier`); else ecart(`${code}.brackets`, `${code} : paliers du jeu ≠ T4032 de janvier ${JSON.stringify(t.paliers)}`); }
    else avertissements.push(`T4032 ${code} : paliers illisibles (mise en page changée ?)`);
  }
  if (!off.t4127) raisons.push("source officielle illisible : T4127");
  else {
    const idxF = off.t4127.FED?.indice;
    if (idxF != null && typeof candidat.federal.bpaMax === "number" && ecartAnnee === 1) {
      const attendu = Math.round(precedent.federal.bpaMax * (1 + idxF));
      if (Math.abs(attendu - candidat.federal.bpaMax) <= 1) ok(`FED : montant personnel = indexation T4127 (${idxF * 100} %)`); else raisons.push(`écart suspect : montant personnel fédéral ${candidat.federal.bpaMax}, attendu ${attendu} avec l'indexation T4127`);
    } else nonRecoupes.push("montant personnel fédéral (pas de taux d'indexation applicable)");
    for (const code of CODES.filter((x) => x !== "QC")) {
      const o = off.t4127[code], n = candidat.provinces[code].bpa;
      if (!o || typeof o.bpa !== "number" || n === "federal") { if (code === "MB" || code === "YT") nonRecoupes.push(`${code} : montant personnel (formule du T4127)`); continue; }
      if (o.bpa === n) { ok(`${code} : montant personnel = T4127`); continue; }
      const jan = off.t4032?.[code]?.bpa;
      if (jan != null && n === (jan + o.bpa) / 2) { ok(`${code} : montant personnel de l'année complète = moyenne T4032 de janvier (${jan}) et T4127 de juillet (${o.bpa})`); notes[code] = `${precedent.provinces[code].nom} : montant personnel de l'année complète, ${sp(n)} $ (${sp(jan)} $ de janvier à juin, ${sp(o.bpa)} $ de juillet à décembre, selon le T4032 et le T4127).`; }
      else ecart(`${code}.bpa`, `${code} : montant personnel du jeu ${n} ≠ T4127 ${o.bpa}` + (jan != null ? ` (janvier : ${jan})` : ""));
    }
    if (off.t4127.ON?.surtaxe) { if (egal(off.t4127.ON.surtaxe, candidat.provinces.ON.surtaxe)) ok("ON : surtaxe = T4127"); else ecart("ON.surtaxe", `ON : surtaxe du jeu ${JSON.stringify(candidat.provinces.ON.surtaxe)} ≠ T4127 ${JSON.stringify(off.t4127.ON.surtaxe)}`); }
    else raisons.push("T4127 : surtaxe de l'Ontario illisible (mise en page changée ?)");
  }
  if (!off.ae?.fed || !off.ae?.qc) raisons.push("source officielle illisible : taux de l'assurance-emploi de l'ARC");
  else {
    if (off.ae.fed.mie === c.ae.max && off.ae.fed.taux === c.ae.taux) ok("AE : taux et maximum assurable = ARC"); else ecart("ae", `AE : jeu ${c.ae.taux}/${c.ae.max} ≠ ARC ${off.ae.fed.taux}/${off.ae.fed.mie}`);
    if (off.ae.qc.mie === c.aeQc.max && off.ae.qc.taux === c.aeQc.taux) ok("AE (Québec) : taux et maximum assurable = ARC"); else ecart("aeQc", `AE Québec : jeu ${c.aeQc.taux}/${c.aeQc.max} ≠ ARC ${off.ae.qc.taux}/${off.ae.qc.mie}`);
  }
  if (!off.rpc) raisons.push("source officielle illisible : cotisations au RPC de l'ARC");
  else if (off.rpc.ympe === c.rpc.max1 && off.rpc.exemption === c.rpc.exemption && off.rpc.taux === c.rpc.taux) ok("RPC : maximum des gains, exemption et taux = ARC"); else ecart("rpc", `RPC : jeu ${c.rpc.taux}/${c.rpc.max1}/${c.rpc.exemption} ≠ ARC ${off.rpc.taux}/${off.rpc.ympe}/${off.rpc.exemption}`);
  if (!off.financesQc) raisons.push("source officielle illisible : Finances Québec (paramètres du régime d'imposition)");
  else {
    const q = candidat.provinces.QC;
    if (egal(off.financesQc.seuils, q.brackets.slice(1).map((x) => x[0]))) ok("QC : seuils des paliers = Finances Québec"); else ecart("QC.brackets", `QC : seuils du jeu ${JSON.stringify(q.brackets.slice(1).map((x) => x[0]))} ≠ Finances Québec ${JSON.stringify(off.financesQc.seuils)}`);
    if (off.financesQc.bpa === q.bpa) ok("QC : montant personnel = Finances Québec"); else ecart("QC.bpa", `QC : montant personnel du jeu ${q.bpa} ≠ Finances Québec ${off.financesQc.bpa}`);
    if (ecartAnnee === 1 && off.financesQc.bpaAvant !== precedent.provinces.QC.bpa) avertissements.push(`Finances Québec indique ${off.financesQc.bpaAvant} pour l'année précédente, la table en avait ${precedent.provinces.QC.bpa}`);
  }
  nonRecoupes.push("RPC2 (taux et plafond), RRQ (taux, maximum), RQAP (taux, maximum), taux des paliers du Québec : un seul document lisible (le jeu de données) ; Revenu Québec refuse les robots", "taux de crédit (= premier palier), seuils de la réduction du Manitoba : jeu de données seulement");
  return { raisons, avertissements, recoupes, nonRecoupes, notes };
}

// ---------- Écriture de impots-tables.js ----------

const cle = (k) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k));
function litteral(x, pad = "") {
  if (Array.isArray(x)) return "[" + x.map((v) => litteral(v, pad)).join(", ") + "]";
  if (x && typeof x === "object") {
    const e = Object.entries(x);
    return "{\n" + e.map(([k, v]) => `${pad}  ${cle(k)}: ${litteral(v, pad + "  ")},`).join("\n") + `\n${pad}}`;
  }
  return JSON.stringify(x);
}

export function ecrireImpots(T) {
  return `/**
 * Tables de /impots, /salaire-net et /reer (tu.pitonnes.ca) : TOUT ce qu'il faut changer chaque année.
 * Fichier GÉNÉRÉ par maj/maj.mjs (mise à jour annuelle, voir maj/README.md) à partir du jeu de données ouvert
 * MashxLabz/canada-tax-data, recoupé avec les documents officiels ; on peut aussi l'éditer à la main
 * (même format), puis lancer \`node live/workers/telepitpit/test-tables.mjs\`.
 *
 * Concaténé devant les autres fichiers au déploiement (live/workers-telepitpit.tf) : \`IMPOTS\` est une
 * constante globale du Worker. Barème : [[seuil inférieur du palier, taux], ...], seuil 0 en premier.
 * Les taux sont des fractions (0.14 = 14 %).
 */
const IMPOTS = ${litteral(T)};
`;
}
