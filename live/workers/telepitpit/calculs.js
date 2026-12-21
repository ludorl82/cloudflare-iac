/**
 * Les calculs des outils de tu.pitonnes.ca : des modules PURS (aucun DOM, aucun réseau),
 * source unique de la page de l'outil ET du serveur (résultats sans JavaScript, serveur.js ;
 * serveur MCP, mcp-outils.js).
 *
 * Pas de build : Terraform concatène les fichiers (workers-telepitpit.tf). Chaque module est
 * une fonction fermée sur elle-même : le Worker l'appelle telle quelle, et la page de l'outil en
 * insère le TEXTE dans son <script> (`xxxModule.toString()`, voir withK dans outils.js), si bien
 * que le navigateur exécute exactement le même code. Rien ici ne doit donc dépendre d'un autre
 * fichier, ni de `document`, ni de `window`, ni de `</script>`. Les données annuelles (paliers
 * d'impôt, tarif d'Hydro-Québec) entrent par paramètre.
 *
 * Pour ajouter un outil : un module ici, sa page dans outils.js, une spec dans serveur.js,
 * une entrée dans pages.js.
 */

function taxesModule() {
  var K = {};
  var R = 100000,
    TPS = 5000,
    TVQ = 9975;
  K.taxes = function (c, mode, tps, tvq) {
    var rate = (tps ? TPS : 0) + (tvq ? TVQ : 0),
      p,
      t,
      a,
      b;
    if (mode === "add") {
      p = c;
      a = tps ? Math.round((p * TPS) / R) : 0;
      b = tvq ? Math.round((p * TVQ) / R) : 0;
      t = p + a + b;
    } else {
      t = c;
      p = Math.round((t * R) / (R + rate));
      var x = t - p;
      a = tps && tvq ? Math.round((p * TPS) / R) : tps ? x : 0;
      b = x - a;
    }
    return { prix: p, tps: a, tvq: b, total: p + a + b };
  };
  return K;
}

function pourboireModule() {
  var K = {};
  var R = 100000;
  K.tip = function (c, ent, base, pc, n) {
    var sub, tps, tvq, tot;
    if (ent === "avant") {
      sub = c;
      tps = Math.round((sub * 5000) / R);
      tvq = Math.round((sub * 9975) / R);
      tot = sub + tps + tvq;
    } else {
      tot = c;
      sub = Math.round((tot * R) / 114975);
      tps = Math.round((sub * 5000) / R);
      tvq = tot - sub - tps;
    }
    var b = base === "avant" ? sub : tot,
      tip = Math.round((b * pc) / 100),
      g = tot + tip;
    return {
      avant: sub,
      tps: tps,
      tvq: tvq,
      total: tot,
      pourboire: tip,
      grand: g,
      part: Math.ceil(g / n),
      partPourboire: Math.ceil(tip / n),
    };
  };
  return K;
}

function joursModule() {
  var K = {};
  var U = function (y, m, d) {
      return Date.UTC(y, m, d);
    },
    DAY = 86400000;
  var iso = function (t) {
    return new Date(t).toISOString().slice(0, 10);
  };
  K.easter = function (y) {
    var a = y % 19,
      b = Math.floor(y / 100),
      c = y % 100,
      d = Math.floor(b / 4),
      e = b % 4,
      f = Math.floor((b + 8) / 25),
      g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30,
      i = Math.floor(c / 4),
      k = c % 4,
      l = (32 + 2 * e + 2 * i - h - k) % 7,
      m = Math.floor((a + 11 * h + 22 * l) / 451),
      mo = Math.floor((h + l - 7 * m + 114) / 31),
      da = ((h + l - 7 * m + 114) % 31) + 1;
    return iso(U(y, mo - 1, da));
  };
  K.holidays = function (y, pq) {
    var E = Date.parse(K.easter(y)),
      dow = function (t) {
        return new Date(t).getUTCDay();
      },
      L = [];
    L.push([iso(U(y, 0, 1)), "Jour de l'An"]);
    L.push(pq === "lundi" ? [iso(E + DAY), "Lundi de Pâques"] : [iso(E - 2 * DAY), "Vendredi saint"]);
    var m25 = U(y, 4, 25),
      back = (dow(m25) + 6) % 7 || 7;
    L.push([iso(m25 - back * DAY), "Journée nationale des patriotes"]);
    L.push([iso(dow(U(y, 5, 24)) === 0 ? U(y, 5, 25) : U(y, 5, 24)), "Fête nationale"]);
    L.push([iso(dow(U(y, 6, 1)) === 0 ? U(y, 6, 2) : U(y, 6, 1)), "Fête du Canada"]);
    var s1 = U(y, 8, 1);
    L.push([iso(s1 + ((8 - dow(s1)) % 7) * DAY), "Fête du Travail"]);
    var o1 = U(y, 9, 1);
    L.push([iso(o1 + (((8 - dow(o1)) % 7) + 7) * DAY), "Action de grâce"]);
    L.push([iso(U(y, 11, 25)), "Noël"]);
    return L;
  };
  K.count = function (s, e, i1, i2, pq) {
    var a = Date.parse(s),
      b = Date.parse(e),
      H = {},
      ys = new Date(a).getUTCFullYear(),
      ye = new Date(b).getUTCFullYear();
    for (var y = ys; y <= ye; y++)
      K.holidays(y, pq).forEach(function (h) {
        H[h[0]] = h[1];
      });
    var n = 0,
      fer = [],
      fin = [];
    for (var t = a; t <= b; t += DAY) {
      if ((t === a && !i1) || (t === b && !i2)) continue;
      var w = new Date(t).getUTCDay(),
        k = iso(t);
      if (H[k]) {
        (w === 0 || w === 6 ? fin : fer).push([k, H[k]]);
        if (w === 0 || w === 6) continue;
        continue;
      }
      if (w !== 0 && w !== 6) n++;
    }
    return { jours: n, feries: fer, finDeSemaine: fin };
  };
  return K;
}

function cuisineModule() {
  var K = {};
  var UNITS = {
    ca: { tasse: 250, "c. à soupe": 15, "c. à thé": 5 },
    us: { tasse: 236.5882365, "c. à soupe": 14.78676478, "c. à thé": 4.92892159 },
  };
  var COMMON = { ml: 1, l: 1000, "once liquide": 29.5735296 };
  var W = { g: 1, kg: 1000, oz: 28.349523125, lb: 453.59237 };
  // [nom, grammes par tasse américaine] : King Arthur Baking, Ingredient Weight Chart ; l'eau vaut 1 g/ml.
  // Lait et huile retirés : le tableau les arrondit à 8 oz (227 g), ce qui est physiquement faux.
  var ING = [
    ["Farine tout usage", 120],
    ["Sucre granulé", 198],
    ["Cassonade tassée", 213],
    ["Sucre à glacer", 113],
    ["Beurre", 226],
    ["Miel", 336],
    ["Sirop d'érable", 312],
    ["Poudre de cacao", 84],
    ["Sel de table", 288],
    ["Riz à grain long cru", 198],
    ["Beurre d'arachide", 270],
    ["Eau (1 g/ml par définition)", 236.5882365],
  ];
  K.vol = function (q, u, sys) {
    var m = (UNITS[sys][u] || COMMON[u]) * q;
    return m;
  };
  K.tovol = function (ml, u, sys) {
    return ml / (UNITS[sys][u] || COMMON[u]);
  };
  K.poids = function (q, u) {
    return q * W[u];
  };
  K.c2f = function (c) {
    return (c * 9) / 5 + 32;
  };
  K.f2c = function (f) {
    return ((f - 32) * 5) / 9;
  };
  K.gPerMl = function (i) {
    return ING[i][1] / 236.5882365;
  };
  K.cupToG = function (i, q, u, sys) {
    return K.vol(q, u, sys) * K.gPerMl(i);
  };
  K.gToCup = function (i, g, sys) {
    return g / K.gPerMl(i) / UNITS[sys].tasse;
  };
  K.ING = ING;
  K.UNITS = UNITS;
  K.W = W;
  K.COMMON = COMMON;
  return K;
}

function hypothequeModule() {
  var K = {};
  K.pay = function (P, rate, years, freq, type) {
    var acc = /a$/.test(freq),
      n = parseInt(freq, 10),
      r = rate / 100;
    var i = type === "fixe" ? Math.pow(1 + r / 2, 2 / n) - 1 : Math.pow(1 + r / 12, 12 / n) - 1;
    var im = type === "fixe" ? Math.pow(1 + r / 2, 1 / 6) - 1 : r / 12; // taux mensuel
    var mens = im === 0 ? P / (years * 12) : (P * im) / (1 - Math.pow(1 + im, -years * 12));
    var pay, N;
    if (acc) {
      pay = mens / (n === 26 ? 2 : 4);
      N = i === 0 ? P / pay : -Math.log(1 - (P * i) / pay) / Math.log(1 + i);
    } else {
      N = years * n;
      pay = i === 0 ? P / N : (P * i) / (1 - Math.pow(1 + i, -N));
    }
    var total = pay * N;
    return { paiement: pay, periodes: N, total: total, interets: total - P, mensuel: mens, annees: N / n };
  };
  return K;
}

function trajetModule() {
  var K = {};
  K.trajet = function (d, ar, l100, prix, autres, n) {
    var km = d * (ar ? 2 : 1),
      L = (km * l100) / 100,
      ess = L * prix,
      us = (km * autres) / 100,
      t = ess + us;
    return { km: km, litres: L, essence: ess, autres: us, total: t, part: t / n, parKm: km > 0 ? t / km : 0 };
  };
  return K;
}

function peintureModule() {
  var K = {};
  K.peinture = function (lo, la, ha, po, fe, ap, af, plafond, couches, rend) {
    var brut = 2 * (lo + la) * ha,
      ouv = po * ap + fe * af,
      murs = Math.max(0, brut - ouv),
      pla = plafond ? lo * la : 0,
      net = murs + pla,
      L = (net * couches) / rend;
    return { brut: brut, ouvertures: ouv, murs: murs, plafond: pla, surface: net, litres: L, gallons: L / 3.785411784 };
  };
  return K;
}

function motDePasseModule() {
  var K = {};
  K.SETS = {
    lo: "abcdefghijklmnopqrstuvwxyz",
    up: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    di: "0123456789",
    sy: "!@#$%^&*()-_=+[]{};:,.?/~",
  };
  K.AMB = /[Il1O0]/g;
  // rnd(n) : entier uniforme dans [0, n) ; injectable pour les tests.
  K.randInt = function (n, gv) {
    var lim = Math.floor(4294967296 / n) * n,
      a = new Uint32Array(1);
    do {
      gv(a);
    } while (a[0] >= lim);
    return a[0] % n;
  };
  K.gen = function (len, sel, amb, rnd) {
    var sets = [];
    Object.keys(K.SETS).forEach(function (k) {
      if (sel[k]) {
        var s = K.SETS[k];
        if (amb) s = s.replace(K.AMB, "");
        sets.push(s);
      }
    });
    if (!sets.length || len < sets.length) return null;
    var pool = sets.join(""),
      out = [];
    sets.forEach(function (s) {
      out.push(s[rnd(s.length)]);
    });
    while (out.length < len) out.push(pool[rnd(pool.length)]);
    for (var i = out.length - 1; i > 0; i--) {
      var j = rnd(i + 1),
        t = out[i];
      out[i] = out[j];
      out[j] = t;
    }
    return { mdp: out.join(""), taille: pool.length, bits: len * Math.log2(pool.length) };
  };
  return K;
}

