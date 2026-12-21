/**
 * Le serveur MCP de tu.pitonnes.ca, à tu.pitonnes.ca/mcp : le protocole « Streamable HTTP »
 * du Model Context Protocol, SANS ÉTAT et SANS AUTHENTIFICATION, écrit à la main (pas de SDK,
 * donc pas de build : le Worker reste des fichiers concaténés, voir workers-telepitpit.tf).
 *
 * Ce que le serveur fait : chaque POST porte un message JSON-RPC et reçoit sa réponse en JSON
 * (pas de session, pas de flux SSE). initialize, ping, tools/list et tools/call ; les
 * notifications reçoivent 202. GET et DELETE : 405 (rien à écouter, rien à fermer).
 *
 * Garde-fous : taille de la requête plafonnée (MCP_TAILLE_MAX) ; débit limité par IP par le
 * binding `MCP_RL` (workers-telepitpit.tf) ; RIEN n'est gardé ni journalisé : aucun appel à la console,
 * ni stockage, ni journal d'application. La CSP des pages (HEADERS, index.js) n'est pas touchée :
 * ces réponses portent leurs propres en-têtes.
 *
 * Les outils sont dans mcp-outils.js (MCP_OUTILS). Fichier concaténé en dernier.
 */
// La catégorie de la vitrine (pages.js) est ajoutée en tête de la description : les noms des outils
// ne changent pas. La page de chaque outil est dans MCP_PAGES ; test-categories.mjs échoue si un outil
// MCP n'y figure pas.
const MCP_PAGES = {
  calculer_imc: "/imc", calculer_taxe_de_bienvenue: "/taxe-de-bienvenue", comparer_voiture_electrique_essence: "/voiture-electrique",
  comparer_frais_de_garde: "/frais-de-garde", calculer_droits_celi: "/celi", partager_facture: "/partage-facture",
  calculer_dates: "/calcul-de-dates", calculer_augmentation_loyer: "/loyer", calculer_rqap: "/rqap",
  calculer_assurance_emploi: "/assurance-emploi", calculer_allocations_enfants: "/allocations-enfants",
  calculer_remboursement_maison_neuve: "/remboursement-maison-neuve", convertir_heure_reunion: "/fuseaux-horaires",
  calculer_vacances_feries: "/vacances-feries", calculer_capacite_emprunt: "/capacite-emprunt", rembourser_carte_de_credit: "/carte-de-credit",
  comparer_chauffage_thermopompe_plinthes: "/chauffage",
  calculer_interets_composes: "/interets-composes", calculer_temperature_ressentie: "/temperature-ressentie", calculer_delais_bail: "/delais-bail",
};
const mcpDescription = (o) => {
  const page = PAGES.find((p) => p.path === MCP_PAGES[o.nom]);
  const cat = page && catDePage(page);
  return cat ? `[Catégorie : ${cat.nom}] ${o.description}` : o.description;
};

const MCP_TAILLE_MAX = 8 * 1024;
const MCP_LOT_MAX = 10;
const MCP_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const MCP_INSTRUCTIONS =
  "Petits calculateurs de tu.pitonnes.ca. Tout est calculé à la demande, rien n'est gardé. " +
  "N'appeler un outil que si la personne a donné les valeurs : ne rien inventer.";

const MCP_CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, MCP-Protocol-Version",
  "Access-Control-Max-Age": "86400",
};
const MCP_ENTETES = { ...MCP_CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

const mcpJson = (corps, status = 200, extra = {}) => new Response(JSON.stringify(corps), { status, headers: { ...MCP_ENTETES, ...extra } });
const mcpErreur = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Lit le corps en s'arrêtant au plafond. Rend le texte, ou null s'il est trop gros. */
async function mcpLireCorps(request) {
  const annonce = Number(request.headers.get("content-length"));
  if (annonce > MCP_TAILLE_MAX) return null;
  if (!request.body) return "";
  const lecteur = request.body.getReader(), morceaux = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.byteLength;
    if (total > MCP_TAILLE_MAX) { await lecteur.cancel(); return null; }
    morceaux.push(value);
  }
  const tout = new Uint8Array(total);
  let pos = 0;
  for (const m of morceaux) { tout.set(m, pos); pos += m.byteLength; }
  return new TextDecoder().decode(tout);
}

