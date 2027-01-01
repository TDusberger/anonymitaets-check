// Text der Blöcke an das Paket personendaten-erkennung geben und die Funde wieder den Blöcken zuordnen.
import { erstelleSitzung, ladeWoerterbuecher, SICHERHEITEN, type Fund, type Sicherheit } from "personendaten-erkennung";
import type { Block, Kontext, Spanne, Treffer } from "./modell.ts";

/**
 * Bis zu dieser Länge geht ein Dokument in einem Aufruf an das Paket (2 MB dichter Text: 2 bis 8 s, siehe
 * tests/laufzeit.mjs). Längere laufen als Sitzung in Stücken, mit Fortschritt und Abbrechen dazwischen.
 */
export const EIN_AUFRUF = 2_000_000;
const STUECK = 1_000_000;

const trifft = (s: Spanne[] | undefined, a: number, b: number) => !!s?.some(([x, y]) => x < b && y > a);

/** „Seite 2, Zeile 5“, „Zeile 3, Spalte 2 (Telefon)“ */
export function fundstelle(b: Block, start: number): string {
  if (b.zeilenZaehlen) return `${b.ort}, Zeile ${b.text.slice(0, start).split("\n").length}`;
  const zelle = b.zellen?.findLast((z) => z.start <= start);
  return zelle ? `${b.ort}, ${zelle.name}` : b.ort;
}

/** Stufe und Begründung eines Funds. Was diese Fassung nicht kennt (künftige Stufen des Pakets), gilt als unsicher. */
export function einordnen(f: { sicherheit?: string; begruendung?: string }): { sicherheit: Sicherheit; begruendung: string } {
  return {
    sicherheit: SICHERHEITEN.find((s) => s === f.sicherheit) ?? "unsicher",
    begruendung: f.begruendung?.trim() || "Aus dem Zusammenhang vermutet",
  };
}

interface Stueck { text: string; teile: { block: number; ab: number }[] }

/**
 * Darf zwischen zwei Blöcken geteilt werden? Nur am Ende eines Absatzes, nie in einer Tabelle: Zwischen zwei Gruppen
 * und an Leerzeilen endet für das Paket ohnehin jede Tabelle, sonst muss ein Satz enden und Tabellenzeichen fehlen.
 */
const teilbar = (a: Block, b: Block) => a.gruppe !== b.gruppe || (a.bereich !== "tabelle"
  && (!a.text.trim() || (/[.!?]["“)]?\s*$/.test(a.text) && !/[\t;|]/.test(a.text) && !/[\t;|]/.test(b.text))));

function stuecke(bloecke: Block[]): Stueck[] {
  // Frühere Fassungen (gelöschter Text) ans Ende: Sie sollen die Zeilenfolge des aktuellen Textes nicht stören
  const folge = [...bloecke.keys()].sort((a, b) => Number(!!bloecke[a].geloescht) - Number(!!bloecke[b].geloescht) || a - b);
  const grenze = bloecke.reduce((n, b) => n + b.text.length + 1, 0) > EIN_AUFRUF ? STUECK : Infinity;
  const out: Stueck[] = [];
  let s: Stueck = { text: "", teile: [] }, davor: Block | null = null;
  for (const i of folge) {
    const b = bloecke[i];
    if (davor && s.text.length >= grenze && teilbar(davor, b)) { out.push(s); s = { text: "", teile: [] }; }
    else if (davor) s.text += b.gruppe === davor.gruppe ? "\n" : "\n\n";
    s.teile.push({ block: i, ab: s.text.length });
    s.text += b.pruftext ?? b.text;
    davor = b;
  }
  if (s.teile.length) out.push(s);
  return out;
}

/**
 * Findet Personendaten in allen Blöcken. Zwischen den Stücken wird die Ausführung abgegeben (melden kann den
 * Fortschritt zeigen, gilt bricht ab: Ergebnis null). Bei nur einem Stück ist der Anteil unbekannt (undefined).
 */
export async function erkennen(bloecke: Block[], kontext: Kontext, melden: (anteil?: number) => void = () => {}, gilt: () => boolean = () => true): Promise<Treffer[] | null> {
  await ladeWoerterbuecher();
  const treffer: Treffer[] = [];
  const dazu = (f: Fund, block: number, start: number, ende: number) => {
    const b = bloecke[block];
    if (b.geloescht && !trifft(b.geloescht, start, ende)) return;
    treffer.push({
      art: f.typ, block, start, ende, ...einordnen(f),
      text: b.text.slice(start, ende).replace(/\s+/g, " "), ort: fundstelle(b, start),
      ...(b.geloescht ? { geloescht: true } : {}), ...(trifft(b.ausgeblendet, start, ende) ? { ausgeblendet: true } : {}),
    });
  };

  const alle = stuecke(bloecke), sitzung = erstelleSitzung({ kontext });
  for (const [n, s] of alle.entries()) {
    melden(alle.length > 1 ? n / alle.length : undefined);
    await new Promise((r) => setTimeout(r, 0));
    if (!gilt()) return null;
    let i = 0;
    for (const f of sitzung.erkenne(s.text)) {
      while (i + 1 < s.teile.length && s.teile[i + 1].ab <= f.start) i++;
      // Reicht ein Fund über mehrere Blöcke (Name über zwei Zeilen), bekommt jeder seinen Teil
      for (let j = i; j < s.teile.length && s.teile[j].ab < f.ende; j++) {
        const { block, ab } = s.teile[j];
        const start = Math.max(0, f.start - ab), ende = Math.min(bloecke[block].text.length, f.ende - ab);
        if (ende > start) dazu(f, block, start, ende);
      }
    }
  }
  return treffer.sort((a, b) => a.block - b.block || a.start - b.start);
}