function prixUnitaireModule() {
  var K = {};
  var BASE = { g: 1, kg: 1000, lb: 453.59237, oz: 28.349523125, ml: 1, l: 1000, unite: 1 };
  K.prixBase = function (prix, qte, u) {
    return qte > 0 ? prix / (qte * BASE[u]) : NaN;
  }; // $ par g, par ml ou par unité
  K.comparer = function (rows) {
    var r = rows
      .map(function (x, i) {
        return { i: i, nom: x.nom, base: K.prixBase(x.prix, x.qte, x.unite) };
      })
      .filter(function (x) {
        return isFinite(x.base);
      });
    if (!r.length) return null;
    var best = r.reduce(function (a, b) {
      return b.base < a.base ? b : a;
    });
    r.forEach(function (x) {
      x.ecart = best.base > 0 ? x.base / best.base - 1 : 0;
    });
    return {
      lignes: r,
      meilleur: best.i,
      egalite:
        r.filter(function (x) {
          return Math.abs(x.base - best.base) < 1e-12;
        }).length > 1,
    };
  };
  return K;
}

function conversionsModule() {
  var K = {};
  var CATS = {
    Longueur: { m: 1, cm: 0.01, mm: 0.001, km: 1000, po: 0.0254, pi: 0.3048, verge: 0.9144, mille: 1609.344 },
    Masse: { kg: 1, g: 0.001, mg: 1e-6, lb: 0.45359237, oz: 0.028349523125, tonne: 1000, "tonne forte": 907.18474 },
    Volume: {
      L: 1,
      ml: 0.001,
      "gallon US": 3.785411784,
      "gallon impérial": 4.54609,
      "pinte US": 0.473176473,
      "pinte impériale": 0.56826125,
      "tasse US": 0.2365882365,
      "once liq. US": 0.0295735295625,
    },
    Vitesse: { "km/h": 1, "mi/h": 1.609344, "m/s": 3.6, nœud: 1.852 },
    Surface: {
      "m²": 1,
      "cm²": 0.0001,
      "km²": 1e6,
      hectare: 10000,
      "pi²": 0.09290304,
      acre: 4046.8564224,
      "po²": 0.00064516,
    },
    "Consommation (essence)": null,
  };
  K.CATS = CATS;
  K.conv = function (cat, q, u) {
    var f = CATS[cat],
      base = q * f[u],
      o = {};
    Object.keys(f).forEach(function (k) {
      o[k] = base / f[k];
    });
    return o;
  };
  K.temp = function (q, u) {
    var c = u === "°C" ? q : u === "°F" ? ((q - 32) * 5) / 9 : q - 273.15;
    return { "°C": c, "°F": (c * 9) / 5 + 32, K: c + 273.15 };
  };
  K.pieds = function (ft, inch) {
    return (ft * 12 + inch) * 2.54;
  };
  K.cmEnPieds = function (cm) {
    var t = cm / 2.54,
      ft = Math.floor(t / 12 + 1e-9);
    return { pieds: ft, pouces: t - ft * 12 };
  };
  K.l100 = function (mpgUS) {
    return 235.214583 / mpgUS;
  };
  K.mpgUS = function (l100) {
    return 235.214583 / l100;
  };
  CATS["Consommation (essence)"] = undefined;
  delete CATS["Consommation (essence)"];
  CATS["Température"] = null;
  return K;
}

function pourcentageModule() {
  var K = {};
  K.de = function (p, x) {
    return (x * p) / 100;
  };
  K.variation = function (a, b) {
    return a === 0 ? null : ((b - a) / Math.abs(a)) * 100;
  };
  K.part = function (a, b) {
    return b === 0 ? null : (a / b) * 100;
  };
  K.rabais = function (prix, r1, r2, taxes) {
    var c0 = Math.round(prix * 100),
      c = Math.round(c0 * (1 - r1 / 100) * (1 - (r2 || 0) / 100)),
      tps = taxes ? Math.round((c * 5000) / 100000) : 0,
      tvq = taxes ? Math.round((c * 9975) / 100000) : 0;
    return {
      final: c,
      economie: c0 - c,
      tps: tps,
      tvq: tvq,
      total: c + tps + tvq,
      rabaisTotal: c0 > 0 ? (1 - c / c0) * 100 : 0,
    };
  };
  K.hausse = function (prix, p) {
    var c0 = Math.round(prix * 100),
      c = Math.round(c0 * (1 + p / 100));
    return { nouveau: c, ecart: c - c0 };
  };
  return K;
}

function qrModule() {
  var K = {};
  var ECC = [
    [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28],
    [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26],
    [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30],
    [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28],
  ];
  var BLK = [
    [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8],
    [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16],
    [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20],
    [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25],
  ];
  var FMT = [1, 0, 3, 2];
  K.rawModules = function (v) {
    var r = (16 * v + 128) * v + 64;
    if (v >= 2) {
      var a = Math.floor(v / 7) + 2;
      r -= (25 * a - 10) * a - 55;
      if (v >= 7) r -= 36;
    }
    return r;
  };
  K.dataCapacity = function (v, e) {
    return Math.floor(K.rawModules(v) / 8) - ECC[e][v] * BLK[e][v];
  };
  var EXP = [],
    LOG = [];
  (function () {
    var x = 1;
    for (var i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 256) x ^= 0x11d;
    }
    for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();
  var gmul = function (a, b) {
    return a && b ? EXP[LOG[a] + LOG[b]] : 0;
  };
  function rsGen(d) {
    var g = [1];
    for (var i = 0; i < d; i++) {
      var n = g.concat([0]);
      for (var j = 0; j < g.length; j++) {
        n[j + 1] ^= gmul(g[j], EXP[i]);
      }
      g = n;
    }
    return g;
  }
  function rsRem(data, d) {
    var g = rsGen(d),
      r = [];
    for (var i = 0; i < d; i++) r.push(0);
    data.forEach(function (b) {
      var f = b ^ r.shift();
      r.push(0);
      for (var i = 0; i < d; i++) r[i] ^= gmul(g[i + 1], f);
    });
    return r;
  }
  function utf8(s) {
    var o = [];
    var e = unescape(encodeURIComponent(s));
    for (var i = 0; i < e.length; i++) o.push(e.charCodeAt(i));
    return o;
  }
  K.utf8 = utf8;
  K.qr = function (text, ecl, minVer, forcedMask) {
    var e = typeof ecl === "number" ? ecl : { L: 0, M: 1, Q: 2, H: 3 }[ecl || "M"],
      bytes = utf8(text),
      v,
      i,
      j;
    for (v = minVer || 1; v <= 20; v++) {
      var cc = v <= 9 ? 8 : 16;
      if (4 + cc + bytes.length * 8 <= K.dataCapacity(v, e) * 8) break;
    }
    if (v > 20) return null;
    var bits = [],
      put = function (val, n) {
        for (var k = n - 1; k >= 0; k--) bits.push((val >>> k) & 1);
      };
    put(4, 4);
    put(bytes.length, v <= 9 ? 8 : 16);
    bytes.forEach(function (b) {
      put(b, 8);
    });
    var cap = K.dataCapacity(v, e) * 8;
    put(0, Math.min(4, cap - bits.length));
    while (bits.length % 8) bits.push(0);
    var data = [];
    for (i = 0; i < bits.length; i += 8) {
      var b = 0;
      for (j = 0; j < 8; j++) b = b * 2 + bits[i + j];
      data.push(b);
    }
    for (var pad = 0xec; data.length < cap / 8; pad ^= 0xec ^ 0x11) data.push(pad);
    var nb = BLK[e][v],
      el = ECC[e][v],
      raw = Math.floor(K.rawModules(v) / 8),
      ns = nb - (raw % nb),
      sl = Math.floor(raw / nb),
      blocks = [],
      k = 0;
    for (i = 0; i < nb; i++) {
      var d = data.slice(k, k + sl - el + (i < ns ? 0 : 1));
      k += d.length;
      var ec = rsRem(d, el);
      if (i < ns) d.push(0);
      blocks.push(d.concat(ec));
    }
    var all = [];
    for (i = 0; i < blocks[0].length; i++)
      for (j = 0; j < nb; j++) if (i !== sl - el || j >= ns) all.push(blocks[j][i]);
    var n = v * 4 + 17,
      M = [],
      F = [];
    for (i = 0; i < n; i++) {
      M.push(new Array(n).fill(false));
      F.push(new Array(n).fill(false));
    }
    var set = function (x, y, d) {
      M[y][x] = d;
      F[y][x] = true;
    };
    for (i = 0; i < n; i++) {
      set(6, i, i % 2 === 0);
      set(i, 6, i % 2 === 0);
    }
    [
      [3, 3],
      [n - 4, 3],
      [3, n - 4],
    ].forEach(function (c) {
      for (var dy = -4; dy <= 4; dy++)
        for (var dx = -4; dx <= 4; dx++) {
          var x = c[0] + dx,
            y = c[1] + dy;
          if (x >= 0 && x < n && y >= 0 && y < n) {
            var dist = Math.max(Math.abs(dx), Math.abs(dy));
            set(x, y, dist !== 2 && dist !== 4);
          }
        }
    });
    var ap = [];
    if (v > 1) {
      var na = Math.floor(v / 7) + 2,
        st = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2;
      ap = [6];
      for (var pos = n - 7; ap.length < na; pos -= st) ap.splice(1, 0, pos);
    }
    ap.forEach(function (cy, a) {
      ap.forEach(function (cx, b) {
        if ((a === 0 && b === 0) || (a === 0 && b === ap.length - 1) || (a === ap.length - 1 && b === 0)) return;
        for (var dy = -2; dy <= 2; dy++)
          for (var dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      });
    });
    var drawFmt = function (mask) {
      var d = (FMT[e] << 3) | mask,
        r = d;
      for (var q = 0; q < 10; q++) r = (r << 1) ^ ((r >> 9) * 0x537);
      var bs = ((d << 10) | r) ^ 0x5412,
        g = function (q) {
          return (bs >> q) & 1;
        };
      for (var q = 0; q <= 5; q++) set(8, q, g(q));
      set(8, 7, g(6));
      set(8, 8, g(7));
      set(7, 8, g(8));
      for (q = 9; q < 15; q++) set(14 - q, 8, g(q));
      for (q = 0; q < 8; q++) set(n - 1 - q, 8, g(q));
      for (q = 8; q < 15; q++) set(8, n - 15 + q, g(q));
      set(8, n - 8, true);
    };
    drawFmt(0);
    if (v >= 7) {
      var r = v;
      for (i = 0; i < 12; i++) r = (r << 1) ^ ((r >> 11) * 0x1f25);
      var vb = (v << 12) | r;
      for (i = 0; i < 18; i++) {
        var bt = ((vb >> i) & 1) === 1,
          a2 = n - 11 + (i % 3),
          b2 = Math.floor(i / 3);
        set(a2, b2, bt);
        set(b2, a2, bt);
      }
    }
    var idx = 0,
      tot = all.length * 8;
    for (var right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < n; vert++)
        for (j = 0; j < 2; j++) {
          var x = right - j,
            up = ((right + 1) & 2) === 0,
            y = up ? n - 1 - vert : vert;
          if (!F[y][x] && idx < tot) {
            M[y][x] = ((all[idx >>> 3] >>> (7 - (idx & 7))) & 1) === 1;
            idx++;
          }
        }
    }
    var applyMask = function (m) {
      for (var y = 0; y < n; y++)
        for (var x = 0; x < n; x++) {
          var inv;
          switch (m) {
            case 0:
              inv = (x + y) % 2 === 0;
              break;
            case 1:
              inv = y % 2 === 0;
              break;
            case 2:
              inv = x % 3 === 0;
              break;
            case 3:
              inv = (x + y) % 3 === 0;
              break;
            case 4:
              inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
              break;
            case 5:
              inv = ((x * y) % 2) + ((x * y) % 3) === 0;
              break;
            case 6:
              inv = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
              break;
            default:
              inv = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
          }
          if (!F[y][x] && inv) M[y][x] = !M[y][x];
        }
    };
    var penalty = function () {
      var p = 0,
        y,
        x,
        run,
        c;
      for (var t = 0; t < 2; t++) {
        for (y = 0; y < n; y++) {
          run = 1;
          for (x = 1; x <= n; x++) {
            var a = t ? M[x < n ? x : 0][y] : M[y][x < n ? x : 0],
              b = t ? M[x - 1][y] : M[y][x - 1];
            if (x < n && a === b) run++;
            else {
              if (run >= 5) p += run - 2;
              run = 1;
            }
          }
        }
      }
      for (y = 0; y < n - 1; y++)
        for (x = 0; x < n - 1; x++) {
          c = M[y][x];
          if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) p += 3;
        }
      var pat = [true, false, true, true, true, false, true, false, false, false, false],
        pat2 = pat.slice().reverse();
      var has = function (get, at, pt) {
        for (var q = 0; q < 11; q++) if (get(at + q) !== pt[q]) return false;
        return true;
      };
      for (y = 0; y < n; y++)
        for (x = 0; x <= n - 11; x++) {
          if (
            has(
              function (q) {
                return M[y][q];
              },
              x,
              pat,
            )
          )
            p += 40;
          if (
            has(
              function (q) {
                return M[y][q];
              },
              x,
              pat2,
            )
          )
            p += 40;
          if (
            has(
              function (q) {
                return M[q][y];
              },
              x,
              pat,
            )
          )
            p += 40;
          if (
            has(
              function (q) {
                return M[q][y];
              },
              x,
              pat2,
            )
          )
            p += 40;
        }
      var dark = 0;
      for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (M[y][x]) dark++;
      var k2 = Math.ceil(Math.abs(dark * 20 - n * n * 10) / (n * n)) - 1;
      p += Math.max(0, k2) * 10;
      return p;
    };
    var best = forcedMask,
      bp = Infinity;
    if (best === undefined) {
      for (var m = 0; m < 8; m++) {
        applyMask(m);
        drawFmt(m);
        var pp = penalty();
        if (pp < bp) {
          bp = pp;
          best = m;
        }
        applyMask(m);
      }
    }
    applyMask(best);
    drawFmt(best);
    return { version: v, size: n, mask: best, modules: M };
  };
  K.wifi = function (ssid, pass, sec, cache) {
    var BS = String.fromCharCode(92),
      SP = ';,:"' + BS,
      esc = function (s) {
        var o = "";
        String(s)
          .split("")
          .forEach(function (ch) {
            if (SP.indexOf(ch) >= 0) o += BS;
            o += ch;
          });
        return o;
      };
    return (
      "WIFI:T:" +
      (sec === "nopass" ? "nopass" : sec) +
      ";S:" +
      esc(ssid) +
      ";" +
      (sec === "nopass" ? "" : "P:" + esc(pass) + ";") +
      (cache ? "H:true;" : "") +
      ";"
    );
  };
  return K;
}

