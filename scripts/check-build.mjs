// Prüft dist/ nach dem Build (nach dem Vorbild pdf-zu-bild):
//  1) keine externen Ressourcen, keine Netzwerk-APIs im eigenen Code, kein eval, kein innerHTML
//  2) keine internen Begriffe (scripts/interne-begriffe.mjs); ausgenommen sind die Wortlisten der Erkennung
//  3) pdf.js-Worker und eigener Worker als eigene Dateien, Wortlisten nicht in der Startdatei
//  4) Schriften und Lizenzen vollständig, Kopf-Modul unverändert (Prüfsumme), nur helles Erscheinungsbild
//  5) strenge CSP in vercel.json
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { APPS } from "../src/gemeinsam/kopf/apps.ts";
import { pruefsummePruefen } from "../src/gemeinsam/kopf/pruefsumme.mjs";
import { QUELLCODE } from "../src/texte.ts";
import { anzahlExporte } from "../src/workerMuster.ts";
import { NICHT_GELADEN, QUELLEN_GELADEN } from "../src/wortlisten.ts";
import { interneBegriffeZaehlen, quelltexteDurchsuchen } from "./interne-begriffe.mjs";

const OUT = "dist";
const probleme = [];
const fehler = (t) => probleme.push(t);
if (!existsSync(join(OUT, "index.html"))) { console.error("✗ dist/index.html fehlt – bitte „npm run build“ ausführen."); process.exit(1); }

const dateien = readdirSync(OUT, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).replaceAll("\\", "/").slice(OUT.length + 1));
const text = (d) => readFileSync(join(OUT, d), "utf8");
const istText = (d) => /\.(html|js|css|svg|json|txt)$/.test(d);
const WORTLISTE = /^assets\/(worker|haeufige-woerter|fachwoerter-[\w-]+?|arzneimittel|englisch|namensbremse|berufe-wikidata|dist)-[\w-]{8}\.js$/;
const html = text("index.html");

