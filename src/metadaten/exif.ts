// Kopie aus dem Projekt metadaten (src/formate/exif.ts), auf das Lesen gekürzt. Änderungen dort nachziehen.
import type { Meta } from "../modell.ts";
import { datumLesbar, kurz } from "./bytes.ts";
import { ergaenzen, GERAET_WARNUNG } from "./modell.ts";
import { iptcAngaben, iptcDatensaetze, iptcLesen, xmpAngaben } from "./xmp.ts";

const GROESSE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4 };

export interface Eintrag {
  tag: number;
  typ: number;
  anzahl: number;
  /** Rohwert (Länge = anzahl × Typgröße), Byte-Reihenfolge wie im Original. */
  wert: Uint8Array;
}

export interface Tiff {
  le: boolean;
  ifd0: Eintrag[];
  exif: Eintrag[];
  gps: Eintrag[];
  interop: Eintrag[];
  ifd1: Eintrag[];
  vorschau?: Uint8Array;
}

const T = {
  EXIF_ZEIGER: 0x8769,
  GPS_ZEIGER: 0x8825,
  INTEROP_ZEIGER: 0xa005,
  VORSCHAU_OFFSET: 0x0201,
  VORSCHAU_LAENGE: 0x0202,
} as const;

const ZEIGER = new Set<number>([T.EXIF_ZEIGER, T.GPS_ZEIGER, T.INTEROP_ZEIGER]);

export function tiffLesen(b: Uint8Array): Tiff | null {
  if (b.length < 8) return null;
  const le = b[0] === 0x49 && b[1] === 0x49;
  if (!le && !(b[0] === 0x4d && b[1] === 0x4d)) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u16 = (o: number) => dv.getUint16(o, le);
  const u32 = (o: number) => dv.getUint32(o, le);
  if (u16(2) !== 42) return null;
  const besucht = new Set<number>();

  const ifdLesen = (o: number): { eintraege: Eintrag[]; naechstes: number } => {
    if (!o || o + 2 > b.length || besucht.has(o)) return { eintraege: [], naechstes: 0 };
    besucht.add(o);
    const n = u16(o);
    const eintraege: Eintrag[] = [];
    for (let i = 0; i < n; i++) {
      const e = o + 2 + i * 12;
      if (e + 12 > b.length) break;
      const tag = u16(e), typ = u16(e + 2), anzahl = u32(e + 4);
      const g = GROESSE[typ];
      if (!g) continue;
      const laenge = g * anzahl;
      if (laenge > b.length) continue;
      const start = laenge <= 4 ? e + 8 : u32(e + 8);
      if (start + laenge > b.length) continue;
      eintraege.push({ tag, typ, anzahl, wert: b.slice(start, start + laenge) });
    }
    const nx = o + 2 + n * 12;
    return { eintraege, naechstes: nx + 4 <= b.length ? u32(nx) : 0 };
  };
  const zeigerWert = (e: Eintrag | undefined) => (e && e.wert.length >= 4 ? new DataView(e.wert.buffer, e.wert.byteOffset, 4).getUint32(0, le) : 0);

  const ifd0 = ifdLesen(u32(4));
  const exif = ifdLesen(zeigerWert(ifd0.eintraege.find((e) => e.tag === T.EXIF_ZEIGER)));
  const gps = ifdLesen(zeigerWert(ifd0.eintraege.find((e) => e.tag === T.GPS_ZEIGER)));
  const interop = ifdLesen(zeigerWert(exif.eintraege.find((e) => e.tag === T.INTEROP_ZEIGER)));
  const ifd1 = ifdLesen(ifd0.naechstes);
  let vorschau: Uint8Array | undefined;
  const vo = zeigerWert(ifd1.eintraege.find((e) => e.tag === T.VORSCHAU_OFFSET));
  const vl = zeigerWert(ifd1.eintraege.find((e) => e.tag === T.VORSCHAU_LAENGE));
  if (vo && vl && vo + vl <= b.length) vorschau = b.slice(vo, vo + vl);
  return {
    le,
    ifd0: ifd0.eintraege.filter((e) => !ZEIGER.has(e.tag)),
    exif: exif.eintraege.filter((e) => !ZEIGER.has(e.tag)),
    gps: gps.eintraege,
    interop: interop.eintraege,
    ifd1: ifd1.eintraege.filter((e) => e.tag !== T.VORSCHAU_OFFSET && e.tag !== T.VORSCHAU_LAENGE),
    vorschau,
  };
}

// ---------- Werte lesen ----------

function dvVon(e: Eintrag) {
  return new DataView(e.wert.buffer, e.wert.byteOffset, e.wert.byteLength);
}

