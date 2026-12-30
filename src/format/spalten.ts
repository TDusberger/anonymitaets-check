// Tabellen mit leeren Zellen in PDF-Seiten: Spalten an gleichen Positionen über mehrere Zeilen.
// Kopie aus dem Projekt anonymisierer (src/einlesen/zeilen.ts, Commit f880b30), dort hervorgegangen aus pdf-zu-bild
// (src/schwaerzen/text.ts, Commit 0967180). Die Abschnitte zwischen den Marken „⎯⎯“ sind unverändert, nicht hier ändern;
// eigen sind nur Wort und tabellenMitLage. tests/kern.test.mjs vergleicht sie mit dem Nachbarprojekt, falls vorhanden.
//
// Nur Tabellen mit Kopf, mindestens drei Spalten und mindestens zwei Zeilen darunter. Eine Feldzeile („Gesamtbetrag:“)
// beendet die Tabelle. Läge ein Tabulator in einer Zelle, ist es keine Tabelle. Im Zweifel keine Tabelle.
// Sehr enge Spalten: siehe spaltenanfang und zellen.ts.

/** Textstück mit Lage: y ist die Grundlinie (nach unten wachsend), hoehe die Schriftgröße. */
export interface Wort { text: string; x: number; y: number; breite: number; hoehe: number }

// ⎯⎯ Kopie
/** Lücken in Vielfachen der Schriftgröße: übliches Leerzeichen, in Schriften mit fester Breite etwa 0,55 */
const LEER = 0.28;
/** Spaltenlücke; im Blocksatz wachsen Leerzeichen bis etwa 1 */
const SPALTE = 1.1;
/** hat die Zeile schon eine Spaltenlücke, trennen auch zwei Leerzeichen (Vielfaches der üblichen Lücke) */
const SPALTE_WEITERE = 1.7;
const LEERZEICHEN = 0.12;

// ⎯⎯ Kopie
interface Zeile {
  y: number;
  hoehe: number;
  worte: Wort[];
  text: string;
  /** Leerzeile davor */
  absatz: boolean;
}

// ⎯⎯ Kopie
const median = (l: number[]) => (l.length ? [...l].sort((a, b) => a - b)[l.length >> 1] : 0);

// ⎯⎯ Kopie
function gruppiere(worte: Wort[]): Zeile[] {
  const zeilen: Zeile[] = [];
  for (const w of [...worte].sort((a, b) => a.y - b.y || a.x - b.x)) {
    let beste: Zeile | undefined;
    let abstand = Infinity;
    for (const z of zeilen.slice(-6)) {
      const d = Math.abs(w.y - z.y);
      // hoch-/tiefgestellt ("m²", "10³/µl"): kleiner, versetzt, aber direkt am Nachbarn
      const amNachbarn = z.worte.some((n) => Math.abs(w.x - (n.x + n.breite)) < 0.3 * n.hoehe);
      if (d < abstand && (d < 0.5 * Math.min(w.hoehe, z.hoehe) || (amNachbarn && d < 0.55 * Math.max(w.hoehe, z.hoehe)))) [beste, abstand] = [z, d];
    }
    if (beste) {
      beste.worte.push(w);
      if (w.hoehe > beste.hoehe) [beste.hoehe, beste.y] = [w.hoehe, w.y];
    } else zeilen.push({ y: w.y, hoehe: w.hoehe, worte: [w], text: '', absatz: false });
  }
  for (const z of zeilen) z.worte.sort((a, b) => a.x - b.x);
  return zeilen.sort((a, b) => a.y - b.y);
}

const lueckeVor = (z: Zeile, j: number) => (z.worte[j].x - z.worte[j - 1].x - z.worte[j - 1].breite) / Math.min(z.worte[j - 1].hoehe, z.worte[j].hoehe);
const lueckenVon = (z: Zeile) => z.worte.slice(1).map((_, j) => lueckeVor(z, j + 1)).filter((l) => l > LEERZEICHEN);

