// Kopie aus dem Projekt metadaten (src/formate/jpeg.ts), auf das Lesen gekürzt. Änderungen dort nachziehen.
import type { Meta, MetaErgebnis } from "../modell.ts";
import { Lesefehler } from "../modell.ts";
import { beginntMit, u16be } from "./bytes.ts";
import { exifAngaben, exifHinweis, tiffLesen } from "./exif.ts";
import { ergaenzen } from "./modell.ts";
import { iptcAngaben, iptcLesen, xmpAngaben } from "./xmp.ts";

interface Segment {
  marker: number;
  /** Komplettes Segment inkl. Marker (bei SOS inkl. Bilddaten). */
  roh: Uint8Array;
  /** Nutzdaten nach dem Längenfeld. */
  daten: Uint8Array;
}

const EXIF_KENNUNG = "Exif\0\0";
const XMP_KENNUNG = "http://ns.adobe.com/xap/1.0/\0";
const XMP_ERW_KENNUNG = "http://ns.adobe.com/xmp/extension/\0";

export function jpegZerlegen(b: Uint8Array): { segmente: Segment[]; anhang: Uint8Array } {
  if (!(b[0] === 0xff && b[1] === 0xd8)) throw new Lesefehler("Keine gültige JPEG-Datei.");
  const segmente: Segment[] = [];
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xff) throw new Lesefehler("JPEG-Struktur beschädigt.");
    while (b[i + 1] === 0xff) i++; // Füllbytes
    const marker = b[i + 1];
    if (marker === 0xd9) {
      segmente.push({ marker, roh: b.subarray(i, i + 2), daten: new Uint8Array(0) });
      i += 2;
      break;
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      segmente.push({ marker, roh: b.subarray(i, i + 2), daten: new Uint8Array(0) });
      i += 2;
      continue;
    }
    if (i + 4 > b.length) throw new Lesefehler("JPEG-Datei unvollständig.");
    const laenge = u16be(b, i + 2);
    let ende = i + 2 + laenge;
    if (ende > b.length) throw new Lesefehler("JPEG-Datei unvollständig.");
    if (marker === 0xda) {
      // Bilddaten bis zum nächsten echten Marker (nicht FF00, nicht RSTn)
      let j = ende;
      while (j < b.length - 1) {
        if (b[j] === 0xff) {
          const n = b[j + 1];
          if (n !== 0x00 && n !== 0xff && !(n >= 0xd0 && n <= 0xd7)) break;
        }
        j++;
      }
      ende = j >= b.length - 1 ? b.length : j;
    }
    segmente.push({ marker, roh: b.subarray(i, ende), daten: b.subarray(i + 4, i + 2 + laenge) });
    i = ende;
  }
  return { segmente, anhang: b.subarray(i) };
}

/** Versteckte Angaben eines JPEG-Fotos. */
export function jpegAngaben(b: Uint8Array): MetaErgebnis {
  const { segmente, anhang } = jpegZerlegen(b);
  const angaben: Meta[] = [];
  const hinweise: string[] = [];
  for (const s of segmente) {
    if (s.marker === 0xe1 && beginntMit(s.daten, EXIF_KENNUNG)) {
      const t = tiffLesen(s.daten.subarray(6));
      if (!t) continue;
      const e = exifAngaben(t);
      angaben.push(...e.angaben);
      hinweise.push(...exifHinweis(e.weitere));
    } else if (s.marker === 0xe1 && (beginntMit(s.daten, XMP_KENNUNG) || beginntMit(s.daten, XMP_ERW_KENNUNG))) {
      ergaenzen(angaben, xmpAngaben(new TextDecoder("utf-8").decode(s.daten)), "XMP");
    } else if (s.marker === 0xed && beginntMit(s.daten, "Photoshop 3.0\0")) {
      ergaenzen(angaben, iptcAngaben(iptcLesen(s.daten.subarray(14))), "IPTC");
    } else if (s.marker === 0xfe) {
      const wert = new TextDecoder("utf-8").decode(s.daten).replace(/\0+$/, "").trim().slice(0, 200);
      if (wert) angaben.push({ titel: "JPEG-Kommentar", wert });
    }
  }
  if (anhang.some((x) => x !== 0)) angaben.push({ titel: "Angehängte Daten (z. B. Zusatzbilder, Bewegtbild)", wert: `${Math.max(1, Math.round(anhang.length / 1024))} KB hinter dem Bild` });
  return { angaben, hinweise };
}
