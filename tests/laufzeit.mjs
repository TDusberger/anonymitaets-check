// Laufzeit der Erkennung im Werkzeug (nicht Teil von npm test): node tests/laufzeit.mjs [KB …]
// Drei erfundene Textarten: Fließtext mit wenigen Angaben, dicht gefüllte Briefe, CSV-Tabelle.
import { ladeWoerterbuecher } from "personendaten-erkennung";
import { lesen, pruefen } from "../src/pruefen.ts";

const VOR = ["Klara", "Konrad", "Henrike", "Ludwig", "Mathilde", "Petra", "Jonas", "Rita"], NACH = ["Birkenfeld", "Ulmenhof", "Seefeld", "Brandstätter", "Hasenbein", "Feldhaus", "Moll", "Wiesengrund"];
const name = (i) => `${VOR[i % 8]} ${NACH[(i >> 3) % 8]}`, zwei = (n) => String(n).padStart(2, "0");
const tag = (i) => `${zwei((i % 28) + 1)}.${zwei((i % 12) + 1)}.${1940 + (i % 60)}`;
const SATZ = "Der Bericht beschreibt den Ablauf der Arbeiten im Lager und die Lieferung der neuen Regale. Die Maschinen liefen ohne Störung, der Vorrat reicht bis zum Ende der Woche.\n";
export const ARTEN = {
  Fließtext: (i) => (i % 40 ? SATZ : `Rückfragen beantwortet Frau ${name(i / 40)}, Telefon 030 23125${100 + ((i / 40) % 900)}.\n`),
  Briefe: (i) => `Herr ${name(i)}, geb. ${tag(i)}, wohnt in der Lindenstraße ${(i % 90) + 1}, 10115 Berlin, Fallnummer ${4711000 + i}, Telefon 030 23125${100 + (i % 900)}.\n${i % 4 ? "" : "\n"}`,
  Tabelle: (i) => (i ? `${name(i)};${tag(i)};${4711000 + i};${(i % 20) + 1};030 23125${100 + (i % 900)}\n` : "Name;Geburtsdatum;Fallnummer;Zimmer;Telefon\n"),
};
export const erzeugen = (art, kb) => { let s = ""; for (let i = 0; s.length < kb * 1000; i++) s += ARTEN[art](i); return s; };

if (process.argv[1]?.endsWith("laufzeit.mjs")) {
  await ladeWoerterbuecher();
  const groessen = process.argv.slice(2).map(Number);
  for (const art of Object.keys(ARTEN)) for (const kb of groessen.length ? groessen : [400, 2000, 5000]) {
    const n = art === "Tabelle" ? "x.csv" : "x.txt", b = new TextEncoder().encode(erzeugen(art, kb)), t = performance.now();
    const p = await pruefen(lesen("text", n, b), n);
    console.log(`${art.padEnd(10)} ${String(kb).padStart(5)} KB  ${((performance.now() - t) / 1000).toFixed(1).padStart(5)} s  ${p.treffer.length} Treffer`);
  }
}
