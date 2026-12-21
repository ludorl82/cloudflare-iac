/**
 * Le calcul de l'IMC : un module PUR (aucun DOM, aucun réseau), la source unique de la page
 * /imc ET du serveur MCP (mcp.js, outil calculer_imc).
 *
 * Pas de build : Terraform concatène les fichiers (voir workers-telepitpit.tf), alors
 * le module est une fonction fermée sur elle-même. Le Worker l'appelle telle quelle ; la page
 * /imc en insère le TEXTE dans son <script> (`imcModule.toString()`), pour que le navigateur
 * exécute exactement le même code. Rien ici ne doit donc dépendre d'un autre fichier, ni de
 * `document`, ni de `window`, ni de `</script>`.
 *
 * Pour ajouter un autre outil au serveur MCP de la même façon : même patron (fonction pure
 * fermée sur elle-même, page qui l'insère), puis une entrée dans MCP_OUTILS (mcp-outils.js).
 */
function imcModule() {
  // [borne supérieure exclue, catégorie, plage affichée] : classification de l'OMS,
  // reprise par Santé Canada pour les adultes de 18 ans et plus.
  var CATS = [[18.5, "Insuffisance pondérale", "moins de 18,5"], [25, "Poids normal", "18,5 à 24,9"], [30, "Embonpoint", "25,0 à 29,9"], [35, "Obésité, classe I", "30,0 à 34,9"], [40, "Obésité, classe II", "35,0 à 39,9"], [Infinity, "Obésité, classe III", "40,0 et plus"]];

  /**
   * e = { systeme: "metrique" | "imperial", poids, taille, pieds, pouces }
   *  - métrique : poids en kg, taille en cm
   *  - impérial : poids en lb, taille = pieds + pouces
   * Rend { ok: true, imc, indice, categorie, plage } ou { ok: false, erreur }.
   * `imc` est la valeur exacte ; `indice` est la position de la catégorie dans CATS.
   */
  function calculer(e) {
    var h, w;
    if (e.systeme === "imperial") {
      h = (Number(e.pieds) * 12 + Number(e.pouces)) * 0.0254;
      w = Number(e.poids) * 0.45359237;
    } else {
      h = Number(e.taille) / 100;
      w = Number(e.poids);
    }
    var ok = isFinite(h) && isFinite(w) && h >= 0.5 && h <= 2.6 && w >= 2 && w <= 500;
    if (!ok) return { ok: false, erreur: "Vérifiez la taille et le poids : les valeurs semblent hors limites." };
    var b = w / (h * h), k = CATS.findIndex(function (c) { return b < c[0]; });
    return { ok: true, imc: b, indice: k, categorie: CATS[k][1], plage: CATS[k][2] };
  }

  return { CATS: CATS, calculer: calculer };
}