export function textWert(e: Eintrag | undefined, le = false): string {
  if (!e) return "";
  if (e.typ === 2 || e.typ === 7 || e.typ === 1) {
    let b = e.wert;
    // UserComment: 8 Byte Zeichensatz-Kennung
    if (e.tag === 0x9286 && b.length >= 8) {
      const kennung = String.fromCharCode(...b.slice(0, 5));
      b = b.slice(8);
      if (kennung === "UNICO") return new TextDecoder("utf-16le").decode(b).replace(/\0+$/, "").trim();
    }
    // XP-Tags (Windows): UTF-16LE
    if (e.tag >= 0x9c9b && e.tag <= 0x9c9f) return new TextDecoder("utf-16le").decode(b).replace(/\0+$/, "").trim();
    return new TextDecoder("utf-8").decode(b).replace(/\0+$/, "").replace(/\0/g, " ").trim();
  }
  return zahlen(e, le).map((z) => (Number.isInteger(z) ? String(z) : z.toFixed(4).replace(/0+$/, ""))).join(", ");
}

export function zahlen(e: Eintrag, le: boolean): number[] {
  const d = dvVon(e);
  const out: number[] = [];
  const g = GROESSE[e.typ] ?? 1;
  for (let i = 0; i < e.anzahl && (i + 1) * g <= e.wert.length; i++) {
    const o = i * g;
    switch (e.typ) {
      case 3: out.push(d.getUint16(o, le)); break;
      case 8: out.push(d.getInt16(o, le)); break;
      case 4: case 13: out.push(d.getUint32(o, le)); break;
      case 9: out.push(d.getInt32(o, le)); break;
      case 5: { const n = d.getUint32(o + 4, le); out.push(n ? d.getUint32(o, le) / n : 0); break; }
      case 10: { const n = d.getInt32(o + 4, le); out.push(n ? d.getInt32(o, le) / n : 0); break; }
      case 11: out.push(d.getFloat32(o, le)); break;
      case 12: out.push(d.getFloat64(o, le)); break;
      default: out.push(e.wert[i]);
    }
  }
  return out;
}

function gpsText(t: Tiff): string {
  const get = (tag: number) => t.gps.find((e) => e.tag === tag);
  const grad = (tag: number, refTag: number, pos: string, neg: string) => {
    const e = get(tag);
    if (!e) return "";
    const [g = 0, m = 0, s = 0] = zahlen(e, t.le);
    const ref = textWert(get(refTag)).toUpperCase();
    const wert = g + m / 60 + s / 3600;
    return `${wert.toFixed(5).replace(".", ",")}° ${ref === "S" || ref === "W" ? neg : pos}`;
  };
  const breite = grad(2, 1, "N", "S"), laenge = grad(4, 3, "O", "W");
  if (breite || laenge) return [breite, laenge].filter(Boolean).join(", ");
  return "Koordinaten oder Ortsangaben vorhanden";
}

// ---------- Einordnung nach Bedeutung ----------
//
// Nur Angaben, die etwas über Person, Ort, Zeit oder Gerät verraten. Alles andere (Belichtung, Blende …) wird
// gezählt und als Hinweis genannt, nicht einzeln gezeigt.

type Regel = { titel: string; datum?: boolean; hinweis?: string };
const regel = (titel: string, mehr: Omit<Regel, "titel"> = {}): Regel => ({ titel, ...mehr });

const R = {
  kamera: regel("Kamera"), software: regel("Software"),
  aufnahme: regel("Aufnahmedatum", { datum: true }),
  zeitzone: regel("Zeitzone", { hinweis: "Lässt auf die Region schließen." }),
  objektiv: regel("Objektiv"),
  serieKamera: regel("Seriennummer der Kamera", { hinweis: GERAET_WARNUNG }),
  bildnummer: regel("Bildnummer (Zähler der Kamera)", { hinweis: "Kann Fotos derselben Kamera miteinander verknüpfen." }),
};

