/**
 * GÉNÉRÉ par `python3 live/workers/telepitpit/icones/generer.py` : ne pas éditer à la main.
 * Les icônes de tu.pitonnes.ca (calculatrice, sans le doigt du logo, lisible à 16 px) : favicon.svg
 * (couleurs en dur, thème sombre par @media dans le SVG), favicon.ico (le PNG 32x32 dans un conteneur
 * ICO) et apple-touch-icon.png (180x180, fond plein). Sources et rastérisation : icones/.
 * Servies par le Worker lui-même (index.js) : aucune ressource externe.
 */
const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><style>.c{fill:#c2410c}.e{fill:#fff}.t{fill:#ffd9c4}@media (prefers-color-scheme:dark){.c{fill:#fb923c}.e{fill:#1c1917}.t{fill:#1c1917}}</style><rect class="c" x="9" y="3" width="46" height="58" rx="10"/><rect class="e" x="15" y="9" width="34" height="16" rx="4"/><g class="t"><rect x="15" y="31" width="10" height="10" rx="2.500"/><rect x="27" y="31" width="10" height="10" rx="2.500"/><rect x="39" y="31" width="10" height="10" rx="2.500"/><rect x="15" y="45" width="10" height="10" rx="2.500"/><rect x="27" y="45" width="10" height="10" rx="2.500"/><rect x="39" y="45" width="10" height="10" rx="2.500"/></g></svg>`;
const FAVICON_PNG32_B64 = "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA1ElEQVR42mNgGMzgkCOPBBCnAHEDmRikV4Jcy2uA+DsQ/6cQg8yoIcfy/1TGNaQEO9zn57Md/z9Y0EYWBulFCwkJYhyQgmz5vz+//5MLQHrRHJFCjAMaYBpAvqAUgMxAckDDqANGHUCSA2iQC0hzAJXLAfIcQGU8xBxw1EP0/92WmP8PejPAGMQGiZEqTrYDQAb8v3kEBYPESBUnPxsCfYFuIMx3pIgPXQcMeBQMeCIczYaj2XCgHJBCwyhIIalZTuVE+J3oXtKAdkwGRddsUHRO6QUAOZtAyKW0hNkAAAAASUVORK5CYII=";
const APPLE_TOUCH_B64 = "iVBORw0KGgoAAAANSUhEUgAAALQAAAC0CAYAAAA9zQYyAAAE/0lEQVR42u3cT6sObxgH8PMCLOy8AHtLOwtlZaVsrdjYn7K08wIsbKwsLZSVlRVScqSkU+Rf6hSSEg7ppJtvOoXC88yfZ+ae+Vz13f08o2s+jft3zz3X2s3De4rIVLKmCQK0CNAiQIsALUCLAC0CtAjQIkAL0CJAiwAtArQI0AK0CNAiQIsALQK0AC0C9MDZOHGgPD2/Xt7euFq2n2+WnY/vi/pZ6UV6kt6kR+kV0CPMrSN7y6Nzp8qHzbvULlnpWXqXHgI9gjw8c6x83npGZstKD9NLoAfK7aP7yqtrl0jsuNLT9BboFebO8f3l05MH9PVU6W16DPSKMG+/fExdz5Ue14h6rbZlhifzap/UtS0/qgJtzTzMmhronnYz1DBV0+7HWi37zLbmht3Sq2WfugrQ2fhXw1buAdAdxRvAcbxRBLqjsxlN6+u71+XFxbPl3smDk3m123TJlh6kF+lJ06rh7MfoQecQTZN6c/1y1W+8+tz6TG+aVO4F0C2Tk2FNMMP77zRBnXsBdMvkuOOyywxP5sWe1MsuP3IvgG6ZZc8zZ50I7GJJr5ap3AugW2bZyv/8wLpY0qtlC+gVg57zbkaT3Q+gRw4a1Hn3F2iggdZwoIHWcP0FGmj9BVqA1nCggdZwoIEGWn+BBlp/gRagNRxooDUcaKCB1l+ggdZfoAVoDQcaaA0HGmig9RdooPXXR7LiI1ljDIwxAHpo0AbN9DdoBugBQBsFtliajAIDegDQhjUulqYTSIEeALRxuv9+MjfFDPSAoA08/303o4uB50APDFp1X0ADDTTQQAMNtAIaaAU00EADDTTQQAMNNNAKaKAV0EADDTTQQAPdpL59/VK2rlwo908fWupgUv7b/Jn82fzGnK8F9EhA50RZF59i5Tf+dzptqtcCeiSg8/Tp8rvC/NbfnmhTvRbQIwKdf1K7/jvkN+d0LaBHBDrrxK7/DvnNOV0L6InP5fjb/IqpXgvoGUz2mdO1gAYaaKCBBhpooIEGGmiggQYaaKCBBhpooIEGGmiggQYaaKCBBhpooIEGGmiggQYaaKCBBhpoB/wd8AfaJ1g+wQLaR7I+kjXGwBgDYwwMmjFoBmijwIwCA9qwxrEW0EADDTTQQAOtgAZaAQ000EDbtrNtB7QXK16sePXt1bdX3w4nOZwEtOOjjo8C7YC/A/5Aj6Hhc7oW0EADDTTQQAMNNNBAAw000EADDTTQQAMNNNBAAw000EADDTTQQAMNNNBAAw000EADDTTQQAPtgL8D/kD7BMsnWED7SNZHssYYGGNgjIFBMwbNAN0yOx/fGwU2klFguRdAt8z2800TEkdSuRdAt8zbG1dJGknlXgDdMk/Pr5M0ksq9ALplNk4cIGkklXsBdAf5sHmXpoEr96AGK1WAfnTuFFEDV+4B0B2eOfi89YyqgSq97+MsyWxBJw/PHCNroErva3FSDejk1bVLdK240vOajFQF+vbRfeXTkweUrajS6/Qc6B5z5/j+sv3yMW19vxX80eP0ujYf1YHeRe1J3e+TuUbM1YLeXX5YU/ezZq5tmTEJ0L/uftjS62ZrrqbdjMmC3t2nzsa/N4rN3gCmd7XsM88C9J9nP3KIJifDctyx6XnqKVZ6kZ6kN+lRDWczZg9a5h2gBWgRoEWAFgFagBYBWgRoEaBFgBagRYAWAVoEaBGgBWgRoEWAFgFaBGgBWqS6fAdU4+tvguaG3wAAAABJRU5ErkJggg==";
// Balises à mettre dans le <head> de CHAQUE page HTML (la CSP donne img-src 'self' pour cela).
const FAVICON_LIENS = `<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">`;
const ICONES_CACHE = "public, max-age=86400";
const octetsB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** favicon.ico : en-tête ICO (1 image) + le PNG 32x32 tel quel (les navigateurs lisent les ICO à charge PNG). */
function faviconIco() {
  const png = octetsB64(FAVICON_PNG32_B64), ico = new Uint8Array(22 + png.length), v = new DataView(ico.buffer);
  v.setUint16(2, 1, true); v.setUint16(4, 1, true);               // type 1 (icône), une image
  ico[6] = 32; ico[7] = 32; v.setUint16(10, 1, true); v.setUint16(12, 32, true); // 32x32, 1 plan, 32 bits
  v.setUint32(14, png.length, true); v.setUint32(18, 22, true);   // taille et position de l'image
  ico.set(png, 22);
  return ico;
}
/** [corps, type] de l'icône servie à ce chemin, ou null. */
function iconeServie(path) {
  if (path === "/favicon.svg") return [FAVICON_SVG, "image/svg+xml; charset=utf-8"];
  if (path === "/favicon.ico") return [faviconIco(), "image/x-icon"];
  if (path === "/apple-touch-icon.png") return [octetsB64(APPLE_TOUCH_B64), "image/png"];
  return null;
}