// ⎯⎯ Kopie
/** Breite eines Leerzeichens auf dieser Seite */
function ueblicheLuecke(zeilen: Zeile[]): number {
  const stuecke = zeilen.flatMap((z) => z.worte);
  if (stuecke.some((w) => w.text.trim().includes(' '))) {
    // PDF: Leerzeichen stecken in den Textstücken. Feste Schriftbreite: alle Stücke haben dieselbe Breite je Zeichen
    const b = stuecke.filter((w) => w.text.length > 2).map((w) => w.breite / w.text.length / w.hoehe);
    const m = median(b);
    return b.length > 4 && b.filter((x) => Math.abs(x - m) < 0.03 * m).length > 0.7 * b.length ? m : LEER;
  }
  const l = zeilen.flatMap(lueckenVon).sort((a, b) => a - b);
  return l.length < 8 ? LEER : Math.max(0.2, Math.min(0.7, l[l.length >> 2]));
}

// ⎯⎯ Kopie
/** Tabulator vor Wort j (Index 0 bleibt leer): große Lücke in dieser Zeile */
function tabVor(z: Zeile, leer: number): boolean[] {
  const spalte = Math.max(SPALTE, 2 * leer);
  // Blocksatz hat gleichmäßig große Lücken; Spalten erkennt man an sehr verschiedenen
  const spalten = lueckenVon(z).some((l) => l > spalte);
  return z.worte.map((_, j) => j > 0 && lueckeVor(z, j) > (spalten ? SPALTE_WEITERE * leer : spalte));
}

// ⎯⎯ Kopie
type Bereich = [number, number];
interface Tabelle {
  von: number;
  bis: number;
  grenzen: Bereich[];
}

// ⎯⎯ Kopie
const rechtsVon = (w: Wort) => w.x + w.breite;
/** Lage zweier Werte gilt als gleich (Rundung, unruhige Texterkennung) */
const GLEICH = 0.2;
/** freier Bereich der ersten Zeile: mindestens so viele übliche Leerzeichen */
const FREI_LEER = 1.6;
/** freier Bereich der ersten Zeile an einer von den übrigen Zeilen bestätigten Spaltengrenze (Schriftgrößen) */
const ENG = 0.1;

/** Freie x-Bereiche minus die Ausdehnung der Wörter einer Zeile; zu schmale Reste fallen weg. */
function abziehen(frei: Bereich[], z: Zeile): Bereich[] {
  let aus = frei;
  for (const w of z.worte) aus = aus.flatMap(([a, b]): Bereich[] => (rechtsVon(w) <= a || w.x >= b ? [[a, b]] : [[a, w.x], [rechtsVon(w), b]]));
  return aus.filter(([a, b]) => b - a >= 0.1 * z.hoehe);
}

/** Zelle einer Zeile zwischen zwei Grenzen (x-Bereich), null wenn leer */
function zelle(z: Zeile, von: number, bis: number): { links: number; rechts: number } | null {
  const w = z.worte.filter((x) => x.x >= von && rechtsVon(x) <= bis);
  return w.length ? { links: Math.min(...w.map((x) => x.x)), rechts: Math.max(...w.map(rechtsVon)) } : null;
}

/**
 * Spaltengrenze: in mindestens zwei Zeilen Text auf beiden Seiten, in einer davon eine Lücke von mindestens einer
 * Schriftgröße, und links wie rechts davon stehen die Zellen bündig (gleicher Anfang oder gleiches Ende in mindestens
 * zwei Zeilen). Breite Wortabstände im Blocksatz liegen zwar manchmal untereinander, die Wörter daneben aber nicht bündig.
 */