function tauxHoraireModule() {
  var K = {};
  K.annuel = function (taux, h, s) {
    return taux * h * s;
  };
  K.horaire = function (annuel, h, s) {
    return h * s > 0 ? annuel / (h * s) : NaN;
  };
  K.periodes = function (annuel, h) {
    return { annuel: annuel, mensuel: annuel / 12, deuxSem: annuel / 26, semaine: annuel / 52, quinzaine: annuel / 24 };
  };
  return K;
}

function pretAutoModule() {
  var K = {};
  K.pret = function (prix, acompte, echange, taux, mois, freq, taxes) {
    var base = Math.max(0, prix - echange),
      tps = taxes ? Math.round(((base * 5000) / 100000) * 100) / 100 : 0,
      tvq = taxes ? Math.round(((base * 9975) / 100000) * 100) / 100 : 0;
    var achat = prix + tps + tvq - echange,
      fin = Math.max(0, achat - acompte),
      n = Math.round((mois * freq) / 12),
      i = taux / 100 / freq;
    var pay = fin === 0 ? 0 : i === 0 ? fin / n : (fin * i) / (1 - Math.pow(1 + i, -n)),
      total = pay * n;
    return {
      taxes: tps + tvq,
      achat: achat,
      finance: fin,
      paiement: pay,
      paiements: n,
      total: total,
      interets: total - fin,
      coutTotal: total + acompte + echange,
    };
  };
  return K;
}

function feuilleDeTempsModule() {
  var K = {};
  K.min = function (s) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(s || "");
    return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
  };
  K.duree = function (d, f, p) {
    var a = K.min(d),
      b = K.min(f);
    if (a === null || b === null) return null;
    var x = b - a;
    if (x < 0) x += 1440;
    x -= p || 0;
    return x < 0 ? null : x;
  };
  K.hm = function (m) {
    return Math.floor(m / 60) + " h " + ("0" + (m % 60)).slice(-2);
  };
  K.dec = function (m) {
    return Math.round((m / 60) * 100) / 100;
  };
  K.semaine = function (jours, seuilH, taux) {
    var tot = 0,
      det = [];
    jours.forEach(function (j) {
      var m = K.duree(j.d, j.f, j.p);
      det.push(m);
      if (m !== null) tot += m;
    });
    var seuil = seuilH * 60,
      sup = Math.max(0, tot - seuil);
    return { minutes: tot, details: det, supMinutes: sup, reg: tot - sup, brut: taux > 0 ? K.dec(tot) * taux : null };
  };
  return K;
}

function compteurDeMotsModule() {
  var K = {};
  K.stats = function (t) {
    var tok = t.split(/\s+/).filter(function (x) {
        return /[\p{L}\p{N}]/u.test(x);
      }),
      sym = Array.from(t),
      sp = sym.filter(function (c) {
        return /\s/.test(c);
      }).length,
      ph = (t.match(/[^.!?…]+[.!?…]*/g) || []).filter(function (x) {
        return /[\p{L}\p{N}]/u.test(x);
      }).length,
      par = t.split(/\n\s*\n/).filter(function (x) {
        return /[\p{L}\p{N}]/u.test(x);
      }).length,
      lig = t === "" ? 0 : t.split(/\r?\n/).length;
    return {
      mots: tok.length,
      car: sym.length,
      sansEsp: sym.length - sp,
      phrases: ph,
      paragraphes: par,
      lignes: lig,
      lecture: tok.length / 238,
      parole: tok.length / 150,
    };
  };
  K.duree = function (min) {
    if (min <= 0) return "0 s";
    var s = Math.round(min * 60);
    if (s < 60) return s + " s";
    var m = Math.floor(s / 60);
    return m + " min " + ("0" + (s % 60)).slice(-2) + " s";
  };
  return K;
}

function taxlibModule(T0) {
  var K = {};
  var T = T0;
  K.T = T;
  K.brackets = function (br, x) {
    var t = 0;
    for (var i = 0; i < br.length; i++) {
      var hi = i + 1 < br.length ? br[i + 1][0] : Infinity;
      if (x > br[i][0]) t += (Math.min(x, hi) - br[i][0]) * br[i][1];
    }
    return t;
  };
  K.bpaFed = function (x) {
    var f = T.federal;
    if (x <= f.bpaFrom) return f.bpaMax;
    if (x >= f.bpaTo) return f.bpaMin;
    return f.bpaMax - ((f.bpaMax - f.bpaMin) * (x - f.bpaFrom)) / (f.bpaTo - f.bpaFrom);
  };
  K.bpaProv = function (p, x) {
    var P = T.provinces[p];
    if (P.bpa === "federal") return K.bpaFed(x);
    if (P.bpaReduit) {
      var a = P.bpaReduit[0],
        b = P.bpaReduit[1];
      return x <= a ? P.bpa : x >= b ? 0 : P.bpa * (1 - (x - a) / (b - a));
    }
    return P.bpa;
  };
  K.fed = function (p, x) {
    var t = Math.max(0, K.brackets(T.federal.brackets, x) - K.bpaFed(x) * T.federal.creditRate);
    return p === "QC" ? t * (1 - T.abattementQuebec) : t;
  };
  K.prov = function (p, x) {
    var P = T.provinces[p],
      t = Math.max(0, K.brackets(P.brackets, x) - K.bpaProv(p, x) * P.creditRate);
    if (P.surtaxe) {
      var base = t;
      P.surtaxe.forEach(function (s) {
        t += Math.max(0, base - s[0]) * s[1];
      });
    }
    return t;
  };
  K.total = function (p, x) {
    return K.fed(p, x) + K.prov(p, x);
  };
  K.cotis = function (p, x, o) {
    var C = T.cotisations,
      qc = p === "QC",
      r = {};
    var pl = function (c, lo, hi) {
      return Math.max(0, Math.min(x, hi) - lo) * c;
    };
    var q = qc ? C.rrq : C.rpc;
    r.regime = Math.round((pl(q.taux, q.exemption, q.max1) + pl(q.taux2, q.max1, q.max2)) * 100) / 100;
    var a = qc ? C.aeQc : C.ae;
    r.ae = Math.round(Math.min(x, a.max) * a.taux * 100) / 100;
    r.rqap = qc ? Math.round(Math.min(x, C.rqap.max) * C.rqap.taux * 100) / 100 : 0;
    var s = 0;
    if (o.regime) s += r.regime;
    if (o.ae) s += r.ae;
    if (o.rqap && qc) s += r.rqap;
    r.somme = s;
    return r;
  };
  K.calc = function (p, x) {
    var f = K.fed(p, x),
      v = K.prov(p, x),
      t = f + v,
      m = K.total(p, x + 1) - t;
    return { federal: f, provincial: v, total: t, moyen: x > 0 ? t / x : 0, marginal: m };
  };
  return K;
}

function reerModule(T0) {
  var K = taxlibModule(T0);
  K.reer = function (p, x, c) {
    var cc = Math.min(Math.max(c, 0), x),
      a = K.total(p, x),
      b = K.total(p, x - cc);
    return {
      cotisation: cc,
      avant: a,
      apres: b,
      economie: a - b,
      taux: cc > 0 ? (a - b) / cc : 0,
      marginal: K.calc(p, x).marginal,
    };
  };
  return K;
}

function electriciteModule(D0) {
  var K = {};
  var D = D0;
  K.D = D;
  K.cout = function (w, h, n, cents, taxes) {
    var kwh = (w / 1000) * h * n,
      c = (kwh * cents) / 100,
      f = taxes ? 1.14975 : 1;
    return { kwhJour: kwh, jour: c * f, mois: (c * f * 365) / 12, an: c * f * 365 };
  };
  return K;
}

// Unités du convertisseur, par type de mesure : [type, unité]. Sert à la page (liste déroulante)
// et au serveur (le type se déduit de l'unité).
function conversionsUnites() {
  var K = conversionsModule(), o = [];
  Object.keys(K.CATS).forEach(function (c) {
    if (K.CATS[c]) Object.keys(K.CATS[c]).forEach(function (u) { o.push([c, u]); });
  });
  o.push(["Température", "°C"], ["Température", "°F"], ["Température", "K"]);
  o.push(["Consommation d'essence", "L/100 km"], ["Consommation d'essence", "mi/gal US"], ["Consommation d'essence", "mi/gal imp."]);
  return o;
}

