// Text (.txt, .md) und CSV: Zeichensatz bestimmen, in Zeilen bzw. Datensätze zerlegen.
import type { Block, Inhalt } from "../modell.ts";
import { Lesefehler } from "../modell.ts";

/** UTF-8 (auch UTF-16 mit Kennung am Anfang), sonst Windows-1252. */
export function textDekodieren(b: Uint8Array): { text: string; zeichensatz: string } {
  if (b[0] === 0xff && b[1] === 0xfe) return { text: new TextDecoder("utf-16le").decode(b), zeichensatz: "UTF-16" };
  if (b[0] === 0xfe && b[1] === 0xff) return { text: new TextDecoder("utf-16be").decode(b), zeichensatz: "UTF-16" };
  if (b.subarray(0, 4096).includes(0)) throw new Lesefehler("Die Datei enthält keinen lesbaren Text.");
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(b), zeichensatz: "UTF-8" };
  } catch {
    return { text: new TextDecoder("windows-1252").decode(b), zeichensatz: "Windows-1252" };
  }
}

/** Überlange Zeilen werden für Erkennung und Anzeige geteilt. */
const ZEILE_MAX = 20_000;

function teilen(zeile: string): string[] {
  const teile: string[] = [];
  let rest = zeile;
  while (rest.length > ZEILE_MAX) {
    const leer = rest.lastIndexOf(" ", ZEILE_MAX);
    const bei = leer > ZEILE_MAX / 2 ? leer : ZEILE_MAX;
    teile.push(rest.slice(0, bei));
    rest = rest.slice(bei);
  }
  return [...teile, rest];
}

export function textLesen(b: Uint8Array, name: string): Inhalt {
  const { text: roh, zeichensatz } = textDekodieren(b);
  const text = roh.normalize("NFC"); // zerlegte Umlaute (a + ¨, macOS) zusammensetzen
  if (!text.trim()) throw new Lesefehler("Die Datei enthält keinen Text.");
  const csv = /\.csv$/i.test(name);
  const bloecke = csv ? csvBloecke(text) : text.split(/\r\n|\r|\n/).flatMap((z, i): Block[] =>
    teilen(z).map((t, j, alle) => ({ bereich: "text", ort: `Zeile ${i + 1}${alle.length > 1 ? ` (Teil ${j + 1})` : ""}`, gruppe: "text", text: t })));
  return { format: `${csv ? "CSV-Tabelle" : /\.md$/i.test(name) ? "Markdown-Text" : "Textdatei"} (${zeichensatz})`, bloecke, meta: [], hinweise: [], ungeprueft: [] };
}

/** Trennzeichen: das, was in den ersten Zeilen außerhalb von Anführungszeichen am häufigsten vorkommt. */
export function trennzeichen(text: string): string {
  const probe = text.slice(0, 20_000).replace(/"(?:[^"]|"")*"/g, "");
  const zahl = (z: string) => probe.split(z).length;
  return [";", "\t", ",", "|"].reduce((a, z) => (zahl(z) > zahl(a) ? z : a));
}

function csvBloecke(text: string): Block[] {
  const trenner = trennzeichen(text);
  const zeilen: { zeile: number; zellen: string[] }[] = [];
  let zellen: string[] = [], zelle = "", inAnf = false, zeile = 1, beginn = 1;
  const zelleFertig = () => { zellen.push(zelle); zelle = ""; };
  const satzFertig = () => { zelleFertig(); zeilen.push({ zeile: beginn, zellen }); zellen = []; beginn = zeile; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    const umbruch = c === "\n" || c === "\r";
    if (umbruch && c === "\r" && text[i + 1] === "\n") i++;
    if (umbruch) zeile++;
    if (inAnf) {
      if (c === '"' && text[i + 1] === '"') { zelle += '"'; i++; }
      else if (c === '"') inAnf = false;
      else zelle += umbruch ? " " : c;
    } else if (c === '"' && !zelle.trim()) { inAnf = true; zelle = ""; }
    else if (c === trenner) zelleFertig();
    else if (umbruch) satzFertig();
    else zelle += c;
  }
  if (zelle || zellen.length) satzFertig();

  const kopf = zeilen[0]?.zellen.map((z) => z.trim()) ?? [];
  // Kopfzeile nur annehmen, wenn sie nach Bezeichnungen aussieht (kein Wert mit Ziffern oder @)
  const hatKopf = kopf.length > 1 && kopf.every((z) => z.length <= 40 && !/\d{3,}|@/.test(z));
  return zeilen.filter((z) => z.zellen.some((x) => x.trim())).map(({ zeile, zellen }) => {
    let t = "";
    const anfaenge = zellen.map((z, i) => {
      if (i) t += "\t";
      const start = t.length;
      // bis personendaten-erkennung Nr. 18 behebt (ERKENNUNG-RUECKMELDUNG.md): Zeilen mit nur einer gefüllten Zelle beenden sonst die Tabelle
      t += z.replace(/\s+/g, " ").trim() || "–";
      return { start, name: `Spalte ${i + 1}${hatKopf && zeile > 1 && kopf[i] ? ` (${kopf[i]})` : ""}` };
    });
    return { bereich: "tabelle", ort: `Zeile ${zeile}`, gruppe: "csv", text: t, zellen: anfaenge };
  });
}
