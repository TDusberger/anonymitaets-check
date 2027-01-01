// Build-Ausgabe, CSP und Kopf-Modul. Prüft auch, dass die Prüfungen wirklich anschlagen.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { moduldateien, pruefsummePruefen } from "../src/gemeinsam/kopf/pruefsumme.mjs";
import { gruppe, PROJEKT } from "./hilfen.mjs";
import { routenAnwenden, routenAusVercelJson } from "./vercel-server.mjs";

export async function ausfuehren() {
  const g = gruppe("Build, CSP, Kopf-Modul");
  const r = spawnSync(process.execPath, ["scripts/check-build.mjs"], { cwd: PROJEKT, encoding: "utf8" });
  g.pruefe("scripts/check-build.mjs", r.status === 0, (r.stdout + r.stderr).trim());

  const routen = routenAusVercelJson();
  const { header } = routenAnwenden(routen, "/");
  const csp = header["content-security-policy"];
  g.pruefe("CSP: Browser sperrt jede Verbindung (connect-src 'none')", csp.includes("connect-src 'none'"));
  g.pruefe("CSP gilt auch für die Worker-Dateien", routenAnwenden(routen, "/assets/worker-x.js").header["content-security-policy"] === csp);
  g.pruefe("Startseite nicht dauerhaft zwischengespeichert, assets schon", header["cache-control"] === "no-cache" && /immutable/.test(routenAnwenden(routen, "/assets/a.js").header["cache-control"]));

  // Icons aus dusberger-com/docs/icons/anonymitaets-check
  const lies = (n) => readFileSync(join(PROJEKT, "public", n)), svg = lies("favicon.svg").toString(), ico = lies("favicon.ico"), apple = lies("apple-touch-icon.png");
  const masse = (b) => (b.readUInt32BE(0) === 0x89504e47 ? `${b.readUInt32BE(16)}×${b.readUInt32BE(20)}` : null);
  g.pruefe("Favicon: Lupe mit Person, weiß auf Schieferblau", svg.includes('data-zeichen="lupe-person"') && /#1f3a5f/i.test(svg) && /#ffffff/i.test(svg));
  g.pruefe("favicon.ico mit 16 und 32 px, Apple-Icon 180 px", ico.readUInt16LE(4) === 2 && [0, 1].map((i) => masse(ico.subarray(ico.readUInt32LE(18 + 16 * i)))).join() === "16×16,32×32" && masse(apple) === "180×180");
  g.pruefe("Icons eine Woche zwischengespeichert", ["/favicon.svg", "/favicon.ico", "/apple-touch-icon.png"].every((p) => routenAnwenden(routen, p).header["cache-control"] === "public, max-age=604800"));

  const kopf = join(PROJEKT, "src", "gemeinsam", "kopf");
  g.pruefe("Kopf-Modul: Prüfsumme stimmt", pruefsummePruefen(kopf).length === 0, pruefsummePruefen(kopf).join(", "));
  const quelle = join(PROJEKT, "..", "dusberger-com", "gemeinsam", "kopf");
  if (existsSync(quelle)) {
    const quelltext = (o, n) => readFileSync(join(o, n), "utf8").replace(/\r\n/g, "\n");
    // Nur Auskunft: Dort kann gerade gearbeitet werden, verteilt wird mit kopf-verteilen
    const gleich = moduldateien(quelle).every((n) => existsSync(join(kopf, n)) && quelltext(quelle, n) === quelltext(kopf, n));
    console.log(`  ${gleich ? "·" : "!"} Kopf-Modul ist ${gleich ? "auf dem Stand von" : "älter oder neuer als die Fassung in"} dusberger-com`);
  }
  const v = (n) => JSON.parse(readFileSync(join(PROJEKT, "package.json"), "utf8")).dependencies[n];
  g.pruefe("pdfjs-dist und Erkennung fest eingebunden", v("pdfjs-dist") === "6.5.438" && v("personendaten-erkennung").endsWith("#v1.6.1"));
  g.pruefe("Textaufbereitung fest eingebunden", v("pdf-textaufbereitung") === "github:TDusberger/pdf-textaufbereitung#v1.1.0");
  // „npm install“ allein behält bei einem neuen Tag die alte Fassung; deshalb auch Sperrdatei und Installiertes prüfen
  const json = (...n) => JSON.parse(readFileSync(join(PROJEKT, ...n), "utf8"));
  const sperre = json("package-lock.json").packages;
  for (const paket of ["personendaten-erkennung", "pdf-textaufbereitung"]) {
    const soll = v(paket).split("#v")[1];
    const staende = [sperre[""].dependencies[paket].split("#v")[1], sperre[`node_modules/${paket}`].version, json("node_modules", paket, "package.json").version];
    g.pruefe(`${paket}: Sperrdatei und installierte Fassung wie in package.json`, staende.every((x) => x === soll), staende.join(", "));
  }
  return g;
}