/* ======================= Lot 1 : six outils de plus ======================= */

// Taxe de bienvenue (droits de mutation immobilière). B0 = BIENVENUE (bienvenue-tables.js).
function bienvenueModule(B0) {
  var K = {};
  K.B = B0;
  K.annees = function () {
    return Object.keys(B0.annees).map(Number).sort();
  };
  // Tranches de l'exercice : [[plafond (null = sans limite), taux], …] ; null si la grille n'est pas publiée.
  K.tranches = function (ville, annee) {
    var a = B0.annees[annee];
    if (!a) return null;
    if (ville === "montreal") return a.montreal || null;
    return [[a.seuils[0], 0.005], [a.seuils[1], 0.01], [null, 0.015]];
  };
  K.droit = function (base, tr) {
    var bas = 0, total = 0, lignes = [];
    for (var i = 0; i < tr.length; i++) {
      var haut = tr[i][0], fin = haut === null ? base : Math.min(base, haut);
      if (fin > bas) {
        var m = (fin - bas) * tr[i][1];
        lignes.push({ de: bas, a: fin, taux: tr[i][1], montant: m });
        total += m;
      }
      if (haut === null) break;
      bas = haut;
    }
    return { total: Math.round(total * 100) / 100, lignes: lignes };
  };
  // Crédit d'impôt remboursable (première habitation) : remboursement complet des premiers 5 000 $ de droits,
  // puis 25 % de l'excédent (jusqu'à 3 500 $ d'excédent), soit 5 875 $ au plus.
  K.credit = function (droit) {
    var c = B0.credit;
    var r = Math.min(droit, c.exoneration) + c.taux * Math.min(Math.max(droit - c.exoneration, 0), c.plafondTranche);
    return Math.round(Math.min(r, c.maximum) * 100) / 100;
  };
  K.calcul = function (o) {
    var tr = K.tranches(o.ville, o.annee);
    if (!tr) return { ok: false, erreur: "La grille de cette ville pour " + o.annee + " n'est pas encore publiée." };
    if (!(o.prix >= 0)) return { ok: false, erreur: "Le prix doit être un nombre positif." };
    var base = Math.max(o.prix, o.valeur > 0 ? o.valeur : 0), d = K.droit(base, tr);
    var credit = o.premiere ? K.credit(d.total) : 0;
    return { ok: true, base: base, droit: d.total, lignes: d.lignes, credit: credit, net: Math.round((d.total - credit) * 100) / 100, tauxMoyen: base > 0 ? d.total / base : 0 };
  };
  return K;
}

// Voiture électrique ou à essence : coût au 100 km et par année. Les taxes de l'électricité : TPS 5 % + TVQ 9,975 %.
function voitureModule() {
  var K = {};
  K.FACT_TAXES = 1.14975;
  K.calcul = function (o) {
    var f = o.taxes ? K.FACT_TAXES : 1;
    var ess100 = (o.l100 * o.prixL), el100 = ((o.kwh100 * o.cents) / 100) * f;
    var essAn = (ess100 * o.km) / 100, elAn = (el100 * o.km) / 100, eco = essAn - elAn;
    var annees = o.surcout > 0 && eco > 0 ? o.surcout / eco : null;
    return { ess100: ess100, el100: el100, essAn: essAn, elAn: elAn, economie: eco, economie100: ess100 - el100, annees: annees, ratio: ess100 > 0 ? el100 / ess100 : 0, kwhAn: (o.kwh100 * o.km) / 100, litresAn: (o.l100 * o.km) / 100 };
  };
  return K;
}

// Frais de garde : crédit d'impôt du Québec selon le revenu familial, comparé au tarif d'un CPE. G0 = GARDE.
function gardeModule(G0) {
  var K = {};
  K.G = G0;
  K.taux = function (rev) {
    for (var i = 0; i < G0.paliers.length; i++) if (rev <= G0.paliers[i][0]) return G0.paliers[i][1];
    return G0.tauxMin;
  };
  K.credit = function (rev, moins7, autres, frais) {
    var plafond = moins7 * G0.plafonds.moins7 + autres * G0.plafonds.autre;
    var admis = Math.min(frais, plafond), taux = K.taux(rev), credit = admis * taux;
    return { plafond: plafond, admis: admis, taux: taux, credit: credit, net: frais - credit };
  };
  K.cpe = function (n, jours) {
    var an = G0.cpe.tarifJour * jours * n;
    return { annuel: an, mensuel: an / 12 };
  };
  K.comparer = function (o) {
    var c = K.credit(o.revenu, o.moins7, o.autres, o.frais), e = K.cpe(o.moins7 + o.autres, o.jours);
    return { credit: c, cpe: e, ecart: c.net - e.annuel };
  };
  return K;
}

// CELI et CELIAPP. C0 = CELI (celi-tables.js).
function celiModule(C0) {
  var K = {};
  K.C = C0;
  K.debut = function (naissance, arrivee) {
    var premiere = 2009;
    return Math.max(premiere, naissance + 18, arrivee || 0);
  };
  K.plafond = function (annee) {
    return C0.plafonds[annee] !== undefined ? C0.plafonds[annee] : null;
  };
  // Droits de cotisation au CELI. cotise : tout ce qui a été cotisé jusqu'à aujourd'hui (cette année comprise) ;
  // retraitsAvant : retraits faits les années précédentes (rendus au 1er janvier suivant) ; retraitsCetteAnnee : rendus au 1er janvier prochain.
  K.droits = function (o) {
    var debut = K.debut(o.naissance, o.arrivee), cumul = 0, lignes = [];
    for (var y = debut; y <= o.annee; y++) {
      var p = K.plafond(y);
      if (p === null) return { ok: false, erreur: "Le plafond de " + y + " n'est pas dans la table." };
      cumul += p;
      lignes.push({ annee: y, plafond: p, cumul: cumul });
    }
    var disponibles = cumul - o.cotise + o.retraitsAvant;
    return {
      ok: true,
      debut: debut,
      cumul: cumul,
      lignes: lignes,
      plafondAnnee: K.plafond(o.annee),
      disponibles: disponibles,
      surplus: disponibles < 0 ? -disponibles : 0,
      auPremierJanvier: disponibles + o.retraitsCetteAnnee,
    };
  };
  // CELIAPP : estimation prudente (les cotisations sont supposées faites le plus tôt possible : le report est alors le plus faible).
  K.celiapp = function (o) {
    var a = C0.celiapp, reste = o.cotise, avant = 0, report = 0, room = 0, c = 0, lignes = [];
    if (o.ouverture < a.depuis) return { ok: false, erreur: "Le CELIAPP existe depuis " + a.depuis + "." };
    for (var y = o.ouverture; y <= o.annee; y++) {
      room = Math.min(a.annuel + report, a.vie - avant);
      if (room < 0) room = 0;
      c = Math.min(room, reste);
      reste -= c;
      lignes.push({ annee: y, droits: room, cotise: c });
      avant += c;
      report = Math.min(a.report, room - c);
    }
    return { ok: true, droitsAnnee: room, cotiseAnnee: c, disponibles: Math.max(0, room - c), restantVie: Math.max(0, a.vie - avant), excedent: reste, lignes: lignes };
  };
  return K;
}

// Partage de facture : qui doit combien à qui, avec le MINIMUM de virements. Tout en cents entiers.
// personnes : [{ nom, paye (en $), poids (facultatif, 1 par défaut) }].
function partageModule() {
  var K = {};
  K.MAX = 16;
  // Répartit `total` (cents) selon les poids, au plus grand reste : la somme des parts est exacte.
  K.parts = function (total, poids) {
    var s = poids.reduce(function (a, b) { return a + b; }, 0), brut = poids.map(function (w) { return (total * w) / s; });
    var parts = brut.map(Math.floor), reste = total - parts.reduce(function (a, b) { return a + b; }, 0);
    brut.map(function (b, i) { return [b - Math.floor(b), i]; }).sort(function (a, b) { return b[0] - a[0] || a[1] - b[1]; }).slice(0, reste).forEach(function (x) { parts[x[1]]++; });
    return parts;
  };
  K.calculer = function (personnes) {
    var n = personnes.length;
    if (n < 2) return { ok: false, erreur: "Il faut au moins deux personnes." };
    if (n > K.MAX) return { ok: false, erreur: "Au plus " + K.MAX + " personnes." };
    var paye = personnes.map(function (p) { return Math.round(p.paye * 100); });
    var poids = personnes.map(function (p) { return p.poids === undefined ? 1 : p.poids; });
    if (poids.some(function (w) { return !(w > 0); })) return { ok: false, erreur: "Les parts doivent être des nombres positifs." };
    var total = paye.reduce(function (a, b) { return a + b; }, 0);
    if (total <= 0) return { ok: false, erreur: "Personne n'a rien payé : il n'y a rien à partager." };
    var dues = K.parts(total, poids), solde = paye.map(function (x, i) { return x - dues[i]; }); // > 0 : on lui doit
    var idx = [];
    solde.forEach(function (s, i) { if (s !== 0) idx.push(i); });
    var m = idx.length, virements = [];
    if (m > 0) {
      // Découpe en le plus grand nombre de groupes de somme nulle : chaque groupe de k personnes se règle en k-1 virements.
      var N = 1 << m, somme = new Int32Array(N), dp = new Int8Array(N), choix = new Int8Array(N);
      for (var mask = 1; mask < N; mask++) {
        var low = 31 - Math.clz32(mask & -mask);
        somme[mask] = somme[mask & (mask - 1)] + solde[idx[low]];
        var best = -1, bi = 0;
        for (var b = 0; b < m; b++) {
          if (mask & (1 << b)) { var v = dp[mask ^ (1 << b)]; if (v > best) { best = v; bi = b; } }
        }
        dp[mask] = best + (somme[mask] === 0 ? 1 : 0);
        choix[mask] = bi;
      }
      var ordre = [], cur = N - 1;
      while (cur) { ordre.push(choix[cur]); cur ^= 1 << choix[cur]; }
      ordre.reverse();
      var groupe = [], s = 0;
      ordre.forEach(function (b) {
        groupe.push(idx[b]);
        s += solde[idx[b]];
        if (s === 0) {
          var cr = groupe.filter(function (i) { return solde[i] > 0; }).map(function (i) { return [i, solde[i]]; });
          var de = groupe.filter(function (i) { return solde[i] < 0; }).map(function (i) { return [i, -solde[i]]; });
          while (cr.length && de.length) {
            cr.sort(function (a, b) { return b[1] - a[1]; });
            de.sort(function (a, b) { return b[1] - a[1]; });
            var x = Math.min(cr[0][1], de[0][1]);
            virements.push({ de: de[0][0], a: cr[0][0], cents: x });
            cr[0][1] -= x;
            de[0][1] -= x;
            if (cr[0][1] === 0) cr.shift();
            if (de[0][1] === 0) de.shift();
          }
          groupe = [];
        }
      });
    }
    return { ok: true, totalCents: total, dues: dues, paye: paye, solde: solde, virements: virements };
  };
  return K;
}

