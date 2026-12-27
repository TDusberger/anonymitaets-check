// Kopie aus dem Projekt metadaten (src/formate/png.ts), auf das Lesen gekürzt. Änderungen dort nachziehen.
import { unzlibSync } from "fflate";
import type { Meta, MetaErgebnis } from "../modell.ts";
import { Lesefehler } from "../modell.ts";
import { ascii, datumLesbar, kurz, latin1, u32be } from "./bytes.ts";
import { exifAngaben, exifHinweis, tiffLesen } from "./exif.ts";
import { ergaenzen } from "./modell.ts";
import { xmpAngaben } from "./xmp.ts";

const SIGNATUR = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

interface Chunk {
  typ: string;
  daten: Uint8Array;
}

export function pngZerlegen(b: Uint8Array): Chunk[] {
  if (!SIGNATUR.every((x, i) => b[i] === x)) throw new Lesefehler("Keine gültige PNG-Datei.");
  const out: Chunk[] = [];
  let o = 8;
  while (o + 12 <= b.length) {
    const l = u32be(b, o);
    const typ = ascii(b, o + 4, 4);
    if (o + 12 + l > b.length) throw new Lesefehler("PNG-Datei unvollständig.");
    out.push({ typ, daten: b.subarray(o + 8, o + 8 + l) });
    o += 12 + l;
    if (typ === "IEND") break;
  }
  return out;
}

const TEXT = new Set(["tEXt", "zTXt", "iTXt"]);

const SCHLUESSEL: Record<string, { titel: string; datum?: boolean }> = {
  title: { titel: "Titel" },
  author: { titel: "Autor" },
  description: { titel: "Beschreibung" },
  copyright: { titel: "Copyright" },
  "creation time": { titel: "Erstellt am", datum: true },
  software: { titel: "Software" },
  disclaimer: { titel: "Haftungsausschluss" },
  warning: { titel: "Warnhinweis" },
  source: { titel: "Gerät (Quelle)" },
  comment: { titel: "Kommentar" },
  "date:create": { titel: "Erstellt am", datum: true },
  "date:modify": { titel: "Geändert am", datum: true },
  "date:timestamp": { titel: "Zeitstempel", datum: true },
  parameters: { titel: "Erzeugungsparameter (KI-Bildgenerator)" },
  prompt: { titel: "Erzeugungsparameter (KI-Bildgenerator)" },
};

function textChunkLesen(c: Chunk): { schluessel: string; wert: string } {
  const d = c.daten;
  const null1 = d.indexOf(0);
  const schluessel = latin1(d.subarray(0, null1 < 0 ? d.length : null1));
  if (null1 < 0) return { schluessel, wert: "" };
  try {
    if (c.typ === "tEXt") return { schluessel, wert: latin1(d.subarray(null1 + 1)) };
    if (c.typ === "zTXt") return { schluessel, wert: latin1(unzlibSync(d.subarray(null1 + 2))) };
    // iTXt: Schlüssel\0 Flag Methode Sprache\0 übersetzter Schlüssel\0 Text
    const komprimiert = d[null1 + 1] === 1;
    let p = null1 + 3;
    p = d.indexOf(0, p) + 1;
    p = d.indexOf(0, p) + 1;
    const roh = d.subarray(p);
    return { schluessel, wert: new TextDecoder("utf-8").decode(komprimiert ? unzlibSync(roh) : roh) };
  } catch {
    return { schluessel, wert: "(nicht lesbar)" };
  }
}

/** ImageMagick legt EXIF als Hex-Text ab („Raw profile type exif“). */
function rohprofilBytes(wert: string): Uint8Array | null {
  const m = /^\s*\S+\s+\d+\s+([0-9a-f\s]+)$/i.exec(wert);
  if (!m) return null;
  const hex = m[1].replace(/\s+/g, "");
  const out = new Uint8Array(hex.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

/** Versteckte Angaben eines PNG-Bildes. */
export function pngAngaben(b: Uint8Array): MetaErgebnis {
  const angaben: Meta[] = [];
  const hinweise: string[] = [];
  const exif = (roh: Uint8Array | null) => {
    const t = roh && tiffLesen(roh);
    if (!t) return;
    const e = exifAngaben(t);
    angaben.push(...e.angaben);
    hinweise.push(...exifHinweis(e.weitere));
  };
  for (const c of pngZerlegen(b)) {
    if (TEXT.has(c.typ)) {
      const { schluessel, wert } = textChunkLesen(c);
      const k = schluessel.toLowerCase();
      if (k === "xml:com.adobe.xmp") ergaenzen(angaben, xmpAngaben(wert), "XMP");
      else if (k.startsWith("raw profile type")) {
        const roh = rohprofilBytes(wert);
        exif(roh && roh.subarray(roh[0] === 0x45 ? 6 : 0));
      } else {
        const s = SCHLUESSEL[k] ?? { titel: `Textangabe „${kurz(schluessel, 40)}“` };
        const w = s.datum ? datumLesbar(wert) : kurz(wert, 200);
        if (w) angaben.push({ titel: s.titel, wert: w });
      }
    } else if (c.typ === "eXIf") exif(c.daten);
    else if (c.typ === "tIME" && c.daten.length >= 7) {
      const d = c.daten, z = (n: number) => String(n).padStart(2, "0");
      angaben.push({ titel: "Zuletzt geändert", wert: `${z(d[3])}.${z(d[2])}.${(d[0] << 8) | d[1]}, ${z(d[4])}:${z(d[5])}` });
    }
  }
  return { angaben, hinweise };
}
