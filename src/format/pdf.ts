// PDF mit pdf.js: Text, Formularfelder, Anmerkungen und Metadaten lesen, Seiten für die Vorschau zeichnen.
// pdf.js braucht das DOM und läuft deshalb hier im Hauptthread; das Zerlegen der Datei übernimmt der pdf.js-Worker.
// Nichts wird nachgeladen (keine CMaps, Standardschriften, WASM). pdfjs-dist ist exakt auf 6.5.438 festgelegt.
import * as pdfjs from "pdfjs-dist";
import { breitenMesser, glyphenbreiten, paareLesen, stelleZuRechtecken, textebeneBauen, type Ebenenelement, type Glyphen, type Rechteck, type Schriftstil, type Textebene } from "pdf-textaufbereitung";
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { pdfAngaben } from "../metadaten/pdf.ts";
import { Lesefehler, type Block, type Inhalt, type Luecke, type Spanne, type Zweifel } from "../modell.ts";
import { bilderFinden } from "./pdfbilder.ts";

export type { PDFDocumentProxy };

let worker: Worker | null = null;
/** Startet den pdf.js-Worker (gleich beim Öffnen der Seite, danach wird kein Netz mehr gebraucht). */
export function pdfWorkerStarten(): void {
  if (worker) return;
  const w = new Worker(workerUrl, { type: "module" });
  w.addEventListener("error", (e) => {
    e.preventDefault();
    if (worker === w) worker = null; // nächster Versuch mit frischem Worker
  });
  worker = w;
  pdfjs.GlobalWorkerOptions.workerPort = w;
}

const ZEITGRENZE_MS = 60_000, ABBAU_MS = 5_000;

/**
 * Alle PDFs teilen sich einen pdf.js-Worker, deshalb ist immer höchstens eine offen: Die nächste wartet, bis die vorige
 * vollständig abgebaut ist. Sonst lehnt pdf.js sie ab („the worker is being destroyed“) oder verliert mit der alten
 * auch die neue.
 */
let belegt: Promise<void> = Promise.resolve();

/** destroy() bricht laufende Zeichen- und Textaufgaben ab und wartet auf ihr Ende. Hängt der Worker, kommt ein frischer. */
async function abbauen(task: PDFDocumentLoadingTask): Promise<void> {
  const w = worker;
  let uhr = 0;
  const haengt = new Promise<true>((r) => { uhr = window.setTimeout(() => r(true), ABBAU_MS); });
  if (await Promise.race([task.destroy().catch(() => {}), haengt]) && worker === w) { w?.terminate(); worker = null; }
  window.clearTimeout(uhr);
}

/** Öffnet eine PDF. Sie bleibt offen, bis abbruch ausgelöst wird – auch schon während des Öffnens (Ergebnis dann null). */
export async function pdfOeffnen(daten: Uint8Array, abbruch: AbortSignal): Promise<PDFDocumentProxy | null> {
  const davor = belegt;
  let freigeben = () => {};
  belegt = new Promise((r) => { freigeben = r; });
  await davor;
  if (abbruch.aborted) { freigeben(); return null; }
  let task: PDFDocumentLoadingTask;
  try {
    pdfWorkerStarten();
    task = pdfjs.getDocument({ data: daten, useSystemFonts: true, disableAutoFetch: true, disableStream: true, verbosity: pdfjs.VerbosityLevel.ERRORS });
  } catch (e) {
    freigeben();
    throw e;
  }
  const schliessen = () => void abbauen(task).then(freigeben);
  let uhr = 0;
  try {
    const doc = await Promise.race([task.promise, new Promise<never>((_, nein) => {
      uhr = window.setTimeout(() => nein(new Error("Zeitgrenze")), ZEITGRENZE_MS);
      abbruch.addEventListener("abort", () => nein(new Error("abgebrochen")), { once: true });
    })]);
    if (abbruch.aborted) throw new Error("abgebrochen");
    abbruch.addEventListener("abort", schliessen, { once: true });
    return doc;
  } catch (e) {
    schliessen();
    if (abbruch.aborted) return null;
    if (e instanceof Error && e.name === "PasswordException") throw new Lesefehler("Die PDF ist mit einem Kennwort geschützt und kann nicht geprüft werden.");
    throw new Lesefehler("Die PDF konnte nicht gelesen werden. Vielleicht ist sie beschädigt.");
  } finally {
    window.clearTimeout(uhr);
  }
}