// Calcul de dates (calendrier grégorien, dates « AAAA-MM-JJ », sans heure ni fuseau).
function datesModule() {
  var K = {};
  var JS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  K.parse = function (s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || "");
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null;
  };
  K.fmt = function (d) {
    return d.getUTCFullYear() + "-" + String(d.getUTCMonth() + 1).padStart(2, "0") + "-" + String(d.getUTCDate()).padStart(2, "0");
  };
  K.jourSemaine = function (d) {
    return JS[d.getUTCDay()];
  };
  var JOUR = 86400000;
  K.jours = function (a, b) {
    return Math.round((b.getTime() - a.getTime()) / JOUR);
  };
  var dansMois = function (an, mois) {
    return new Date(Date.UTC(an, mois + 1, 0)).getUTCDate();
  };
  // Écart en années, mois et jours complets entre a et b (a ≤ b) : on avance de a par mois entiers sans dépasser b ;
  // un jour qui n'existe pas dans le mois d'arrivée (29, 30, 31) est ramené à la fin de ce mois.
  var plusMois = function (a, m) {
    var tm = a.getUTCMonth() + m, an = a.getUTCFullYear() + Math.floor(tm / 12), mo = ((tm % 12) + 12) % 12;
    return new Date(Date.UTC(an, mo, Math.min(a.getUTCDate(), dansMois(an, mo))));
  };
  K.ecart = function (a, b) {
    var m = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth());
    if (plusMois(a, m) > b) m -= 1;
    return { ans: Math.floor(m / 12), mois: m % 12, jours: K.jours(plusMois(a, m), b) };
  };
  K.age = function (naissance, au) {
    var a = K.parse(naissance), b = K.parse(au);
    if (!a || !b) return { ok: false, erreur: "Les dates doivent être au format AAAA-MM-JJ." };
    if (b < a) return { ok: false, erreur: "La date de naissance est après la date de référence." };
    var e = K.ecart(a, b), an = b.getUTCFullYear();
    var anniv = function (y) {
      var m = a.getUTCMonth(), j = a.getUTCDate();
      return new Date(Date.UTC(y, m, Math.min(j, dansMois(y, m))));
    };
    var prochain = anniv(an);
    if (prochain < b) prochain = anniv(an + 1);
    return { ok: true, ans: e.ans, mois: e.mois, jours: e.jours, totalJours: K.jours(a, b), semaines: Math.floor(K.jours(a, b) / 7), prochain: K.fmt(prochain), joursAvant: K.jours(b, prochain), nee: K.jourSemaine(a), ageProchain: prochain.getUTCFullYear() - a.getUTCFullYear() };
  };
  K.entre = function (d1, d2) {
    var a = K.parse(d1), b = K.parse(d2);
    if (!a || !b) return { ok: false, erreur: "Les dates doivent être au format AAAA-MM-JJ." };
    var avant = b < a, x = avant ? b : a, y = avant ? a : b, e = K.ecart(x, y), n = K.jours(x, y);
    return { ok: true, jours: n, semaines: Math.floor(n / 7), resteJours: n % 7, ans: e.ans, mois: e.mois, joursEcart: e.jours, inverse: avant, debut: K.fmt(x), fin: K.fmt(y), jourDebut: K.jourSemaine(x), jourFin: K.jourSemaine(y) };
  };
  // Ajoute (n > 0) ou retranche (n < 0) des jours, semaines, mois ou années. Pour les mois et les années, le jour est
  // ramené à la fin du mois si nécessaire (31 janvier + 1 mois = 28 ou 29 février).
  K.ajouter = function (date, n, unite) {
    var a = K.parse(date);
    if (!a) return { ok: false, erreur: "La date doit être au format AAAA-MM-JJ." };
    var r;
    if (unite === "jours" || unite === "semaines") r = new Date(a.getTime() + n * (unite === "semaines" ? 7 : 1) * JOUR);
    else if (unite === "mois" || unite === "ans") {
      var tm = a.getUTCMonth() + n * (unite === "ans" ? 12 : 1), an = a.getUTCFullYear() + Math.floor(tm / 12), mo = ((tm % 12) + 12) % 12;
      r = new Date(Date.UTC(an, mo, Math.min(a.getUTCDate(), dansMois(an, mo))));
    } else return { ok: false, erreur: "Unité inconnue." };
    if (isNaN(r.getTime()) || r.getUTCFullYear() < 1900 || r.getUTCFullYear() > 2200) return { ok: false, erreur: "Le résultat sort de la plage 1900 à 2200." };
    return { ok: true, date: K.fmt(r), jourSemaine: K.jourSemaine(r) };
  };
  return K;
}

/* ======================= Lot 2 : six outils de plus ======================= */

// Augmentation de loyer selon la méthode du TAL (avis de modification donnés à compter du 1er janvier 2026). T0 = TAL.
function loyerModule(T0) {
  var K = {};
  K.T = T0;
  K.periode = function (annee) {
    for (var i = 0; i < T0.periodes.length; i++) if (T0.periodes[i].annee === annee) return T0.periodes[i];
    return null;
  };
  // Les suppléments (taxes, assurances) = ce qui dépasse le pourcentage de base, par logement et par mois ; les dépenses
  // d'immobilisation = 5 % du coût par logement et par année, par mois.
  K.calcul = function (o) {
    var p = K.periode(o.annee);
    if (!p) return { ok: false, erreur: "Cette période n'est pas dans la table." };
    var z = function (x) { return x > 0 ? x : 0; };
    o = { loyer: o.loyer, services: z(o.services), taxesAvant: z(o.taxesAvant), taxesApres: z(o.taxesApres), assurAvant: z(o.assurAvant), assurApres: z(o.assurApres), immo: z(o.immo), logements: o.logements, annee: o.annee };
    var n = o.logements || 1, parties = o.services;
    if (!(o.loyer > 0)) return { ok: false, erreur: "Le loyer doit être positif." };
    if (parties > o.loyer) return { ok: false, erreur: "La partie du loyer pour les services ne peut pas dépasser le loyer." };
    var excedent = function (avant, apres) {
      return avant > 0 ? Math.max(0, apres - avant * (1 + p.base)) / n / 12 : 0;
    };
    var base = (o.loyer - parties) * p.base, services = parties * p.services, taxes = excedent(o.taxesAvant, o.taxesApres), assur = excedent(o.assurAvant, o.assurApres), immo = (p.immobilisation * o.immo) / n / 12;
    var total = base + services + taxes + assur + immo;
    return { ok: true, periode: p, base: base, services: services, taxes: taxes, assurances: assur, immobilisation: immo, total: total, nouveau: o.loyer + total, pourcentage: total / o.loyer, pourcentageBase: p.base };
  };
  return K;
}

// RQAP : semaines et prestations, régime de base ou régime particulier. R0 = RQAP.
function rqapModule(R0) {
  var K = {};
  K.R = R0;
  K.hebdo = function (revenu) {
    return Math.min(revenu, R0.maximum) / 52;
  };
  K.cotisation = function (revenu) {
    return Math.min(revenu, R0.maximum) * R0.cotisation.salarie;
  };
  // parent : "naissance" (le parent qui a donné naissance : prestations de maternité) ou "autre" (prestations de paternité
  // ou exclusives au parent qui n'a pas donné naissance). parentales : nombre de semaines parentales partageables prises par
  // ce parent (par défaut toutes).
  K.calcul = function (o) {
    var r = R0.regimes[o.regime];
    if (!r) return { ok: false, erreur: "Régime inconnu." };
    var h = K.hebdo(o.revenu), lignes = [], exclusif = o.parent === "naissance" ? r.maternite : r.paternite;
    var ligne = function (nom, sem, pct) {
      if (sem > 0) lignes.push({ nom: nom, semaines: sem, pourcentage: pct, hebdo: Math.round(h * pct * 100) / 100, total: Math.round(h * pct * 100 * sem) / 100 });
    };
    ligne(o.parent === "naissance" ? "Maternité (exclusives)" : "Paternité (exclusives)", exclusif[0], exclusif[1]);
    var tout = r.parentalesA[0] + r.parentalesB[0], pris = o.parentales === undefined || o.parentales === null ? tout : o.parentales;
    if (pris > tout) return { ok: false, erreur: "Au plus " + tout + " semaines parentales partageables dans ce régime." };
    var a = Math.min(pris, r.parentalesA[0]), b = pris - a;
    ligne("Parentales partageables" + (r.parentalesB[0] ? ", première période" : ""), a, r.parentalesA[1]);
    ligne("Parentales partageables, suite", b, r.parentalesB[1]);
    var semaines = 0, total = 0;
    lignes.forEach(function (l) { semaines += l.semaines; total += l.total; });
    return { ok: true, regime: r, hebdoMoyen: h, plafonne: o.revenu > R0.maximum, lignes: lignes, semaines: semaines, total: Math.round(total * 100) / 100, cotisation: Math.round(K.cotisation(o.revenu) * 100) / 100, additionnelles: r.additionnelles, seuilAdditionnel: r.seuilAdditionnel };
  };
  return K;
}

// Assurance-emploi : prestation hebdomadaire de base (55 % de la rémunération hebdomadaire moyenne assurable). A0 = AE.
function aeModule(A0) {
  var K = {};
  K.A = A0;
  K.calcul = function (o) {
    var hebdo = o.periode === "annuel" ? o.remuneration / 52 : o.remuneration, assurable = Math.min(hebdo, A0.maximumAssurable / 52);
    var prestation = Math.min(Math.round(assurable * A0.taux), A0.maximumHebdo);
    return { moyenne: hebdo, assurable: assurable, prestation: prestation, plafonne: hebdo > A0.maximumAssurable / 52, annuel: prestation * 52, pourcentage: hebdo > 0 ? prestation / hebdo : 0, minimumPourMaximum: A0.maximumAssurable };
  };
  return K;
}

// Allocation canadienne pour enfants et Allocation famille du Québec. E0 = ENFANTS.
function enfantsModule(E0) {
  var K = {};
  K.E = E0;
  K.ace = function (o) {
    var a = E0.ace, n = o.moins6 + o.de6a17;
    if (n < 1) return { ok: false, erreur: "Il faut au moins un enfant." };
    var k = Math.min(n, 4) - 1, max = o.moins6 * a.moins6 + o.de6a17 * a.de6a17, rev = o.revenu, red = 0;
    if (rev > a.seuils[1]) red = a.fixe2[k] + a.taux2[k] * (rev - a.seuils[1]);
    else if (rev > a.seuils[0]) red = a.taux1[k] * (rev - a.seuils[0]);
    var an = Math.max(0, max - red);
    return { ok: true, maximum: max, reduction: Math.min(red, max), annuel: Math.round(an * 100) / 100, mensuel: Math.round((an / 12) * 100) / 100, taux: rev > a.seuils[1] ? a.taux2[k] : rev > a.seuils[0] ? a.taux1[k] : 0 };
  };
  K.af = function (o) {
    var a = E0.af, n = o.enfants;
    if (n < 1) return { ok: false, erreur: "Il faut au moins un enfant." };
    if (o.scolaires > n || o.handicapes > n) return { ok: false, erreur: "Le nombre d'enfants de 4 à 16 ans ou handicapés dépasse le nombre d'enfants." };
    var mono = o.famille === "monoparentale", seuil = mono ? a.seuilMono : a.seuilCouple;
    var max = n * a.maximum + (mono ? a.monoMaximum : 0), min = n * a.minimum + (mono ? a.monoMinimum : 0);
    var base = Math.max(min, max - a.taux * Math.max(0, o.revenu - seuil)), scol = o.scolaires * a.scolaire, hand = o.handicapes * a.handicapMensuel * 12;
    return { ok: true, maximum: max, minimum: min, seuil: seuil, base: Math.round(base * 100) / 100, mensuelBase: Math.round((base / 12) * 100) / 100, scolaire: scol, handicap: hand, total: Math.round((base + scol + hand) * 100) / 100, revenuMinimum: seuil + (max - min) / a.taux };
  };
  return K;
}

