// PDF: Dokumentinfo und XMP. Die Einordnung stammt aus dem Projekt metadaten (src/formate/pdf.ts); gelesen wird hier
// mit pdf.js, das ohnehin für den Text gebraucht wird (dort: pdf-lib).
import type { Meta } from "../modell.ts";
import { datumLesbar, kurz } from "./bytes.ts";
import { ergaenzen } from "./modell.ts";
import { xmpAngaben } from "./xmp.ts";

const INFO: [string, string, boolean?][] = [
  ["Author", "Autor"], ["Title", "Titel"], ["Subject", "Betreff"], ["Keywords", "Stichwörter"],
  ["Creator", "Erstellt mit (Programm)"], ["Producer", "PDF erzeugt mit"],
  ["CreationDate", "Erstellt am", true], ["ModDate", "Zuletzt geändert am", true],
];

function pdfDatum(s: string): string {
  const m = /^D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?/.exec(s);
  if (!m) return kurz(s);
  return datumLesbar(`${m[1]}-${m[2] ?? "01"}-${m[3] ?? "01"}${m[4] ? `T${m[4]}:${m[5] ?? "00"}` : ""}`);
}

/** info und xmp aus PDFDocumentProxy.getMetadata(). */
export function pdfAngaben(info: Record<string, unknown>, xmp: string | null): Meta[] {
  const out: Meta[] = [];
  for (const [k, titel, datum] of INFO) {
    const w = info[k];
    if (typeof w === "string" && w.trim()) out.push({ titel, wert: datum ? pdfDatum(w) : kurz(w) });
  }
  for (const [k, w] of Object.entries((info.Custom ?? {}) as Record<string, unknown>)) {
    const t = typeof w === "object" && w && "name" in w ? String(w.name) : String(w ?? "");
    if (t.trim()) out.push({ titel: `Eigene Eigenschaft „${kurz(k, 50)}“`, wert: kurz(t) });
  }
  if (xmp) ergaenzen(out, xmpAngaben(xmp), "XMP");
  return out;
}
