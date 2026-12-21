#!/usr/bin/env python3
"""Génère favicon-32.png et apple-touch-icon.png à partir des MÊMES coordonnées que favicon.svg et
touch.svg (rectangles arrondis seulement), sans service en ligne ni bibliothèque d'images :
numpy + zlib. Usage : python3 generer.py   (écrit à côté du script ; le SVG fait foi pour la forme)."""
import re, struct, zlib, pathlib
import numpy as np
ici = pathlib.Path(__file__).parent

def rects(svg, th):
    """[(x,y,w,h,rx,couleur)] dans l'ordre du SVG ; classes c/e/t -> couleurs du thème clair."""
    out = []
    hérité = None
    for m in re.finditer(r'<g([^>]*)>|<rect([^>]*)/>', svg):
        if m.group(1) is not None:  # un <g class|fill> donne sa couleur aux rects qu'il contient
            g = dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1))); hérité = g.get("class") or g.get("fill"); continue
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(2)))
        if "class" not in a and "fill" not in a: a["class"] = hérité
        out.append((float(a.get("x", 0)), float(a.get("y", 0)), float(a["width"]), float(a["height"]),
                    float(a.get("rx", 0)), (lambda k: th.get(k, k))(a.get("class") or a.get("fill"))))
    return out

def hexa(c): c = c.lstrip("#"); c = "".join(ch * 2 for ch in c) if len(c) == 3 else c; return np.array([int(c[i:i+2], 16) for i in (0, 2, 4)], float)

def rendre(svg, vb, taille, th, fond=None, ss=8):
    n = taille * ss; k = vb / n
    ys, xs = (np.mgrid[0:n, 0:n] + .5) * k
    img = np.zeros((n, n, 4))
    if fond: img[:] = [*hexa(fond), 255]
    for x, y, w, h, rx, col in rects(svg, th):
        # distance signée d'un rectangle arrondi
        qx = np.abs(xs - (x + w / 2)) - (w / 2 - rx); qy = np.abs(ys - (y + h / 2)) - (h / 2 - rx)
        d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rx
        img[d <= 0] = [*hexa(col), 255]
    # réduction par moyenne ; couleur pondérée par l'alpha (pas de liseré noir)
    r = img.reshape(taille, ss, taille, ss, 4).astype(float)
    a = r[..., 3].mean(axis=(1, 3))
    rgb = (r[..., :3] * r[..., 3:4]).mean(axis=(1, 3)) / np.maximum(a[..., None], 1e-9)
    return np.dstack([np.round(rgb), np.round(a)]).astype(np.uint8)

def png(a, chemin):
    h, w, _ = a.shape
    brut = b"".join(b"\x00" + a[i].tobytes() for i in range(h))
    bloc = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    chemin.write_bytes(b"\x89PNG\r\n\x1a\n" + bloc(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
                       + bloc(b"IDAT", zlib.compress(brut, 9)) + bloc(b"IEND", b""))

clair = {"c": "#c2410c", "e": "#ffffff", "t": "#ffd9c4"}
png(rendre((ici / "favicon.svg").read_text(), 64, 32, clair), ici / "favicon-32.png")
png(rendre((ici / "touch.svg").read_text(), 180, 180, {}, fond="#c2410c"), ici / "apple-touch-icon.png")

# --- favicon.js : le Worker n'a pas de build, les icônes sont donc embarquées (base64) dans un fichier
# concaténé (voir assemble.mjs et workers-telepitpit.tf). test-favicon.mjs vérifie qu'il est à jour.
import base64
b64 = lambda p: base64.b64encode(p.read_bytes()).decode()
svg = (ici / "favicon.svg").read_text().strip()
assert "`" not in svg and "${" not in svg
(ici.parent / "favicon.js").write_text(f'''/**
 * GÉNÉRÉ par `python3 live/workers/telepitpit/icones/generer.py` : ne pas éditer à la main.
 * Les icônes de tu.pitonnes.ca (calculatrice, sans le doigt du logo, lisible à 16 px) : favicon.svg
 * (couleurs en dur, thème sombre par @media dans le SVG), favicon.ico (le PNG 32x32 dans un conteneur
 * ICO) et apple-touch-icon.png (180x180, fond plein). Sources et rastérisation : icones/.
 * Servies par le Worker lui-même (index.js) : aucune ressource externe.
 */
const FAVICON_SVG = `{svg}`;
const FAVICON_PNG32_B64 = "{b64(ici / "favicon-32.png")}";
const APPLE_TOUCH_B64 = "{b64(ici / "apple-touch-icon.png")}";
// Balises à mettre dans le <head> de CHAQUE page HTML (la CSP donne img-src 'self' pour cela).
const FAVICON_LIENS = `<link rel="icon" href="/favicon.ico" sizes="32x32">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">`;
const ICONES_CACHE = "public, max-age=86400";
const octetsB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** favicon.ico : en-tête ICO (1 image) + le PNG 32x32 tel quel (les navigateurs lisent les ICO à charge PNG). */
function faviconIco() {{
  const png = octetsB64(FAVICON_PNG32_B64), ico = new Uint8Array(22 + png.length), v = new DataView(ico.buffer);
  v.setUint16(2, 1, true); v.setUint16(4, 1, true);               // type 1 (icône), une image
  ico[6] = 32; ico[7] = 32; v.setUint16(10, 1, true); v.setUint16(12, 32, true); // 32x32, 1 plan, 32 bits
  v.setUint32(14, png.length, true); v.setUint32(18, 22, true);   // taille et position de l'image
  ico.set(png, 22);
  return ico;
}}
/** [corps, type] de l'icône servie à ce chemin, ou null. */
function iconeServie(path) {{
  if (path === "/favicon.svg") return [FAVICON_SVG, "image/svg+xml; charset=utf-8"];
  if (path === "/favicon.ico") return [faviconIco(), "image/x-icon"];
  if (path === "/apple-touch-icon.png") return [octetsB64(APPLE_TOUCH_B64), "image/png"];
  return null;
}}
''')