/** Traite UN message JSON-RPC. Rend la réponse, ou null pour une notification. */
function mcpMessage(msg) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg) || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return mcpErreur(msg && msg.id, -32600, "Requête JSON-RPC invalide.");
  }
  const { id, method } = msg, params = msg.params && typeof msg.params === "object" ? msg.params : {};
  if (id === undefined) return null; // notification (notifications/initialized, etc.)
  const ok = (result) => ({ jsonrpc: "2.0", id, result });
  switch (method) {
    case "initialize":
      return ok({
        protocolVersion: MCP_VERSIONS.includes(params.protocolVersion) ? params.protocolVersion : MCP_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "telepitpit", title: "tu.pitonnes.ca", version: "1.0.0" },
        instructions: MCP_INSTRUCTIONS,
      });
    case "ping":
      return ok({});
    case "tools/list":
      return ok({
        tools: MCP_OUTILS.map((o) => ({
          name: o.nom,
          description: mcpDescription(o),
          inputSchema: o.schema,
          annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        })),
      });
    case "tools/call": {
      const outil = MCP_OUTILS.find((o) => o.nom === params.name);
      if (!outil) return mcpErreur(id, -32602, `Outil inconnu : ${String(params.name).slice(0, 60)}`);
      const args = params.arguments && typeof params.arguments === "object" && !Array.isArray(params.arguments) ? params.arguments : {};
      try {
        const r = outil.executer(args);
        return ok({ content: [{ type: "text", text: r.texte }], structuredContent: r.donnees, isError: false });
      } catch (e) {
        if (!e || !e.outil) return mcpErreur(id, -32603, "Erreur interne.");
        return ok({ content: [{ type: "text", text: e.message }], isError: true });
      }
    }
    default:
      return mcpErreur(id, -32601, "Méthode inconnue.");
  }
}

async function mcpHandle(request, env) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: MCP_CORS });
  if (request.method !== "POST") {
    return mcpJson(mcpErreur(null, -32000, "Serveur sans état : utilisez POST."), 405, { Allow: "POST, OPTIONS" });
  }
  // Débit par IP. Sans binding (tests), pas de limite. La clé n'est ni gardée ni écrite.
  if (env && env.MCP_RL) {
    const { success } = await env.MCP_RL.limit({ key: request.headers.get("CF-Connecting-IP") || "inconnue" });
    if (!success) return mcpJson(mcpErreur(null, -32000, "Trop de requêtes : réessayez dans une minute."), 429, { "Retry-After": "60" });
  }
  const texte = await mcpLireCorps(request);
  if (texte === null) return mcpJson(mcpErreur(null, -32000, `Requête trop grosse (plafond ${MCP_TAILLE_MAX} octets).`), 413);
  let corps;
  try { corps = JSON.parse(texte); } catch { return mcpJson(mcpErreur(null, -32700, "JSON invalide."), 400); }
  if (Array.isArray(corps)) {
    if (corps.length === 0 || corps.length > MCP_LOT_MAX) return mcpJson(mcpErreur(null, -32600, `Lot de 1 à ${MCP_LOT_MAX} messages.`), 400);
    const reponses = corps.map(mcpMessage).filter((r) => r !== null);
    return reponses.length ? mcpJson(reponses) : new Response(null, { status: 202, headers: MCP_CORS });
  }
  const r = mcpMessage(corps);
  return r === null ? new Response(null, { status: 202, headers: MCP_CORS }) : mcpJson(r);
}