const IFD0_REGELN: Record<number, Regel> = {
  0x013b: regel("Urheber (Fotograf)"), 0x9c9d: regel("Autor (Windows-Eigenschaft)"), 0x8298: regel("Copyright"),
  0x0132: regel("Zuletzt geändert", { datum: true }),
  0x010f: R.kamera, 0x0110: R.kamera, 0xc614: R.kamera, 0xc615: R.kamera, 0xc62f: R.serieKamera,
  0x0131: R.software, 0x000b: R.software,
  0x013c: regel("Computername", { hinweis: "Enthält oft den Namen einer Person oder Firma." }),
  0x882a: R.zeitzone, 0x9211: R.bildnummer,
  0x010e: regel("Bildbeschreibung"), 0x010d: regel("Dokumentname"),
  0x9c9b: regel("Titel (Windows-Eigenschaft)"), 0x9c9c: regel("Kommentar (Windows-Eigenschaft)"),
  0x9c9e: regel("Stichwörter (Windows-Eigenschaft)"), 0x9c9f: regel("Betreff (Windows-Eigenschaft)"),
};
const EXIF_REGELN: Record<number, Regel> = {
  0x9003: R.aufnahme, 0x9004: R.aufnahme,
  0x9010: R.zeitzone, 0x9011: R.zeitzone, 0x9012: R.zeitzone, 0x882a: R.zeitzone,
  0xa430: regel("Besitzer der Kamera"), 0xa437: regel("Fotograf (EXIF 3.0)"), 0xa438: regel("Bildbearbeiter (Person)"),
  0xa431: R.serieKamera, 0xa435: regel("Seriennummer des Objektivs", { hinweis: GERAET_WARNUNG }),
  0xa433: R.objektiv, 0xa434: R.objektiv,
  0xa420: regel("Eindeutige Bildkennung", { hinweis: "Macht das Foto über Kopien hinweg wiedererkennbar." }),
  0x9211: R.bildnummer, 0xa439: regel("Kamera-Firmware"), 0xa43a: R.software, 0xa43b: R.software, 0xa43c: R.software,
  0xa436: regel("Bildtitel"), 0x9286: regel("Kommentar"),
};

function zeitzoneText(e: Eintrag, le: boolean): string {
  if (e.tag === 0x882a) {
    const h = zahlen(e, le)[0] ?? 0;
    return `UTC${h >= 0 ? "+" : "−"}${String(Math.abs(h)).padStart(2, "0")}:00`;
  }
  const t = textWert(e, le);
  return /^[+-]\d{2}:\d{2}$/.test(t) ? `UTC${t.replace("-", "−")}` : t;
}

/** Versteckte Angaben aus EXIF; `weitere` zählt technische Einträge, die nicht einzeln erscheinen. */
export function exifAngaben(t: Tiff): { angaben: Meta[]; weitere: number } {
  const angaben: Meta[] = [];
  const je = new Map<Regel, Meta>();
  let weitere = 0;
  if (t.gps.length) angaben.push({ titel: "Aufnahmeort (GPS)", wert: gpsText(t), hinweis: "Zeigt, wo das Foto entstanden ist." });
  for (const [liste, regeln] of [[t.ifd0, IFD0_REGELN], [t.exif, EXIF_REGELN]] as const) {
    for (const e of liste) {
      if (e.tag === 0x02bc) { ergaenzen(angaben, xmpAngaben(new TextDecoder("utf-8").decode(e.wert)), "XMP im EXIF"); continue; }
      if (e.tag === 0x83bb || e.tag === 0x8649) {
        ergaenzen(angaben, iptcAngaben(e.tag === 0x8649 ? iptcLesen(e.wert) : iptcDatensaetze(e.wert, 0, e.wert.length)), "IPTC im EXIF");
        continue;
      }
      if (e.tag === 0x927c) {
        angaben.push({ titel: "Herstellerdaten der Kamera (MakerNote)", wert: `${Math.max(1, Math.round(e.wert.length / 1024))} KB`, hinweis: "Kann Seriennummern und weitere Gerätedaten enthalten." });
        continue;
      }
      const r = regeln[e.tag];
      if (!r) { weitere++; continue; }
      const roh = r === R.zeitzone ? zeitzoneText(e, t.le) : textWert(e, t.le);
      const wert = r.datum ? datumLesbar(roh) : kurz(roh, 200);
      if (!wert) continue;
      const da = je.get(r);
      if (!da) {
        const m: Meta = { titel: r.titel, wert, hinweis: r.hinweis };
        je.set(r, m);
        angaben.push(m);
      } else if (!da.wert.split(" · ").includes(wert)) da.wert += ` · ${wert}`;
    }
  }
  if (t.vorschau?.length) angaben.push({ titel: "Vorschaubild in den EXIF-Daten", wert: `Verkleinerte Kopie des Fotos, ${Math.max(1, Math.round(t.vorschau.length / 1024))} KB`, hinweis: "Kann einen älteren Bildausschnitt zeigen." });
  return { angaben, weitere };
}

export const exifHinweis = (n: number): string[] =>
  n ? [`Dazu ${n === 1 ? "eine weitere EXIF-Angabe" : `${n} weitere EXIF-Angaben`}, meist technische wie Belichtung und Blende.`] : [];