// ---- 1) externe Ressourcen, Netzwerk, eval ----
const ERLAUBT = new Set([
  "https://www.dusberger.com/", "https://www.dusberger.com/#werkzeuge", "https://www.dusberger.com/#ueber", "https://www.dusberger.com/#kontakt",
  "https://www.dusberger.com/impressum/", "https://www.dusberger.com/datenschutz/", QUELLCODE,
  ...APPS.filter((a) => a.status === "live").map((a) => a.url),
]);
for (const d of dateien.filter((d) => /\.(html|css)$/.test(d))) {
  const s = text(d);
  for (const m of s.matchAll(/<(\w+)[^>]*?\b(?:src|href)\s*=\s*["']?\s*((?:https?:)?\/\/[^"'\s>]+)/gi)) if (m[1].toLowerCase() !== "a" || !ERLAUBT.has(m[2])) fehler(`${d}: externe Ressource ${m[2]}`);
  for (const m of s.matchAll(/(?:url\(\s*["']?|@import\s+["'])((?:https?:)?\/\/[^"')\s]+)/gi)) fehler(`${d}: externe Ressource ${m[1]}`);
}
if (/<script(?![^>]*\ssrc=)|<style|\sstyle=|\son\w+=/i.test(html)) fehler("index.html: eingebettetes Skript oder Stil (CSP)");
for (const d of dateien.filter(istText)) {
  const s = text(d);
  for (const cdn of ["cdnjs", "jsdelivr", "unpkg", "googleapis", "gstatic", "googletagmanager", "google-analytics"]) if (s.includes(cdn)) fehler(`${d}: Verweis auf „${cdn}“`);
  if (d.endsWith(".js")) {
    if (/\bimport\s*\(?\s*["'](https?:)?\/\/[^"']+["']/.test(s)) fehler(`${d}: externer Import`);
    if (/\beval\s*\(|\bnew\s+Function\s*\(/.test(s)) fehler(`${d}: enthält eval/new Function`);
  }
}
for (const e of readdirSync("src", { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith(".ts"))) {
  const p = join(e.parentPath, e.name), code = readFileSync(p, "utf8").replace(/^\s*(\/\/|\*|\/\*).*$/gm, "");
  if (/\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write)\b/.test(code)) fehler(`${p}: innerHTML o. Ä.`);
  if (/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|EventSource|localStorage\.setItem|sessionStorage|indexedDB|document\.cookie/.test(code)) fehler(`${p}: Netzwerkzugriff oder Speicherung`);
}

// ---- 2) interne Begriffe ----
for (const d of dateien.filter((d) => istText(d) && !WORTLISTE.test(d))) { const n = interneBegriffeZaehlen(text(d)); if (n) fehler(`${d}: enthält ${n}× einen internen Begriff`); }
for (const d of quelltexteDurchsuchen(".")) fehler(`Quelltext ${d}: enthält einen internen Begriff`);

// ---- 3) Worker und Wortlisten ----
const pdfWorker = dateien.filter((d) => /^assets\/pdf\.worker\.min-[\w-]+\.js$/.test(d));
if (pdfWorker.length !== 1) fehler("pdf.js-Worker: genau eine eigene Datei erwartet");
else if (text(pdfWorker[0]) !== readFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "utf8") || anzahlExporte(text(pdfWorker[0])) !== 1) fehler("pdf.js-Worker weicht vom Original ab");
if (dateien.filter((d) => /^assets\/worker-[\w-]+\.js$/.test(d)).length !== 1) fehler("eigener Worker fehlt");
// Jede Wortliste, die das Paket nachlädt, muss als eigene Datei ausgeliefert werden (und als Wortliste bekannt sein),
// außer dem Fachlexikon, das die Erkennung nicht braucht: Es darf nicht in dist/ liegen
const nachgeladen = [...readFileSync("node_modules/personendaten-erkennung/dist/stufe1/werkzeuge.js", "utf8").matchAll(/import\('\.\.\/woerterbuecher\/([\w-]+)\.js'\)/g)].map((m) => m[1]);
if (nachgeladen.length < 9) fehler("nachgeladene Wortlisten des Pakets nicht gefunden");
for (const n of NICHT_GELADEN) {
  if (!nachgeladen.includes(n)) fehler(`src/wortlisten.ts: ${n} gibt es im Paket nicht mehr`);
  if (dateien.some((d) => d.startsWith(`assets/${n}-`))) fehler(`Wortliste wird unnötig ausgeliefert: ${n}`);
}
for (const n of nachgeladen.filter((n) => !NICHT_GELADEN.includes(n))) if (!dateien.some((d) => d.startsWith(`assets/${n}-`) && WORTLISTE.test(d))) fehler(`Wortliste fehlt oder ist unbekannt: ${n}`);
const start = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
if (!start.length) fehler("Startdatei fehlt");
for (const d of start) if (/ladeWoerterbuecher|Mod 97/.test(text(d))) fehler(`${d}: Erkennung steckt in der Startdatei (soll nur im Worker laufen)`);

// ---- 4) Schriften, Lizenzen, Kopf-Modul, Farben ----
for (const s of ["inter-latin-400", "inter-latin-500", "inter-latin-600", "outfit-latin-300", "outfit-latin-500"]) if (!dateien.some((d) => d.startsWith(`assets/${s}-normal-`) && d.endsWith(".woff2"))) fehler(`Schrift fehlt: ${s}`);
for (const n of ["pdf.js", "fflate", "pdf-textaufbereitung", "Inter", "Outfit"]) if (!html.includes(`<b>${n}</b>`)) fehler(`index.html: Lizenz für ${n} fehlt`);
if ((html.match(/SIL OPEN FONT LICENSE Version 1\.1/g) ?? []).length !== 2) fehler("index.html: zwei OFL-Lizenztexte erwartet");
if (/\{\{\w+\}\}/.test(html)) fehler("index.html: offener Platzhalter");
const lizenzen = dateien.find((d) => /^assets\/lizenzen-[\w-]+\.js$/.test(d));
if (!lizenzen) fehler("Lizenzen der Wortlisten fehlen");
else for (const q of QUELLEN_GELADEN) for (const f of ["was", "quelle", "stand", "lizenz", "url", "lizenztext"]) if (q[f] && !text(lizenzen).includes(q[f])) fehler(`Lizenzen: „${f}“ zu „${q.was}“ fehlt`);
const paket = "node_modules/personendaten-erkennung";
for (const [n, quelle] of [...readdirSync(`${paket}/lizenztexte`).map((d) => [d, `${paket}/lizenztexte/${d}`]), ["personendaten-erkennung-LICENSE.txt", `${paket}/LICENSE`]]) {
  if (!dateien.includes(`lizenztexte/${n}`) || !readFileSync(join(OUT, "lizenztexte", n)).equals(readFileSync(quelle))) fehler(`Lizenztext fehlt oder weicht ab: ${n}`);
}
for (const f of pruefsummePruefen("src/gemeinsam/kopf")) fehler(`src/gemeinsam/kopf: ${f} (Kopie nicht von Hand ändern)`);
if ((html.match(/<header class="dk-kopf"/g) ?? []).length !== 1 || !html.includes('id="vollmenue"')) fehler("gemeinsame Kopfleiste fehlt");
const css = dateien.filter((d) => d.endsWith(".css")).map(text).join("\n");
if (/prefers-color-scheme|data-farbschema|color-scheme:\s*dark/.test(css)) fehler("CSS: Dunkel-Regeln");
if (/#0f3b3d|#9a5414|#e8b98a/i.test(css)) fehler("CSS: Reste von Petrol/Kupfer");
if (!/<meta name="theme-color" content="#f2f3f2"/.test(html)) fehler("theme-color #f2f3f2 fehlt");
for (const d of ["favicon.svg", "favicon.ico", "apple-touch-icon.png"]) if (!dateien.includes(d)) fehler(`Pflichtdatei fehlt: ${d}`);

// ---- 5) CSP ----
const alle = JSON.parse(readFileSync("vercel.json", "utf8")).headers.find((h) => h.source === "/(.*)").headers;
const csp = alle.find((h) => h.key === "Content-Security-Policy")?.value ?? "";
for (const r of ["default-src 'self'", "script-src 'self'", "style-src 'self'", "connect-src 'none'", "worker-src 'self'", "object-src 'none'", "form-action 'none'", "frame-ancestors 'none'"]) if (!csp.split("; ").includes(r)) fehler(`vercel.json: CSP ohne „${r}“`);
if (/unsafe|https?:|\*|blob:|data:/.test(csp)) fehler("vercel.json: CSP zu weit");
for (const h of ["X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy", "Cross-Origin-Opener-Policy", "X-Frame-Options", "Strict-Transport-Security"]) if (!alle.some((x) => x.key === h)) fehler(`vercel.json: ${h} fehlt`);

const kb = Math.round(dateien.reduce((s, d) => s + statSync(join(OUT, d)).size, 0) / 1024);
if (probleme.length) { console.error(`✗ dist/ (${dateien.length} Dateien, ${kb} KB) – Prüfung fehlgeschlagen:\n  ${probleme.join("\n  ")}`); process.exit(1); }
console.log(`✓ dist/ (${dateien.length} Dateien, ${kb} KB): keine externen Ressourcen, kein eval/innerHTML, Worker und Wortlisten getrennt, Lizenzen vollständig, Kopf-Modul unverändert, CSP streng.`);