/** Unter so vielen Zeichen gilt eine Seite mit Bild als Scan. */
const WENIG_TEXT = 50;

export const bildseite = (nr: number) => `Seite ${nr} enthält offenbar nur ein Bild – Bildinhalte werden in dieser Version nicht geprüft.`;
/** Steuer- und Ersatzzeichen im Text: Das PDF ordnet seinen Buchstaben falsche Zeichen zu (kommt auch in LibreOffice-PDFs vor). */
const KAPUTT = /[\u0001-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\ufffd\ue000-\uf8ff]/;
const unlesbar = (nr: number) => `Seite ${nr}: Einige Zeichen sind in der PDF falsch hinterlegt, oft Umlaute. Angaben können dadurch unvollständig sein oder fehlen.`;
const ohneText = (nr: number) => `Seite ${nr} enthält keinen auslesbaren Text – bitte selbst ansehen.`;

async function textelemente(seite: PDFPageProxy) {
  const t = await seite.getTextContent();
  return { elemente: (t.items.filter((i) => "str" in i) as Ebenenelement[]).map((i) => ({ ...i, str: i.str.normalize("NFC") })), stile: t.styles as Record<string, Schriftstil> };
}

/** Zeichenbreite in einer Ersatzschrift, falls die Seite eine Glyphe nicht zeichnet (1/1000 der Schriftgröße). */
let messen: CanvasRenderingContext2D | null = null;
function messe(z: string): number | undefined {
  messen ??= document.createElement("canvas").getContext("2d");
  if (!messen) return undefined;
  messen.font = "1000px Arial, sans-serif";
  return messen.measureText(z).width;
}
const glyphenVon = (befehle: { fnArray: number[]; argsArray: unknown[] }): Glyphen => ({ breite: breitenMesser(glyphenbreiten(pdfjs.OPS, befehle), messe), paare: paareLesen(pdfjs.OPS, befehle) });
/** Gemeinsam für Prüfung und Vorschau, sonst passen die Stellen nicht. Mehrzeilige Zellen („Yasemin⏎Oberreit“) werden zusammengefasst. */
const seitentextBauen = (elemente: Ebenenelement[], glyphen: Glyphen): Textebene => textebeneBauen(elemente, glyphen, { zellenZusammenfassen: true });