// Remboursements de TPS et de TVQ sur une habitation neuve. M0 = MAISON.
function maisonModule(M0) {
  var K = {};
  K.M = M0;
  // Montant maximal `max`, plein jusqu'à `plein`, décroissant en ligne droite jusqu'à 0 à `nul`.
  K.phase = function (v, max, plein, nul) {
    return v <= plein ? max : v >= nul ? 0 : (max * (nul - v)) / (nul - plein);
  };
  K.calcul = function (o) {
    if (!(o.prix > 0)) return { ok: false, erreur: "Le prix doit être positif." };
    var t = M0.tps, q = M0.tvq, fmv = o.valeur > 0 ? Math.max(o.valeur, 0) : o.prix;
    var tps = o.prix * t.taux, tvq = o.prix * q.taux;
    var rhn = Math.min(tps * t.rhn.taux, K.phase(fmv, t.rhn.maximum, t.rhn.pleinJusqua, t.rhn.nulA));
    if (fmv <= t.rhn.pleinJusqua) rhn = Math.min(tps * t.rhn.taux, t.rhn.maximum);
    var prem = o.premiere ? Math.min(tps, K.phase(fmv, t.premiere.maximum, t.premiere.pleinJusqua, t.premiere.nulA)) : 0;
    var fed = Math.min(tps, rhn + prem);
    var qc = Math.min(tvq * q.tauxRemboursement, K.phase(fmv, q.maximum, q.pleinJusqua, q.nulA));
    var r2 = function (x) { return Math.round(x * 100) / 100; };
    return { ok: true, valeur: fmv, tps: r2(tps), tvq: r2(tvq), rhn: r2(rhn), premiere: r2(prem), federal: r2(fed), quebec: r2(qc), total: r2(fed + qc), net: r2(tps + tvq - fed - qc) };
  };
  return K;
}

// Fuseaux horaires : heure d'une réunion dans plusieurs villes, heure avancée comprise (base de données IANA du navigateur ou du Worker).
function fuseauxModule() {
  var K = {};
  K.VILLES = [
    ["montreal", "Montréal", "America/Toronto"], ["vancouver", "Vancouver", "America/Vancouver"], ["edmonton", "Edmonton", "America/Edmonton"], ["winnipeg", "Winnipeg", "America/Winnipeg"], ["toronto", "Toronto", "America/Toronto"], ["halifax", "Halifax", "America/Halifax"], ["saint-jean", "Saint-Jean (Terre-Neuve)", "America/St_Johns"], ["new-york", "New York", "America/New_York"], ["chicago", "Chicago", "America/Chicago"], ["denver", "Denver", "America/Denver"], ["phoenix", "Phoenix", "America/Phoenix"], ["los-angeles", "Los Angeles", "America/Los_Angeles"], ["mexico", "Mexico", "America/Mexico_City"], ["sao-paulo", "São Paulo", "America/Sao_Paulo"], ["buenos-aires", "Buenos Aires", "America/Argentina/Buenos_Aires"],
    ["reykjavik", "Reykjavik", "Atlantic/Reykjavik"], ["londres", "Londres", "Europe/London"], ["paris", "Paris", "Europe/Paris"], ["bruxelles", "Bruxelles", "Europe/Brussels"], ["geneve", "Genève", "Europe/Zurich"], ["berlin", "Berlin", "Europe/Berlin"], ["madrid", "Madrid", "Europe/Madrid"], ["rome", "Rome", "Europe/Rome"], ["athenes", "Athènes", "Europe/Athens"], ["moscou", "Moscou", "Europe/Moscow"], ["istanbul", "Istanbul", "Europe/Istanbul"],
    ["casablanca", "Casablanca", "Africa/Casablanca"], ["dakar", "Dakar", "Africa/Dakar"], ["le-caire", "Le Caire", "Africa/Cairo"], ["johannesburg", "Johannesburg", "Africa/Johannesburg"], ["nairobi", "Nairobi", "Africa/Nairobi"],
    ["dubai", "Dubaï", "Asia/Dubai"], ["mumbai", "Mumbai", "Asia/Kolkata"], ["bangkok", "Bangkok", "Asia/Bangkok"], ["singapour", "Singapour", "Asia/Singapore"], ["hong-kong", "Hong Kong", "Asia/Hong_Kong"], ["shanghai", "Shanghai", "Asia/Shanghai"], ["seoul", "Séoul", "Asia/Seoul"], ["tokyo", "Tokyo", "Asia/Tokyo"], ["sydney", "Sydney", "Australia/Sydney"], ["auckland", "Auckland", "Pacific/Auckland"], ["honolulu", "Honolulu", "Pacific/Honolulu"],
  ].map(function (v) { return { id: v[0], nom: v[1], tz: v[2] }; });
  K.ville = function (id) {
    for (var i = 0; i < K.VILLES.length; i++) if (K.VILLES[i].id === id) return K.VILLES[i];
    return null;
  };
  var cache = {};
  var fmt = function (tz) {
    return cache[tz] || (cache[tz] = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }));
  };
  // Décalage (en minutes) du fuseau `tz` par rapport à UTC à l'instant `ms`.
  K.decalage = function (ms, tz) {
    var p = {};
    fmt(tz).formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = +x.value; });
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000) / 60000);
  };
  // Heure locale (jour AAAA-MM-JJ, heure HH:MM, minutes depuis minuit, décalage) à l'instant ms dans le fuseau tz.
  K.local = function (ms, tz) {
    var off = K.decalage(ms, tz), d = new Date(ms + off * 60000), p2 = function (x) { return String(x).padStart(2, "0"); };
    return { jour: d.getUTCFullYear() + "-" + p2(d.getUTCMonth() + 1) + "-" + p2(d.getUTCDate()), heure: p2(d.getUTCHours()) + ":" + p2(d.getUTCMinutes()), minutes: d.getUTCHours() * 60 + d.getUTCMinutes(), decalage: off };
  };
  // L'instant (ms UTC) où il est `jour` `heure` dans le fuseau tz. { ms, existe, repete } : une heure sautée par le passage à
  // l'heure avancée n'existe pas (on prend l'instant suivant) ; une heure répétée à la fin de l'heure avancée est ambiguë (on prend la première).
  K.instant = function (jour, heure, tz) {
    var j = /^(\d{4})-(\d{2})-(\d{2})$/.exec(jour), h = /^(\d{1,2}):(\d{2})$/.exec(heure);
    if (!j || !h) return null;
    var naif = Date.UTC(+j[1], +j[2] - 1, +j[3], +h[1], +h[2]), cands = [], c0 = new Date(naif);
    if (c0.getUTCMonth() !== +j[2] - 1 || c0.getUTCDate() !== +j[3] || +h[1] > 23 || +h[2] > 59) return null;
    [-1, 0, 1].forEach(function (k) {
      var guess = naif - K.decalage(naif + k * 86400000, tz) * 60000;
      var l = K.local(guess, tz);
      if (l.jour === jour && l.heure === (h[1].length === 1 ? "0" + h[1] : h[1]) + ":" + h[2] && cands.indexOf(guess) < 0) cands.push(guess);
    });
    cands.sort(function (a, b) { return a - b; });
    if (cands.length === 0) return { ms: naif - K.decalage(naif, tz) * 60000, existe: false, repete: false };
    return { ms: cands[0], existe: true, repete: cands.length > 1 };
  };
  // Heure avancée à cet instant ? (décalage plus grand que le plus petit des décalages de janvier et de juillet de l'année)
  K.avancee = function (ms, tz) {
    var an = new Date(ms).getUTCFullYear(), a = K.decalage(Date.UTC(an, 0, 1), tz), b = K.decalage(Date.UTC(an, 6, 1), tz);
    return a !== b && K.decalage(ms, tz) > Math.min(a, b);
  };
  K.etiquette = function (decalage) {
    var s = decalage < 0 ? "−" : "+", a = Math.abs(decalage), h = Math.floor(a / 60), m = a % 60;
    return "UTC" + s + h + (m ? ":" + String(m).padStart(2, "0") : "");
  };
  // Une réunion à `jour` `heure` chez `depart`, vue dans chacune des `villes` : [{ ville, jour, heure, deltaJour, decalage, avancee, bureau }].
  K.convertir = function (o) {
    var dep = K.ville(o.depart);
    if (!dep) return { ok: false, erreur: "Ville de départ inconnue." };
    var inst = K.instant(o.jour, o.heure, dep.tz);
    if (!inst) return { ok: false, erreur: "Date ou heure invalide." };
    var lignes = [], base = K.local(inst.ms, dep.tz);
    for (var i = 0; i < o.villes.length; i++) {
      var v = K.ville(o.villes[i]);
      if (!v) return { ok: false, erreur: "Ville inconnue : " + o.villes[i] + "." };
      var l = K.local(inst.ms, v.tz), delta = Math.round((Date.parse(l.jour + "T00:00:00Z") - Date.parse(base.jour + "T00:00:00Z")) / 86400000);
      lignes.push({ id: v.id, nom: v.nom, tz: v.tz, jour: l.jour, heure: l.heure, deltaJour: delta, decalage: l.decalage, avancee: K.avancee(inst.ms, v.tz), bureau: l.minutes >= 480 && l.minutes < 1080 });
    }
    return { ok: true, depart: { nom: dep.nom, jour: base.jour, heure: base.heure, decalage: base.decalage, avancee: K.avancee(inst.ms, dep.tz) }, existe: inst.existe, repete: inst.repete, lignes: lignes };
  };
  // Les heures de départ (de demi-heure en demi-heure, dans la journée de la ville de départ) où TOUTES les villes sont entre 8 h et 18 h.
  K.fenetres = function (o) {
    var dep = K.ville(o.depart), ids = [o.depart].concat(o.villes), out = [];
    if (!dep) return [];
    for (var m = 0; m < 1440; m += 30) {
      var h = String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"), inst = K.instant(o.jour, h, dep.tz);
      if (!inst || !inst.existe) continue;
      var bon = ids.every(function (id) { var l = K.local(inst.ms, K.ville(id).tz); return l.minutes >= 480 && l.minutes < 1080; });
      if (bon) out.push(h);
    }
    return out;
  };
  return K;
}

/* ======================= Lot 3 : sept outils de plus ======================= */

