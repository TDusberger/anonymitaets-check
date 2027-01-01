// Ablauf ohne Browser-Bezug: Bytes → Inhalt → Treffer. Der Worker und die Tests in Node rufen dieselben Funktionen auf.
// PDF liest der Hauptthread mit pdf.js (dessen Arbeit im eigenen pdf.js-Worker läuft), siehe src/format/pdf.ts.
import { erkennen } from "./erkennung.ts";
import type { Format } from "./format/erkennen.ts";
import { textLesen } from "./format/text.ts";
import { wordLesen } from "./format/word.ts";
import { heicAngaben } from "./metadaten/heic.ts";
import { jpegAngaben } from "./metadaten/jpeg.ts";
import { pngAngaben } from "./metadaten/png.ts";
import type { Block, Inhalt, Kontext, MetaErgebnis, Pruefung } from "./modell.ts";

export const BILD_HINWEIS = "Bei Bildern werden nur die Metadaten geprüft. Was auf dem Bild zu sehen ist (Gesichter, Namensschilder, Text), wird nicht geprüft.";

const bild = (format: string, m: MetaErgebnis): Inhalt => ({ format, bloecke: [], meta: m.angaben, hinweise: [BILD_HINWEIS, ...m.hinweise], ungeprueft: [], zweifelhaft: [] });

export function lesen(format: Exclude<Format, "pdf">, name: string, b: Uint8Array): Inhalt {
  switch (format) {
    case "text": return textLesen(b, name);
    case "word": return wordLesen(b);
    case "jpeg": return bild("JPEG-Foto", jpegAngaben(b));
    case "png": return bild("PNG-Bild", pngAngaben(b));
    case "heic": return bild("HEIC-Foto", heicAngaben(b));
  }
}

/** Dateiname als eigener Block. Trennzeichen und Endung stören die Erkennung und werden für sie zu Leerzeichen (gleiche Länge). */
export function dateinameBlock(name: string): Block {
  const text = name.normalize("NFC");
  const pruftext = text.replace(/\.\w{1,5}$/, (e) => " ".repeat(e.length)).replace(/_/g, " ").replace(/(?<=\p{L})[.+](?=\p{L})/gu, " ");
  return { bereich: "dateiname", ort: "Dateiname", gruppe: "dateiname", text, pruftext };
}

/** Der Dateiname kommt zuletzt: Namen aus dem Dokument erkennt das Paket dann auch in ihm wieder. */
export async function pruefen(gelesen: Inhalt, name: string, kontext: Kontext, melden?: (anteil?: number) => void, gilt?: () => boolean): Promise<Pruefung | null> {
  const inhalt = { ...gelesen, bloecke: [...gelesen.bloecke, dateinameBlock(name)] };
  const treffer = await erkennen(inhalt.bloecke, kontext, melden, gilt);
  if (!treffer) return null;
  for (const m of inhalt.meta) {
    treffer.push({ art: "METADATEN", text: m.wert, block: -1, start: 0, ende: 0, ort: `Versteckte Angabe: ${m.titel}`, begruendung: m.hinweis ?? "" });
  }
  return { ...inhalt, treffer, kontext };
}