export async function pdfLesen(doc: PDFDocumentProxy, melden: (nr: number, von: number) => void, gilt: () => boolean): Promise<Inhalt | null> {
  const bloecke: Block[] = [];
  const hinweise: string[] = [];
  const ungeprueft: Luecke[] = [];
  const zweifelhaft: Zweifel[] = [];
  const autoren = new Set<string>();
  for (let nr = 1; nr <= doc.numPages; nr++) {
    if (!gilt()) return null;
    melden(nr, doc.numPages);
    const seite = await doc.getPage(nr);
    const { elemente } = await textelemente(seite), befehle = await seite.getOperatorList();
    const { text, zweifelhafteTabellen } = seitentextBauen(elemente, glyphenVon(befehle));
    if (text.trim()) bloecke.push({ bereich: "text", ort: `Seite ${nr}`, gruppe: `seite${nr}`, text, seite: nr, zeilenZaehlen: true });
    for (const { start, ende, art } of zweifelhafteTabellen) {
      const zeile = (bis: number) => text.slice(0, bis).split("\n").length;
      zweifelhaft.push({ ort: `Seite ${nr}, Zeile ${zeile(start)} bis ${zeile(ende)}`, seite: nr, spanne: [start, ende], grund: art });
    }
    if (KAPUTT.test(text)) hinweise.push(unlesbar(nr));
    const bilder = bilderFinden(befehle, pdfjs.OPS);
    if (bilder.length) ungeprueft.push({ ort: `Seite ${nr}`, anzahl: { bild: bilder.length }, seite: nr, rechtecke: bilder.map((r) => [r.x1, r.y1, r.x2, r.y2]) });
    if (text.replace(/\s/g, "").length < WENIG_TEXT) {
      if (bilder.length) hinweise.push(bildseite(nr));
      else if (!text.trim() && befehle.fnArray.length) hinweise.push(ohneText(nr));
    }
    let felder = 0, notizen = 0;
    for (const a of await seite.getAnnotations()) {
      const feld = a.fieldType === "Tx" || a.fieldType === "Ch";
      const inhalt = String((feld ? [a.fieldValue].flat().join(", ") : a.contentsObj?.str) ?? "").trim();
      if (!feld && a.subtype !== "Link" && a.titleObj?.str) autoren.add(a.titleObj.str);
      if (a.subtype === "Link" && /^(mailto|tel):/i.test(a.url ?? "")) {
        const ziel = String(a.url).replace(/\?.*$/, "").replace(/^mailto:/i, "E-Mail: ").replace(/^tel:/i, "Telefon: ");
        if (!text.includes(ziel.replace(/^.*?: /, ""))) bloecke.push({ bereich: "link", ort: `Seite ${nr}, Linkziel`, gruppe: `link${nr}`, text: ziel, seite: nr, rechteck: a.rect });
      } else if (inhalt) {
        // Etikett aus dem Feldnamen: „Telefon: 030 …“ hilft der Erkennung
        const name = feld ? String(a.alternativeText || a.fieldName || "").replace(/\s+/g, " ").slice(0, 60) : "";
        bloecke.push({
          bereich: feld ? "formular" : "anmerkung", ort: `Seite ${nr}, ${feld ? `Formularfeld ${++felder}` : `Anmerkung ${++notizen}`}`,
          gruppe: `seite${nr}/felder${felder}/${notizen}`, text: name ? `${name}: ${inhalt}` : inhalt, seite: nr, rechteck: a.rect,
        });
      }
    }
    seite.cleanup();
  }
  const { info, metadata } = await doc.getMetadata().catch(() => ({ info: {}, metadata: null }));
  const meta = pdfAngaben(info as Record<string, unknown>, metadata?.getRaw() ?? null);
  for (const a of autoren) meta.push({ titel: "Name an Anmerkungen", wert: a });
  const anhaenge = ((await doc.getAttachments().catch(() => null)) as Map<string, unknown> | null)?.size ?? 0;
  if (anhaenge) ungeprueft.push({ ort: "Anhang der PDF", anzahl: { datei: anhaenge } });
  return { format: `PDF-Dokument, ${doc.numPages === 1 ? "1 Seite" : `${doc.numPages} Seiten`}`, bloecke, meta, hinweise, ungeprueft, zweifelhaft };
}

// ---------- Vorschau ----------

export interface Marke { links: number; oben: number; breite: number; hoehe: number }

/** Zeichnet eine Seite und liefert eine Funktion, die Textstellen auf Marken (Anteile von Breite und Höhe) abbildet. */
export async function seiteZeichnen(doc: PDFDocumentProxy, nr: number, breite: number): Promise<{ canvas: HTMLCanvasElement; marken: (b: Pick<Block, "rechteck">, stelle: Spanne) => Marke[] }> {
  const seite = await doc.getPage(nr);
  const eins = seite.getViewport({ scale: 1 });
  // Obergrenze, damit große Formate den Speicher nicht sprengen
  const faktor = Math.min((breite * Math.min(window.devicePixelRatio || 1, 2)) / eins.width, Math.sqrt(16_000_000 / (eins.width * eins.height)));
  const ansicht = seite.getViewport({ scale: faktor });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(ansicht.width);
  canvas.height = Math.ceil(ansicht.height);
  await seite.render({ canvas, viewport: ansicht, background: "#ffffff" }).promise;
  const { elemente, stile } = await textelemente(seite);
  const glyphen = glyphenVon(await seite.getOperatorList()), seitentext = seitentextBauen(elemente, glyphen);
  const zuMarke = (r: Rechteck): Marke => {
    const [a, b] = eins.convertToViewportPoint(r.x1, r.y1), [c, d] = eins.convertToViewportPoint(r.x2, r.y2);
    return { links: Math.min(a, c) / eins.width, oben: Math.min(b, d) / eins.height, breite: Math.abs(a - c) / eins.width, hoehe: Math.abs(b - d) / eins.height };
  };
  return {
    canvas,
    marken: (b, [von, bis]) => {
      if (b.rechteck) { const [x1, y1, x2, y2] = b.rechteck; return [zuMarke({ x1, y1, x2, y2 })]; }
      return stelleZuRechtecken(seitentext, von, bis, stile, glyphen.breite).map(zuMarke);
    },
  };
}
