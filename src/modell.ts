// Gemeinsames Datenmodell. Ohne Browser-Abhängigkeit (läuft auch in Node, siehe tests/).
import type { ErsetzTyp, Sicherheit } from "personendaten-erkennung";

/** Woher ein Textstück stammt. */
export type Bereich =
  | "text" | "tabelle" | "kopfzeile" | "fusszeile" | "kommentar" | "fussnote" | "geloescht"
  | "formular" | "anmerkung" | "link" | "bildtext" | "dateiname";

export type Spanne = [start: number, ende: number];

/** Kleinste Einheit mit eigener Fundstelle: Zeile, Absatz, Tabellenzeile, PDF-Seite, Kommentar … */
export interface Block {
  bereich: Bereich;
  /** Fundstelle, z. B. „Absatz 4“ oder „Tabelle 1, Zeile 2“. */
  ort: string;
  text: string;
  /** Gleich lange Fassung für die Erkennung, falls sie vom gezeigten Text abweicht (Dateiname ohne Unterstriche). */
  pruftext?: string;
  /** Blöcke derselben Gruppe stehen für die Erkennung direkt untereinander, sonst trennt eine Leerzeile. */
  gruppe: string;
  /** PDF: Seite (ab 1). */
  seite?: number;
  /** PDF-Seitentext: Fundstelle zusätzlich mit Zeile angeben. */
  zeilenZaehlen?: boolean;
  /** Anfang der Tabellenzellen; der Name ergänzt die Fundstelle („Spalte 2 (Telefon)“). */
  zellen?: { start: number; name: string }[];
  /** Als gelöscht verfolgte Stellen. Nur Treffer, die sie berühren, werden gemeldet – der Rest steht im Block davor. */
  geloescht?: Spanne[];
  /** In Word ausgeblendete Stellen (Schriftattribut „Ausgeblendet“). */
  ausgeblendet?: Spanne[];
  /** PDF-Formularfeld oder Anmerkung: Lage auf der Seite (x1, y1, x2, y2). */
  rechteck?: number[];
}

/** Art eines Treffers: Typ aus personendaten-erkennung oder „METADATEN“ für versteckte Angaben. */
export type Art = ErsetzTyp | "METADATEN";

/** Art der Unterlagen, wie das Paket sie unterscheidet: bestimmt, ob Personen als Patienten gelten. */
export type Kontext = "allgemein" | "medizin";

export interface Treffer {
  art: Art;
  text: string;
  /** Index in Pruefung.bloecke; −1 bei versteckten Angaben. */
  block: number;
  start: number;
  ende: number;
  /** Vollständige Fundstelle. */
  ort: string;
  begruendung: string;
  /** Sicherheitsstufe des Pakets; fehlt bei versteckten Angaben. */
  sicherheit?: Sicherheit;
  geloescht?: boolean;
  ausgeblendet?: boolean;
}

/** Eine versteckte Angabe (Metadaten). */
export interface Meta {
  titel: string;
  wert: string;
  hinweis?: string;
}

export interface MetaErgebnis {
  angaben: Meta[];
  /** Zusätze, die keine eigenen Treffer sind. */
  hinweise: string[];
}

/** Inhalte, die diese Version nicht prüfen kann. */
export type Sorte = "bild" | "geloeschtesBild" | "smartart" | "diagramm" | "teildokument" | "objekt" | "datei";

/** Eine Stelle mit nicht geprüftem Inhalt („Seite 3: 2 Bilder“). */
export interface Luecke {
  ort: string;
  anzahl: Partial<Record<Sorte, number>>;
  /** PDF: Seite (ab 1) und Lage der Bilder. */
  seite?: number;
  rechtecke?: number[][];
  /** Word: steht hinter diesem Block, −1 = vor dem ersten. */
  nach?: number;
}

/** PDF: Tabelle, deren Spalten sich nicht sicher trennen ließen. Die Erkennung kann dort Angaben ganz übersehen. */
export interface Zweifel {
  ort: string;
  seite: number;
  /** Stelle im Text der Seite. */
  spanne: Spanne;
  /** Kurzname des Grunds aus pdf-textaufbereitung („kopf“, „fortsetzung“); der Text dazu steht in texte.ts. */
  grund: string;
}

/** Aus einer Datei gelesener Inhalt, vor der Erkennung. */
export interface Inhalt {
  format: string;
  bloecke: Block[];
  meta: Meta[];
  hinweise: string[];
  ungeprueft: Luecke[];
  zweifelhaft: Zweifel[];
}

export interface Pruefung extends Inhalt {
  treffer: Treffer[];
  kontext: Kontext;
}

/** Ob die Datei selbst Text enthält (der Dateiname zählt nicht). */
export const hatText = (p: { bloecke: Block[] }) => p.bloecke.some((b) => b.bereich !== "dateiname");

/** Der gelesene Inhalt einer Prüfung, um ihn mit anderem Kontext noch einmal zu prüfen. */
export function inhaltVon({ format, bloecke, meta, hinweise, ungeprueft, zweifelhaft }: Pruefung): Inhalt {
  return { format, bloecke: bloecke.filter((b) => b.bereich !== "dateiname"), meta, hinweise, ungeprueft, zweifelhaft };
}

/** Fehler mit einer Meldung, die so angezeigt wird. */
export class Lesefehler extends Error {}