function bestaetigt(zeilen: Zeile[], g: Bereich, frei: Bereich[]): boolean {
  const vor = frei.filter((x) => x[1] <= g[0]).reduce((m, x) => Math.max(m, x[1]), -Infinity);
  const nach = frei.filter((x) => x[0] >= g[1]).reduce((m, x) => Math.min(m, x[0]), Infinity);
  let luecke = 0;
  let h = 0;
  const links: { links: number; rechts: number }[] = [];
  const rechts: { links: number; rechts: number }[] = [];
  for (const z of zeilen) {
    const l = zelle(z, vor, g[0]);
    const r = zelle(z, g[1], nach);
    if (!l || !r) continue;
    links.push(l);
    rechts.push(r);
    h = Math.max(h, z.hoehe);
    luecke = Math.max(luecke, (r.links - l.rechts) / z.hoehe);
  }
  const zweiGleich = (werte: number[]) => werte.some((w, i) => werte.some((v, j) => j !== i && Math.abs(v - w) <= GLEICH * h));
  const buendig = (c: typeof links) => zweiGleich(c.map((x) => x.links)) || zweiGleich(c.map((x) => x.rechts));
  return links.length >= 2 && luecke >= 1 && buendig(links) && buendig(rechts);
}

/**
 * Sucht Tabellen: Zeilen, in denen dieselben x-Bereiche frei bleiben. So werden auch Spalten erkannt, deren Abstand in
 * einer Zeile kleiner als ein Tabulator ist, und Zeilen mit leeren Zellen. Eine Zeile, die eine Spaltengrenze überdeckt
 * (Fließtext), eine Leerzeile oder ein großer Abstand beendet die Tabelle. Nur Tabellen mit Kopf.
 */
function tabellenFinden(zeilen: Zeile[], leer: number): Tabelle[] {
  const aus: Tabelle[] = [];
  for (let i = 0; i < zeilen.length; i++) {
    const start = zeilen[i];
    if (start.worte.length < 2) continue;
    const breitGenug = (a: number, b: number) => b - a >= Math.max(0.15, FREI_LEER * leer) * start.hoehe;
    let frei = start.worte
      .slice(1)
      .map((w, k): Bereich => [rechtsVon(start.worte[k]), w.x])
      .filter(([a, b], k) => breitGenug(a, b) || (b - a >= ENG * start.hoehe && spaltenanfang(zeilen, i, start.worte[k + 1])));
    let j = i + 1;
    for (; j < zeilen.length && frei.length; j++) {
      const z = zeilen[j];
      const davor = zeilen[j - 1];
      const dy = z.y - davor.y;
      if (z.absatz || dy <= 0 || dy > 3 * Math.max(z.hoehe, davor.hoehe) || z.worte.some((w) => /:\s*$/.test(w.text))) break;
      const block = zeilen.slice(i, j);
      const danach = abziehen(frei, z);
      // Eine bestätigte Grenze darf nicht überdeckt oder geteilt werden
      const bricht = frei.some((g) => bestaetigt(block, g, frei) && danach.filter(([a, b]) => a < g[1] && b > g[0]).length !== 1);
      if (bricht || !danach.length) break;
      frei = danach;
    }
    const block = zeilen.slice(i, j);
    if (block.length < 3 || !frei.some((g) => bestaetigt(block, g, frei)) || block.filter((z) => z.worte.length >= 2).length < 2) continue;
    const grenzen = frei.filter((g) => bestaetigt(block, g, frei) || block.length >= 3).sort((p, q) => p[0] - q[0]);
    if (grenzen.length < 2 || !istKopf(start, grenzen)) continue;
    // ein bisheriger Tabulator darf nicht in eine Zelle fallen
    if (block.some((z) => { const tab = tabVor(z, leer); return z.worte.some((w, k) => tab[k] && spalteVon(grenzen, w) === spalteVon(grenzen, z.worte[k - 1])); })) continue;
    aus.push({ von: i, bis: j, grenzen });
    i = j - 1;
  }
  return aus;
}

/**
 * Sehr enge Spalten (Auftrag 31): Die Lücke im Kopf ist kaum breiter als ein Leerzeichen („Station Zimmer Fallnummer“
 * bei 2 bis 4 pt Spaltenabstand). Sie gilt trotzdem als möglicher freier Bereich, wenn das Wort danach an einer
 * Spaltengrenze steht, die die übrigen Zeilen desselben Blocks bestätigen: In mindestens zwei von ihnen beginnt ein Wort
 * nach einer Lücke an derselben Stelle oder endet dort, wo es endet (rechtsbündige Zahlen). Ob daraus eine Tabelle wird,
 * entscheiden wie bisher bestaetigt, istKopf und die übrigen Bedingungen von tabellenFinden.
 */
