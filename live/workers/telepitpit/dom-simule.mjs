// DOM simulé pour les tests des pages : exécute le <script> d'une page comme le navigateur (sans réseau ni navigateur).
import { source } from "./assemble.mjs";
import { charger } from "./lastmod.mjs";

const worker = await charger(source());
export const sp = (s) => s.replace(/[\u00a0\u202f]/g, " ");

export async function ouvrir(path) {
  const html = await (await worker.fetch(new Request("https://tu.pitonnes.ca" + path))).text(), script = html.match(/<script>([\s\S]*)<\/script>/)[1], els = {};
  const nouveau = (id, tag = "div") => ({ id, tag, value: "", checked: false, hidden: false, textContent: "", className: "", children: [], attrs: {}, style: {}, setAttribute(k, v) { this.attrs[k] = v; }, appendChild(c) { this.children.push(c); c.parent = this; return c; }, removeChild(c) { this.children = this.children.filter((x) => x !== c); }, scrollIntoView() {},
    querySelectorAll(sel) { const out = []; const visiter = (e) => e.children.forEach((c) => { if (c.tag === sel) out.push(c); visiter(c); }); visiter(this); return out; }, get textContentDeep() { return (this.textContent || "") + this.children.map((c) => c.textContentDeep).join(" "); },
    set textContent(v) { this._t = v; this.children = []; }, get textContent() { return this._t || ""; } });
  const el = (id) => (els[id] ??= nouveau(id));
  const document = { getElementById: el, createElement: (tag) => nouveau("_" + Math.random(), tag), createTextNode: (txt) => ({ tag: "#text", textContent: txt, children: [], textContentDeep: txt }), querySelectorAll: () => [] };
  new Function("document", "location", script)(document, { search: "" });
  const remplir = (v) => { for (const [k, x] of Object.entries(v)) { if (typeof x === "boolean") el(k).checked = x; else el(k).value = String(x); } };
  const envoyer = (id, v = {}) => { remplir(v); el(id).onsubmit({ preventDefault() {} }); };
  const texte = (id) => sp(el(id).textContentDeep);
  return { el, remplir, envoyer, texte, html };
}