// Vacances annuelles et jours fériés payés du Québec (normes du travail). V0 = VACANCES.
function vacancesModule(V0) {
  var K = {};
  K.V = V0;
  var r2 = function (x) { return Math.round(x * 100) / 100; };
  // service : "moins1" (moins d'un an), "1a3" (1 an à moins de 3 ans), "3plus" (3 ans ou plus), au dernier jour de l'année de référence.
  K.PALIERS = ["moins1", "1a3", "3plus"];
  K.vacances = function (o) {
    var i = K.PALIERS.indexOf(o.service), p = V0.paliers[i];
    if (!p) return { ok: false, erreur: "Durée de service inconnue." };
    if (!(o.salaire >= 0)) return { ok: false, erreur: "Le salaire brut doit être zéro ou plus." };
    var r = { ok: true, palier: p, taux: p.taux, indemnite: r2(o.salaire * p.taux) };
    if (i === 0) {
      var mois = o.mois === undefined || o.mois === null ? 0 : o.mois;
      if (!(mois >= 0 && mois <= 11 && Math.floor(mois) === mois)) return { ok: false, erreur: "Les mois complets de service doivent être un entier de 0 à 11." };
      r.jours = Math.min(mois * p.parMois, p.semaines * 5);
      r.semaines = null;
    } else {
      r.semaines = p.semaines;
      r.parSemaine = r2(r.indemnite / p.semaines);
    }
    return r;
  };
  // Indemnité d'un jour férié : fraction du salaire gagné pendant les semaines complètes de paie précédentes (heures supplémentaires exclues).
  K.ferie = function (o) {
    if (!(o.salaire >= 0)) return { ok: false, erreur: "Le salaire doit être zéro ou plus." };
    return { ok: true, indemnite: r2(o.salaire * V0.ferie.fraction), fraction: V0.ferie.fraction, semaines: V0.ferie.semaines };
  };
  var iso = function (y, m, d) { return new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10); };
  var jourSemaine = function (y, m, d) { return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); }; // 0 = dimanche
  // Pâques (calendrier grégorien : algorithme de Meeus, Jones et Butcher)
  K.paques = function (y) {
    var a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
    return { mois: mois, jour: jour };
  };
  // Les jours fériés chômés et payés d'une année : [{ id, nom, date, alt? }] (alt : le lundi de Pâques)
  K.feries = function (annee) {
    return V0.feries.map(function (f) {
      var date, alt;
      if (f.regle === "fixe") date = iso(annee, f.mois, f.jour);
      else if (f.regle === "fixe-ou-lendemain") date = iso(annee, f.mois, jourSemaine(annee, f.mois, f.jour) === 0 ? f.jour + 1 : f.jour);
      else if (f.regle === "lundi-avant") { var d = f.jour - 1; while (jourSemaine(annee, f.mois, d) !== 1) d--; date = iso(annee, f.mois, d); }
      else if (f.regle === "lundi-rang") { var j = 1; while (jourSemaine(annee, f.mois, j) !== 1) j++; date = iso(annee, f.mois, j + 7 * (f.rang - 1)); }
      else if (f.regle === "paques") { var p = K.paques(annee); date = iso(annee, p.mois, p.jour - 2); alt = iso(annee, p.mois, p.jour + 1); }
      var o = { id: f.id, nom: f.nom, date: date };
      if (alt) o.alt = alt;
      return o;
    });
  };
  return K;
}

// Capacité d'emprunt hypothécaire : test de résistance fédéral, ratios ABD et ATD, mise de fonds, prime de la SCHL. E0 = EMPRUNT.
function empruntModule(E0) {
  var K = {};
  K.E = E0;
  var r2 = function (x) { return Math.round(x * 100) / 100; };
  // Taux de qualification (fraction) pour un taux de contrat en % : le plus élevé de (taux + 2 points) et 5,25 %.
  K.tauxQualification = function (tauxPct) { return Math.max(tauxPct / 100 + E0.resistance.majoration, E0.resistance.plancher); };
  // Paiement mensuel par dollar emprunté : composition semestrielle (taux fixe canadien), comme /hypotheque.
  K.facteur = function (taux, annees) {
    var im = Math.pow(1 + taux / 2, 1 / 6) - 1;
    return im === 0 ? 1 / (annees * 12) : im / (1 - Math.pow(1 + im, -annees * 12));
  };
  K.miseMin = function (prix) {
    var m = E0.miseDeFonds;
    if (prix >= m.plafondAssurable) return prix * m.sansAssurance;
    return prix <= m.tranche ? prix * m.taux1 : m.tranche * m.taux1 + (prix - m.tranche) * m.taux2;
  };
  // Prime d'assurance sur le prêt (fraction) : aucune si la mise de fonds atteint 20 %, sinon la tranche du ratio prêt-valeur.
  K.prime = function (ltv) {
    if (ltv <= 1 - E0.miseDeFonds.sansAssurance + 1e-12) return 0;
    for (var i = 0; i < E0.primes.length; i++) if (ltv <= E0.primes[i][0] + 1e-12) return E0.primes[i][1];
    return null;
  };
  // Le plus gros prix d'achat qui passe : mise de fonds minimale, prime ajoutée au prêt, paiement au taux de qualification.
  // Le prix est cherché par pas de 100 $ (la prime fait des sauts : pas de formule fermée).
  K.prixMax = function (D, Lmax, avecMise) {
    var pas = 100;
    for (var k = Math.floor((D + Lmax) / pas); k >= 0; k--) {
      var P = k * pas, pret = P - D;
      if (pret <= 0) return { prix: Math.max(P, 0), pret: 0, prime: 0, primeTaux: 0, total: 0 };
      if (avecMise && D + 1e-6 < K.miseMin(P)) continue;
      var t = K.prime(pret / P);
      if (t === null) continue;
      if (pret * (1 + t) <= Lmax + 1e-6) return { prix: P, pret: pret, prime: r2(pret * t), primeTaux: t, total: pret * (1 + t) };
    }
    return { prix: D, pret: 0, prime: 0, primeTaux: 0, total: 0 };
  };
  // o : revenu (annuel brut, $), dettes (paiements mensuels, $), mise ($), taux (% du contrat), annees (amortissement),
  //     taxes (annuelles, $), chauffage (mensuel, $), condo (frais de copropriété mensuels, $)
  K.calcul = function (o) {
    var R = o.revenu / 12, taxes = (o.taxes || 0) / 12, chauffage = o.chauffage || 0, condo = (o.condo || 0) * 0.5, dettes = o.dettes || 0;
    if (!(o.revenu > 0)) return { ok: false, erreur: "Le revenu doit être positif." };
    if (!(o.mise >= 0)) return { ok: false, erreur: "La mise de fonds doit être zéro ou plus." };
    var fixes = taxes + chauffage + condo, abdMax = E0.ratios.abd * R - fixes, atdMax = E0.ratios.atd * R - fixes - dettes;
    var pay = Math.min(abdMax, atdMax), q = K.tauxQualification(o.taux), f = K.facteur(q, o.annees);
    var base = { ok: true, tauxQualification: q, revenuMensuel: R, fixes: fixes, abdMax: abdMax, atdMax: atdMax, limite: abdMax <= atdMax ? "ABD" : "ATD" };
    if (!(pay > 0)) return Object.assign(base, { paiementMax: 0, pretMax: 0, prix: 0, pret: 0, prime: 0, mise: o.mise, miseMin: 0, trop: true });
    var Lmax = pay / f, avec = K.prixMax(o.mise, Lmax, true), sans = K.prixMax(o.mise, Lmax, false);
    var P = avec.prix, total = avec.total;
    return Object.assign(base, {
      paiementMax: r2(pay), pretMax: r2(Lmax), prix: P, pret: r2(avec.pret), prime: avec.prime, primeTaux: avec.primeTaux, pretTotal: r2(total), mise: o.mise,
      miseMin: r2(K.miseMin(P)), ltv: P > 0 ? avec.pret / P : 0, limiteParMise: sans.prix - P > 250,
      abd: r2(((total * f + fixes) / R) * 1e4) / 1e4, atd: r2(((total * f + fixes + dettes) / R) * 1e4) / 1e4,
      paiementReel: r2(total * K.facteur(o.taux / 100, o.annees)), paiementQualification: r2(total * f),
    });
  };
  return K;
}

// Remboursement d'une carte de crédit : durée et intérêts. L'intérêt mensuel = taux annuel ÷ 12 (les émetteurs calculent au jour le jour).
function carteModule() {
  var K = {};
  var r2 = function (x) { return Math.round(x * 100) / 100; };
  K.MAX_MOIS = 1200;
  // o : solde, taux (% annuel), mode ("fixe" : paiement constant ; "minimum" : le plus élevé du plancher et de pct % du solde), paiement, pct (%), plancher ($)
  K.rembourser = function (o) {
    if (!(o.solde > 0)) return { ok: false, erreur: "Le solde doit être positif." };
    if (!(o.taux >= 0)) return { ok: false, erreur: "Le taux doit être zéro ou plus." };
    var i = o.taux / 1200, bal = o.solde, mois = 0, interets = 0, premier = null, dernier = 0, total = 0;
    if (o.mode === "fixe" && !(o.paiement > 0)) return { ok: false, erreur: "Il faut un paiement mensuel positif." };
    if (o.mode === "fixe" && o.paiement <= bal * i + 1e-9) return { ok: true, jamais: true, interetMensuel: r2(bal * i), solde: o.solde, mode: o.mode };
    while (bal > 0.004 && mois < K.MAX_MOIS) {
      var inte = bal * i, pay = o.mode === "fixe" ? o.paiement : Math.max(o.plancher, (o.pct / 100) * bal);
      pay = Math.min(pay, bal + inte);
      if (o.mode !== "fixe" && pay <= inte + 1e-9 && bal + inte > pay) pay = Math.min(bal + inte, inte + 0.01); // un minimum sous les intérêts ne rembourserait jamais
      bal = bal + inte - pay; interets += inte; total += pay; mois++; dernier = pay;
      if (premier === null) premier = pay;
    }
    if (bal > 0.004) return { ok: true, jamais: false, tropLong: true, solde: o.solde, mode: o.mode, interets: r2(interets) };
    return { ok: true, jamais: false, mois: mois, annees: mois / 12, interets: r2(interets), total: r2(total), premier: r2(premier), dernier: r2(dernier), solde: o.solde, mode: o.mode };
  };
  return K;
}

// Chauffage : thermopompe ou plinthes, au tarif D d'Hydro-Québec. D0 = TARIF_D (tranche 1 jusqu'à 40 kWh par jour, puis tranche 2).
function chauffageModule(D0) {
  var K = {};
  K.D = D0;
  K.FACT_TAXES = 1.14975;
  // Coût annuel de l'énergie (sans les frais d'accès, fixes) d'une consommation annuelle, répartie également sur 365 jours.
  K.coutElec = function (kwhAn) {
    var j = kwhAn / 365, cents = Math.min(j, D0.seuilKwhParJour) * D0.tranche1 + Math.max(0, j - D0.seuilKwhParJour) * D0.tranche2;
    return (cents * 365) / 100;
  };
  // Le coût du chauffage = ce que la maison coûte avec lui moins ce qu'elle coûte sans lui (la 2e tranche s'applique à la fin).
  K.coutChauffage = function (kwhChauffage, kwhAutres, taxes) {
    return (K.coutElec(kwhAutres + kwhChauffage) - K.coutElec(kwhAutres)) * (taxes ? K.FACT_TAXES : 1);
  };
  // o : chaleur (kWh de chaleur à produire par année : la consommation actuelle aux plinthes), autres (kWh hors chauffage),
  //     cop (rendement saisonnier de la thermopompe), part (0 à 1 de la chaleur fournie par la thermopompe, le reste aux plinthes),
  //     taxes (booléen), installation ($ de plus que les plinthes, facultatif)
  K.calcul = function (o) {
    if (!(o.chaleur > 0)) return { ok: false, erreur: "La chaleur à produire doit être positive." };
    if (!(o.cop >= 1)) return { ok: false, erreur: "Le rendement (COP) d'une thermopompe est d'au moins 1." };
    if (!(o.part >= 0 && o.part <= 1)) return { ok: false, erreur: "La part de la thermopompe est entre 0 et 100 %." };
    var autres = o.autres > 0 ? o.autres : 0, kwhTP = o.chaleur * o.part / o.cop + o.chaleur * (1 - o.part);
    var plinthes = K.coutChauffage(o.chaleur, autres, o.taxes), tp = K.coutChauffage(kwhTP, autres, o.taxes), eco = plinthes - tp;
    var inst = o.installation > 0 ? o.installation : 0;
    return { ok: true, kwhPlinthes: o.chaleur, kwhThermopompe: kwhTP, kwhEconomises: o.chaleur - kwhTP, plinthes: plinthes, thermopompe: tp, economie: eco, pourcent: plinthes > 0 ? eco / plinthes : 0, installation: inst, annees: inst > 0 && eco > 0 ? inst / eco : null, centsMoyen: o.chaleur > 0 ? (plinthes / o.chaleur) * 100 : 0 };
  };
  return K;
}