function spaltenanfang(zeilen: Zeile[], i: number, w: Wort): boolean {
  const h = zeilen[i].hoehe;
  let anfaenge = 0;
  let enden = 0;
  for (let j = i + 1; j < zeilen.length && j <= i + 40; j++) {
    const z = zeilen[j];
    const dy = z.y - zeilen[j - 1].y;
    if (z.absatz || dy <= 0 || dy > 3 * Math.max(z.hoehe, zeilen[j - 1].hoehe)) break; // Ende des Blocks
    if (z.worte.some((x, k) => k > 0 && lueckeVor(z, k) > LEERZEICHEN && Math.abs(x.x - w.x) <= GLEICH * h)) anfaenge++;
    if (z.worte.some((x) => Math.abs(rechtsVon(x) - rechtsVon(w)) <= GLEICH * h && x.x > w.x - 2 * h)) enden++;
  }
  return anfaenge >= 2 || enden >= 2;
}

const spalteVon = (grenzen: Bereich[], w: Wort) => grenzen.filter(([, b]) => b <= w.x + 0.05 * w.hoehe).length;

/** Zellen einer Zeile, nach Spalten (Wörter mit Leerzeichen verbunden) */
function zellen(z: Zeile, grenzen: Bereich[]): string[] {
  return Array.from({ length: grenzen.length + 1 }, (_, s) => {
    const w = z.worte.filter((x) => spalteVon(grenzen, x) === s);
    let t = '';
    w.forEach((x, k) => {
      const l = k ? (x.x - rechtsVon(w[k - 1])) / Math.min(w[k - 1].hoehe, x.hoehe) : 0;
      t += k && l > LEERZEICHEN && !/\s$/.test(t) && !/^\s/.test(x.text) ? ' ' : '';
      t += x.text;
    });
    return t.replace(/[ \u00a0]+/g, ' ').trim();
  });
}

// ⎯⎯ Kopie
/** Kopf: jede Spalte belegt, kurze Bezeichnungen statt Werte (kein Formular „Name:⇥…“, keine Anschrift mit Hausnummer) */
function istKopf(z: Zeile, grenzen: Bereich[]): boolean {
  return zellen(z, grenzen).every((k) => k && k.length <= 30 && k.split(' ').length <= 3 && !/\d{3,}|@|:$/.test(k));
}

// ⎯⎯ Ende der Kopie

/** Tabellen als Zeilen mit Zellen (Wörter je Spalte, von links nach rechts). Ablauf wie in setzeZeilen (anonymisierer). */
export function tabellenMitLage(alle: Wort[]): Wort[][][][] {
  const zeilen = gruppiere(alle.filter((w) => w.text.trim()));
  const leer = ueblicheLuecke(zeilen);
  const schritte = zeilen.slice(1).map((z, i) => z.y - zeilen[i].y);
  const ueblich = median(schritte.filter((s, i) => s < 2.2 * zeilen[i].hoehe));
  zeilen.forEach((z, i) => {
    z.absatz = i > 0 && schritte[i - 1] > 1.6 * Math.max(z.hoehe, zeilen[i - 1].hoehe) && schritte[i - 1] > 1.45 * ueblich;
  });
  return tabellenFinden(zeilen, leer).map((t) => zeilen.slice(t.von, t.bis)
    .map((z) => Array.from({ length: t.grenzen.length + 1 }, (_, s) => z.worte.filter((w) => spalteVon(t.grenzen, w) === s))));
}

/** Trennt ein Leerzeichen zwei Wörter derselben Zelle? (wie zellen) */
export const leerzeichenZwischen = (a: Wort, b: Wort) =>
  (b.x - rechtsVon(a)) / Math.min(a.hoehe, b.hoehe) > LEERZEICHEN && !/\s$/.test(a.text) && !/^\s/.test(b.text);
