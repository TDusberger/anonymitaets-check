// HEIC/HEIF: EXIF und XMP aus dem ISO-Container lesen (nicht aus dem Projekt metadaten, dort gibt es HEIC nicht).
// Weg: Box „meta“ → „iinf“ (welche Objekte gibt es) → „iloc“ (wo liegen ihre Bytes). Das Bild wird nicht dekodiert.
import type { Meta, MetaErgebnis } from "../modell.ts";
import { Lesefehler } from "../modell.ts";
import { ascii, latin1, u16be, u32be } from "./bytes.ts";
import { exifAngaben, exifHinweis, tiffLesen } from "./exif.ts";
import { ergaenzen } from "./modell.ts";
import { xmpAngaben } from "./xmp.ts";

interface Box { typ: string; start: number; ende: number }

function boxen(b: Uint8Array, von: number, bis: number): Box[] {
  const out: Box[] = [];
  let o = von;
  while (o + 8 <= bis) {
    let l = u32be(b, o), kopf = 8;
    if (l === 1) { l = u32be(b, o + 8) * 2 ** 32 + u32be(b, o + 12); kopf = 16; }
    else if (l === 0) l = bis - o;
    if (l < kopf || o + l > bis) break;
    out.push({ typ: ascii(b, o + 4, 4), start: o + kopf, ende: o + l });
    o += l;
  }
  return out;
}

/** Vorzeichenlose Zahl mit 0, 2, 4 oder 8 Bytes (Feldgrößen in „iloc“). */
function zahl(b: Uint8Array, o: number, n: number): number {
  let w = 0;
  for (let i = 0; i < n; i++) w = w * 256 + (b[o + i] ?? 0);
  return w;
}

export function heicAngaben(b: Uint8Array): MetaErgebnis {
  const angaben: Meta[] = [];
  const hinweise: string[] = [];
  const meta = boxen(b, 0, b.length).find((x) => x.typ === "meta");
  if (!meta) throw new Lesefehler("Die HEIC-Datei ist beschädigt oder unvollständig.");
  const innen = boxen(b, meta.start + 4, meta.ende);
  const iinf = innen.find((x) => x.typ === "iinf"), iloc = innen.find((x) => x.typ === "iloc"), idat = innen.find((x) => x.typ === "idat");
  if (!iinf || !iloc) return { angaben, hinweise };

  const gesucht = new Map<number, "exif" | "xmp">();
  for (const x of boxen(b, iinf.start + (b[iinf.start] === 0 ? 6 : 8), iinf.ende)) {
    if (x.typ !== "infe" || b[x.start] < 2) continue;
    const breit = b[x.start] === 3; // Kennung mit 4 statt 2 Bytes
    const id = zahl(b, x.start + 4, breit ? 4 : 2), p = x.start + 4 + (breit ? 4 : 2) + 2;
    const typ = ascii(b, p, 4);
    if (typ === "Exif") gesucht.set(id, "exif");
    else if (typ === "mime" && latin1(b.subarray(p + 4, x.ende)).includes("application/rdf+xml")) gesucht.set(id, "xmp");
  }

  const v = b[iloc.start];
  let o = iloc.start + 4;
  const offG = b[o] >> 4, laengeG = b[o] & 15, basisG = b[o + 1] >> 4, indexG = v ? b[o + 1] & 15 : 0;
  o += 2;
  const idG = v < 2 ? 2 : 4;
  const anzahl = zahl(b, o, idG);
  o += idG;
  for (let i = 0; i < anzahl && o < iloc.ende; i++) {
    const id = zahl(b, o, idG);
    o += idG;
    let methode = 0;
    if (v) { methode = u16be(b, o) & 15; o += 2; }
    o += 2; // data_reference_index
    const basis = zahl(b, o, basisG);
    o += basisG;
    const teile = u16be(b, o);
    o += 2;
    const stuecke: Uint8Array[] = [];
    for (let t = 0; t < teile && o < iloc.ende; t++) {
      o += indexG;
      const ab = basis + zahl(b, o, offG) + (methode === 1 ? (idat?.start ?? 0) : 0);
      const laenge = zahl(b, o + offG, laengeG);
      o += offG + laengeG;
      if (methode < 2) stuecke.push(b.subarray(ab, Math.min(b.length, ab + laenge)));
    }
    const art = gesucht.get(id);
    if (!art || !stuecke.length) continue;
    const daten = stuecke.length === 1 ? stuecke[0] : new Uint8Array(stuecke.flatMap((s) => [...s]));
    if (art === "xmp") { ergaenzen(angaben, xmpAngaben(new TextDecoder("utf-8").decode(daten)), "XMP"); continue; }
    // Vor dem TIFF-Kopf stehen 4 Bytes Versatz, oft gefolgt von „Exif\0\0“
    const t = daten.length > 8 ? tiffLesen(daten.subarray(4 + u32be(daten, 0))) : null;
    if (!t) continue;
    const e = exifAngaben(t);
    angaben.unshift(...e.angaben);
    hinweise.push(...exifHinweis(e.weitere));
  }
  return { angaben, hinweise };
}
