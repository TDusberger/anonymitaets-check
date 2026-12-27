// Kopie aus dem Projekt metadaten (src/formate/bytes.ts), auf das Lesen gekürzt. Änderungen dort nachziehen.
// Kleine Helfer für Bytes und Texte (ohne Browser-APIs außer TextEncoder/TextDecoder).

const dec = new TextDecoder("utf-8");
const decLatin1 = new TextDecoder("latin1");

export function text(b: Uint8Array): string {
  return dec.decode(b);
}
export function latin1(b: Uint8Array): string {
  return decLatin1.decode(b);
}
export function ascii(b: Uint8Array, start: number, laenge: number): string {
  let s = "";
  for (let i = start; i < start + laenge && i < b.length; i++) s += String.fromCharCode(b[i]);
  return s;
}

export function beginntMit(b: Uint8Array, s: string, ab = 0): boolean {
  if (b.length < ab + s.length) return false;
  for (let i = 0; i < s.length; i++) if (b[ab + i] !== s.charCodeAt(i)) return false;
  return true;
}

export const u16be = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1];
export const u32be = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

/** Kürzt lange Werte für die Anzeige. */
export function kurz(s: string, max = 120): string {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1) + "…" : t;
}

/** ISO-Datum oder EXIF-Datum („2019:03:14 15:09:26“) lesbar: „14.03.2019, 15:09“. */
export function datumLesbar(s: string): string {
  const m = /^(\d{4})[-:](\d{2})[-:](\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(s.trim());
  if (!m) return kurz(s);
  return `${m[3]}.${m[2]}.${m[1]}${m[4] ? `, ${m[4]}:${m[5]}` : ""}`;
}
