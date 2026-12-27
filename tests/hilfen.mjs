// Gemeinsame Hilfen der Tests (nach dem Vorbild pdf-zu-bild). Edge läuft immer ohne sichtbares Fenster;
// temporäre Dateien liegen nur unter tests/.tmp.
import { chromium } from "playwright-core";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const PROJEKT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const TMP = join(PROJEKT, "tests", ".tmp");
export const FIX = join(TMP, "testdateien");

export const browserStarten = () => chromium.launch({ channel: "msedge", headless: true });

/** Testgruppe mit Zähler. */
export function gruppe(titel) {
  const g = {
    titel, ok: 0, nok: 0, fehlschlaege: [],
    pruefe(text, bedingung, info = "") {
      if (bedingung) g.ok++;
      else { g.nok++; g.fehlschlaege.push(text); }
      console.log(`  ${bedingung ? "✓" : "✗"} ${text}${info !== "" ? "  – " + info : ""}`);
    },
    abschnitt(text) { console.log(`  == ${text}`); },
  };
  console.log(`\n### ${titel}`);
  return g;
}
/** Läuft im Browser: sichtbare Texte unter 4,5:1 (große Schrift 3:1), wie pdf-zu-bild. */
export function kontrastMaengel() {
  const rgba = (s) => {
    const m = (s.match(/[\d.]+/g) ?? []).map(Number);
    return m.length < 3 ? [0, 0, 0, 0] : [m[0], m[1], m[2], m.length > 3 ? m[3] : 1];
  };
  const ueber = (o, u) => {
    const a = o[3] + u[3] * (1 - o[3]);
    return a ? [0, 1, 2].map((i) => (o[i] * o[3] + u[i] * u[3] * (1 - o[3])) / a).concat(a) : [0, 0, 0, 0];
  };
  const lum = (c) => {
    const k = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2];
  };
  const hintergrund = (e) => {
    const schichten = [];
    for (let x = e; x; x = x.parentElement) {
      const b = rgba(getComputedStyle(x).backgroundColor);
      if (b[3] > 0) { schichten.push(b); if (b[3] >= 1) break; }
    }
    let c = schichten.length && schichten.at(-1)[3] >= 1 ? schichten.pop() : [255, 255, 255, 1];
    while (schichten.length) c = ueber(schichten.pop(), c);
    return c;
  };
  const maengel = [];
  let minimum = Infinity, anzahl = 0;
  for (const e of document.querySelectorAll("body *")) {
    if (!["SCRIPT", "STYLE", "OPTION", "CANVAS", "svg"].every((t) => e.tagName !== t)) continue;
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    if (!e.checkVisibility({ opacityProperty: false, visibilityProperty: true })) continue;
    const r = e.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (e.closest(":disabled, [aria-disabled=true]")) continue;
    const cs = getComputedStyle(e);
    let deckkraft = 1;
    for (let x = e; x; x = x.parentElement) deckkraft *= Number(getComputedStyle(x).opacity);
    const t = rgba(cs.color);
    const hg = hintergrund(e);
    const text = ueber([t[0], t[1], t[2], t[3] * deckkraft], hg);
    const [a, b] = [lum(text), lum(hg)].sort((x, y) => y - x);
    const wert = (a + 0.05) / (b + 0.05);
    const gross = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && Number(cs.fontWeight) >= 700);
    anzahl++;
    minimum = Math.min(minimum, wert);
    if (wert < (gross ? 3 : 4.5)) {
      const name = e.id ? `#${e.id}` : `${e.tagName.toLowerCase()}${e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\s+/).join(".") : ""}`;
      maengel.push(`${name} „${e.textContent.trim().slice(0, 30)}“ ${wert.toFixed(2)}:1`);
    }
  }
  return { maengel, minimum: Math.round(minimum * 100) / 100, anzahl };
}
