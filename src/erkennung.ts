// Text der Blöcke an das Paket personendaten-erkennung geben und die Funde wieder den Blöcken zuordnen.
import { erkenneStufe1, ladeWoerterbuecher, type ErsetzTyp } from "personendaten-erkennung";
import type { Block, Spanne, Treffer } from "./modell.ts";

/** Die Laufzeit der Erkennung wächst überproportional mit der Textlänge; große Texte gehen in Stücken hinein. */
const STUECK = 100_000;

const PERSONEN = new Set<ErsetzTyp>(["PATIENT", "ANGEHOERIGER", "ARZT", "PFLEGE", "PERSONAL", "PERSON"]);
const trifft = (s: Spanne[] | undefined, a: number, b: number) => !!s?.some(([x, y]) => x < b && y > a);

/** „Seite 2, Zeile 5“, „Zeile 3, Spalte 2 (Telefon)“ */
export function fundstelle(b: Block, start: number): string {
  if (b.zeilenZaehlen) return `${b.ort}, Zeile ${b.text.slice(0, start).split("\n").length}`;
  const zelle = b.zellen?.findLast((z) => z.start <= start);
  return zelle ? `${b.ort}, ${zelle.name}` : b.ort;
}

interface Stueck { text: string; teile: { block: number; ab: number }[] }

function stuecke(bloecke: Block[]): Stueck[] {
  // Frühere Fassungen (gelöschter Text) ans Ende: Sie sollen die Zeilenfolge des aktuellen Textes nicht stören
  const folge = [...bloecke.keys()].sort((a, b) => Number(!!bloecke[a].geloescht) - Number(!!bloecke[b].geloescht) || a - b);
  const out: Stueck[] = [];
  let s: Stueck = { text: "", teile: [] }, gruppe = "";
  // CSV: Kopfzeile vor jedes Stück, sonst fehlt der Erkennung ab dem zweiten der Spaltenkopf
  const pruftext = (b: Block) => b.pruftext ?? b.text;
  const kopf = bloecke[0]?.gruppe === "csv" ? `${bloecke[0].text}\n` : "";
  for (const i of folge) {
    const b = bloecke[i];
    if (s.text && s.text.length + b.text.length > STUECK) {
      out.push(s);
      s = { text: b.gruppe === "csv" ? kopf : "", teile: [] };
    } else if (s.text) s.text += b.gruppe === gruppe ? "\n" : "\n\n";
    gruppe = b.gruppe;
    s.teile.push({ block: i, ab: s.text.length });
    s.text += pruftext(b);
  }
  if (s.teile.length) out.push(s);
  return out;
}

/**
 * Findet Personendaten in allen Blöcken. Zwischen den Stücken wird die Ausführung abgegeben (melden kann den
 * Fortschritt zeigen, gilt bricht ab: Ergebnis null).
 */
export async function erkennen(bloecke: Block[], melden: (anteil: number) => void = () => {}, gilt: () => boolean = () => true): Promise<Treffer[] | null> {
  await ladeWoerterbuecher();
  const treffer: Treffer[] = [];
  const dazu = (art: ErsetzTyp, block: number, start: number, ende: number, begruendung: string) => {
    const b = bloecke[block];
    if (b.geloescht && !trifft(b.geloescht, start, ende)) return;
    treffer.push({
      art, block, start, ende, begruendung, text: b.text.slice(start, ende).replace(/\s+/g, " "), ort: fundstelle(b, start),
      ...(b.geloescht ? { geloescht: true } : {}), ...(trifft(b.ausgeblendet, start, ende) ? { ausgeblendet: true } : {}),
    });
  };

  const alle = stuecke(bloecke);
  for (const [n, s] of alle.entries()) {
    melden(n / alle.length);
    await new Promise((r) => setTimeout(r, 0));
    if (!gilt()) return null;
    let i = 0;
    for (const f of erkenneStufe1(s.text)) {
      while (i + 1 < s.teile.length && s.teile[i + 1].ab <= f.start) i++;
      // Reicht ein Fund über mehrere Blöcke (Name über zwei Zeilen), bekommt jeder seinen Teil
      for (let j = i; j < s.teile.length && s.teile[j].ab < f.ende; j++) {
        const { block, ab } = s.teile[j];
        const start = Math.max(0, f.start - ab), ende = Math.min(bloecke[block].text.length, f.ende - ab);
        if (ende > start) dazu(f.typ, block, start, ende, f.begruendung);
      }
    }
  }
  if (alle.length > 1) namenNachziehen(bloecke, treffer, dazu);
  melden(1);
  const rang = (t: Treffer) => t.block * 1e7 + t.start;
  return treffer.sort((a, b) => rang(a) - rang(b));
}

/**
 * Innerhalb eines Aufrufs verfolgt das Paket einmal erkannte Namen weiter, über Stückgrenzen hinweg nicht. Hier werden
 * deshalb Personennamen aus einem Stück in den anderen gesucht (genau gleiche Schreibweise, ganze Wörter).
 */
function namenNachziehen(bloecke: Block[], treffer: Treffer[], dazu: (art: ErsetzTyp, block: number, start: number, ende: number, b: string) => void): void {
  const namen = new Map<string, { text: string; art: ErsetzTyp }[]>(); // erstes Wort → Namen
  const belegt = new Map<number, Spanne[]>();
  const gesehen = new Set<string>();
  for (const t of treffer) {
    belegt.set(t.block, [...(belegt.get(t.block) ?? []), [t.start, t.ende]]);
    if (!PERSONEN.has(t.art as ErsetzTyp) || t.text.length < 4 || gesehen.has(t.text)) continue;
    gesehen.add(t.text);
    const erstes = /[\p{L}\p{M}]+/u.exec(t.text);
    if (erstes?.index === 0) namen.set(erstes[0], [...(namen.get(erstes[0]) ?? []), { text: t.text, art: t.art as ErsetzTyp }]);
  }
  bloecke.forEach((b, i) => {
    const text = b.pruftext ?? b.text;
    for (const m of text.matchAll(/[\p{L}\p{M}]+/gu)) {
      const n = namen.get(m[0])?.filter((x) => text.startsWith(x.text, m.index) && !/[\p{L}\p{M}]/u.test(text[m.index + x.text.length] ?? "")).sort((x, y) => y.text.length - x.text.length)[0];
      if (!n || trifft(belegt.get(i), m.index, m.index + n.text.length)) continue;
      belegt.set(i, [...(belegt.get(i) ?? []), [m.index, m.index + n.text.length]]);
      dazu(n.art, i, m.index, m.index + n.text.length, "Name, der an anderer Stelle im Dokument als Person erkannt wurde");
    }
  });
}