// Intérêts composés et objectif d'épargne. Taux nominal annuel composé `m` fois par an, versements `n` fois par an (en fin de période).
function composesModule() {
  var K = {};
  var r2 = function (x) { return Math.round(x * 100) / 100; };
  K.FREQ = { 1: "annuelle", 2: "semestrielle", 4: "trimestrielle", 12: "mensuelle", 52: "hebdomadaire", 365: "quotidienne" };
  // Taux effectif par période de versement
  K.taux = function (tauxPct, m, n) { return Math.pow(1 + tauxPct / 100 / m, m / n) - 1; };
  var valide = function (o) {
    if (!(o.capital >= 0)) return "Le capital de départ doit être zéro ou plus.";
    if (!(o.taux >= 0 && o.taux <= 100)) return "Le taux doit être entre 0 et 100 %.";
    return null;
  };
  // Valeur future avec détail par année. o : capital, versement, n (versements par an), taux (%), m (composition par an), annees, inflation (%)
  K.avenir = function (o) {
    var e = valide(o) || (!(o.versement >= 0) ? "Le versement doit être zéro ou plus." : !(o.annees >= 1 && o.annees <= 80 && Math.floor(o.annees) === o.annees) ? "La durée est de 1 à 80 années entières." : null);
    if (e) return { ok: false, erreur: e };
    var ip = K.taux(o.taux, o.m, o.n), bal = o.capital, annuel = [], verse = o.capital;
    for (var a = 1; a <= o.annees; a++) {
      for (var p = 0; p < o.n; p++) { bal = bal * (1 + ip) + o.versement; verse += o.versement; }
      annuel.push({ annee: a, solde: r2(bal), verse: r2(verse), interets: r2(bal - verse) });
    }
    var inf = o.inflation > 0 ? Math.pow(1 + o.inflation / 100, -o.annees) : 1;
    return { ok: true, final: r2(bal), verse: r2(verse), interets: r2(bal - verse), annuel: annuel, reel: r2(bal * inf), inflation: o.inflation > 0 ? o.inflation : 0 };
  };
  // Versement périodique pour atteindre un objectif. o : objectif, capital, n, taux, m, annees
  K.versement = function (o) {
    var e = valide(o) || (!(o.objectif > 0) ? "L'objectif doit être positif." : !(o.annees >= 1 && o.annees <= 80 && Math.floor(o.annees) === o.annees) ? "La durée est de 1 à 80 années entières." : null);
    if (e) return { ok: false, erreur: e };
    var ip = K.taux(o.taux, o.m, o.n), N = o.n * o.annees, cap = o.capital * Math.pow(1 + ip, N);
    if (cap >= o.objectif) return { ok: true, atteint: true, versement: 0, capitalSeul: r2(cap) };
    var v = ip === 0 ? (o.objectif - o.capital) / N : ((o.objectif - cap) * ip) / (Math.pow(1 + ip, N) - 1);
    return { ok: true, atteint: false, versement: Math.ceil(v * 100 - 1e-9) / 100, parAnnee: Math.ceil(v * o.n * 100 - 1e-9) / 100, verse: r2(v * N + o.capital), interets: r2(o.objectif - o.capital - v * N), periodes: N };
  };
  // Durée pour atteindre un objectif. o : objectif, capital, versement, n, taux, m
  K.duree = function (o) {
    var e = valide(o) || (!(o.objectif > 0) ? "L'objectif doit être positif." : !(o.versement >= 0) ? "Le versement doit être zéro ou plus." : null);
    if (e) return { ok: false, erreur: e };
    if (o.capital >= o.objectif) return { ok: true, atteint: true, periodes: 0, annees: 0 };
    var ip = K.taux(o.taux, o.m, o.n), N;
    if (ip === 0) { if (!(o.versement > 0)) return { ok: true, jamais: true }; N = (o.objectif - o.capital) / o.versement; }
    else { var a = o.objectif * ip + o.versement, b = o.capital * ip + o.versement; if (!(b > 0)) return { ok: true, jamais: true }; N = Math.log(a / b) / Math.log(1 + ip); }
    if (!isFinite(N) || N > o.n * 200) return { ok: true, jamais: true };
    N = Math.ceil(N - 1e-9);
    return { ok: true, jamais: false, periodes: N, annees: N / o.n, verse: r2(o.capital + o.versement * N) };
  };
  return K;
}

// Température ressentie : facteur éolien et humidex, formules d'Environnement et Changement climatique Canada.
function ressentieModule() {
  var K = {};
  // Facteur éolien (°C) : T en °C (au plus 0), vent en km/h à 10 m. Environnement Canada : formule 1 si le vent est d'au moins 5 km/h, formule 2 sinon.
  K.refroidissement = function (T, V) {
    if (!(T <= 0)) return { ok: false, erreur: "Le facteur éolien ne s'applique qu'à une température de 0 °C ou moins." };
    if (!(T >= -60)) return { ok: false, erreur: "La température doit être d'au moins −60 °C." };
    if (!(V >= 0 && V <= 200)) return { ok: false, erreur: "Le vent doit être de 0 à 200 km/h." };
    var W = V >= 5 ? 13.12 + 0.6215 * T - 11.37 * Math.pow(V, 0.16) + 0.3965 * T * Math.pow(V, 0.16) : T + ((-1.59 + 0.1345 * T) / 5) * V;
    var arrondi = Math.round(W);
    var cat = arrondi >= 0 ? null : arrondi >= -9 ? "risque faible" : arrondi >= -27 ? "risque modéré" : arrondi >= -39 ? "risque élevé" : arrondi >= -47 ? "risque très élevé" : arrondi >= -54 ? "risque grave" : "risque extrême";
    var gel = arrondi >= -27 ? null : arrondi >= -39 ? "10 à 30 minutes" : arrondi >= -47 ? "5 à 10 minutes" : arrondi >= -54 ? "2 à 5 minutes" : "moins de 2 minutes";
    return { ok: true, valeur: W, arrondi: arrondi, formule: V >= 5 ? 1 : 2, categorie: cat, gel: gel };
  };
  // Point de rosée (°C) d'après la température et l'humidité relative (%) : formule de Magnus (a = 17,625 ; b = 243,04), hors Environnement Canada.
  K.pointDeRosee = function (T, hr) {
    var a = 17.625, b = 243.04, g = Math.log(hr / 100) + (a * T) / (b + T);
    return (b * g) / (a - g);
  };
  // Humidex (Environnement Canada) : T + 0,5555 × (e − 10), e = 6,11 × exp[5417,7530 × (1/273,15 − 1/(point de rosée en kelvins))].
  K.humidex = function (T, Td) {
    if (!(T >= -50 && T <= 60)) return { ok: false, erreur: "La température doit être de −50 à 60 °C." };
    if (!(Td <= T + 1e-9)) return { ok: false, erreur: "Le point de rosée ne peut pas dépasser la température." };
    if (!(Td > -80)) return { ok: false, erreur: "Le point de rosée doit être d'au moins −80 °C." };
    var e = 6.11 * Math.exp(5417.753 * (1 / 273.15 - 1 / (Td + 273.15))), h = 0.5555 * (e - 10), H = T + h;
    var arrondi = Math.round(H);
    var cat = arrondi < 20 ? null : arrondi <= 29 ? "peu d'inconfort" : arrondi <= 39 ? "un certain inconfort" : arrondi <= 45 ? "grand inconfort : éviter les efforts" : "dangereux : coup de chaleur possible";
    // Environnement Canada n'affiche l'humidex que si la température est d'au moins 20 °C et l'humidex d'au moins un degré de plus
    return { ok: true, valeur: H, arrondi: arrondi, vapeur: e, categorie: cat, affiche: T >= 20 && H >= T + 1 };
  };
  return K;
}

// Délais d'un bail de logement au Québec : dates limites de l'avis de modification, de la réponse du locataire, de la demande au TAL. B0 = BAIL.
function bailModule(B0) {
  var K = {};
  K.B = B0;
  var iso = function (d) { return d.toISOString().slice(0, 10); };
  K.parse = function (s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    if (!m) return null;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +m[1] >= 1900 && +m[1] <= 2200 ? d : null;
  };
  // Ajoute n mois (négatif : recule) en gardant le quantième ; au dernier jour du mois si le quantième n'existe pas (31 janvier + 1 mois = 28 février).
  K.ajouterMois = function (d, n) {
    var y = d.getUTCFullYear(), m = d.getUTCMonth() + n, jour = d.getUTCDate(), an = y + Math.floor(m / 12), mo = ((m % 12) + 12) % 12;
    var dernier = new Date(Date.UTC(an, mo + 1, 0)).getUTCDate();
    return new Date(Date.UTC(an, mo, Math.min(jour, dernier)));
  };
  K.ajouterJours = function (d, n) { return new Date(d.getTime() + n * 86400000); };
  // Fenêtre où l'avis doit être donné. qui : locateur (défaut) | locataire. type : long | court | indetermine | chambre. date : dernier jour du bail (long, court) ou date où la
  // modification prend effet (indéterminé). Le jour de référence est le premier jour de la période suivante : fin du bail + 1 jour ;
  // le plus tôt = référence − max (mois ou jours) ; le plus tard = (référence − min) − 1 jour (le plus prudent des deux comptages).
  K.fenetre = function (o) {
    var t = B0.avis[o.type], d = K.parse(o.date);
    if (!t) return { ok: false, erreur: "Type de bail inconnu." };
    if (o.qui === "locataire" && B0.locataireTypes.indexOf(o.type) < 0) return { ok: false, erreur: "Pour l'avis du locataire qui quitte, seuls les baux de 12 mois ou plus et à durée indéterminée sont couverts (source : Éducaloi)." };
    if (!d) return { ok: false, erreur: "La date doit être AAAA-MM-JJ." };
    var ref = o.type === "indetermine" ? d : K.ajouterJours(d, 1);
    var tot = t.maxJours ? K.ajouterJours(ref, -t.maxJours) : K.ajouterMois(ref, -t.maxMois), tard = K.ajouterJours(t.minJours ? K.ajouterJours(ref, -t.minJours) : K.ajouterMois(ref, -t.minMois), -1);
    var r = { ok: true, type: t, tot: iso(tot), tard: iso(tard), reference: iso(ref) };
    var a = o.aujourdhui ? K.parse(o.aujourdhui) : null;
    if (a) { var s = iso(a); r.statut = s < r.tot ? "avant" : s > r.tard ? "apres" : "dans"; r.aujourdhui = s; }
    return r;
  };
  // Dernier jour pour répondre (locataire) ou pour saisir le Tribunal (locateur) : un mois après la réception.
  K.reponse = function (o) {
    var d = K.parse(o.reception);
    if (!d) return { ok: false, erreur: "La date de réception doit être AAAA-MM-JJ." };
    return { ok: true, limite: iso(K.ajouterMois(d, B0.reponseMois)) };
  };
  K.tribunal = function (o) {
    var d = K.parse(o.refus);
    if (!d) return { ok: false, erreur: "La date de réception du refus doit être AAAA-MM-JJ." };
    return { ok: true, limite: iso(K.ajouterMois(d, B0.tribunalMois)) };
  };
  return K;
}
