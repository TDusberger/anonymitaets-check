// Sehr enge Spalten: von pdf.js zusammengefasste Zellen wieder trennen. Unveränderte Kopie aus dem Projekt anonymisierer
// (src/einlesen/zellen.ts, Commit f880b30), dort hervorgegangen aus pdf-zu-bild (src/schwaerzen/text.ts). Nicht hier
// ändern: tests/kern.test.mjs vergleicht alles nach der Marke mit dem Nachbarprojekt, falls vorhanden. Anders als dort
// gilt das Ergebnis hier nur in erkannten Tabellen, sonst bleibt der Text, wie pdf.js ihn liefert (siehe pdftext.ts).

// ⎯⎯ Kopie
// Sehr enge Tabellenspalten aus PDF (Auftrag 31): pdf.js fasst Text mit kleiner Lücke zu einem Textstück zusammen, etwa
// „Station Zimmer Fallnummer“ bei 4 pt Spaltenabstand. Dann sieht setzeZeilen nur ein Wort-Stück und keine Spalten.
//
// Übernommen aus pdf-zu-bild, src/schwaerzen/text.ts, Funktion zellenTrennen (eingeführt in Commit 0967180, Stand
// Commit 5e89161 vom 29.12.2026), dazu glyphenbreiten aus src/schwaerzen/vorschlaege.ts (Stand Commit 0dc257b).
// Angepasst:
// - Eine Spaltengrenze gilt nur, wenn sie durch die übrigen Zeilen desselben Blocks bestätigt ist (mindestens zwei andere
//   Zeilen mit einem Textstück, das dort beginnt bzw. rechtsbündig endet). Ein Block sind Zeilen ohne größeren
//   senkrechten Abstand (höchstens BLOCK_ABSTAND Zeilenhöhen); in pdf-zu-bild zählt die ganze Seite.
// - Die Lücke an einer Spaltengrenze darf auch schmaler sein als ein Leerzeichen der Schrift: pdf.js setzt dort ein
//   Leerzeichen ein, das Stück ist dann schmaler als seine Glyphen (in pdf-zu-bild: Lücke mindestens Leerzeichen + 1 pt,
//   sonst bleibt das Stück ganz). Dafür muss die Lücke um mindestens 0,5 pt von einem Leerzeichen abweichen und die
//   ganze Mehr- oder Minderbreite auf 0,5 pt genau erklären (in pdf-zu-bild auf 1 pt).
// - Zeilen im Blocksatz, die pdf.js Wort für Wort liefert, bestätigen keine Spalte (blocksatzStuecke).
// - Ohne Glyphenbreite eines Zeichens (weder aus der Seite noch gemessen) bleibt das Textstück ganz: Anteilige Breiten
//   zeigen keine Lücke, an der sich trennen ließe.
// Nicht übernommen: zellenZusammenfassen (Bericht 27).
//
// Getrennt wird nur an einem Leerzeichen zwischen zwei Wörtern, nie in einem Wort, und nur, wenn die Lücken an den
// bestätigten Spaltengrenzen die ganze Mehrbreite des Stücks gegenüber seinen Glyphen erklären (auf 1 pt genau). Gesperrte
// oder gedehnte Schrift und Blocksatz bleiben dadurch ganz.

/** Der benutzte Teil eines Textstücks aus getTextContent() (PDF-Koordinaten, Punkt) */
export interface Textelement {
  str: string;
  width: number;
  transform: number[];
  fontName: string;
  hasEOL: boolean;
  /** Nur bei geteilten Stücken: so viel der Breite darf am Ende frei sein (Lücke vor der nächsten Zelle) */
  nachlauf?: number;
  /** Nur bei geteilten Stücken: das Stück von pdf.js, aus dem es stammt */
  ursprung?: Textelement;
}

/** Glyphenbreite in 1/1000 der Schriftgröße; undefined = unbekannt */
export type Glyphenbreite = (schrift: string, zeichen: string) => number | undefined;

/** Zeilen, deren Grundlinien weiter als so viele Schrifthöhen auseinander liegen, gehören zu verschiedenen Blöcken */
const BLOCK_ABSTAND = 2.5;

/** Nummern der Operatoren (pdfjs OPS), die glyphenbreiten braucht */
export interface Operatoren {
  save: number;
  restore: number;
  setFont: number;
  setGState: number;
  showText: number;
}

/** Breite je Zeichen aus den Glyphen, die die Seite wirklich zeichnet */
export function glyphenbreiten(ops: Operatoren, liste: { fnArray: number[]; argsArray: unknown[] }): Map<string, number> {
  const breiten = new Map<string, number>();
  let schrift = '';
  const stapel: string[] = [];
  liste.fnArray.forEach((fn, i) => {
    const args = liste.argsArray[i] as unknown[];
    if (fn === ops.save) stapel.push(schrift);
    else if (fn === ops.restore) schrift = stapel.pop() ?? schrift;
    else if (fn === ops.setFont) schrift = args[0] as string;
    else if (fn === ops.setGState) {
      for (const [k, v] of args[0] as [string, unknown][]) if (k === 'Font') schrift = (v as string[])[0];
    } else if (fn === ops.showText) {
      for (const g of args[0] as ({ unicode?: string; width?: number } | number)[]) {
        if (typeof g === 'object' && g?.unicode && typeof g.width === 'number') breiten.set(`${schrift}\n${g.unicode}`, g.width);
      }
    }
  });
  return breiten;
}

/** Glyphenbreiten der Seite, sonst mit einer Ersatzschrift gemessen (wie in pdf-zu-bild) */
export function breitenMesser(breiten: Map<string, number>, messe?: (zeichen: string) => number | undefined): Glyphenbreite {
  return (schrift, z) => breiten.get(`${schrift}\n${z}`) ?? messe?.(z);
}

const waagrecht = (e: Textelement) => e.transform[0] > 0 && Math.abs(e.transform[1]) < 1e-3 && Math.abs(e.transform[2]) < 1e-3;
/** Schriftgröße waagrecht */
const weiteVon = (e: Textelement) => Math.hypot(e.transform[0], e.transform[1]) || 1;
/** Schriftgröße senkrecht */
const hoeheVon = (e: Textelement) => Math.hypot(e.transform[2], e.transform[3]) || weiteVon(e);

/** Block je Zeile (gerundete Grundlinie): Zeilen ohne größeren senkrechten Abstand zueinander */
function bloecke(mitText: Textelement[]): (y: number) => number {
  const zeilen = new Map<number, number>(); // y → größte Schrifthöhe
  for (const e of mitText) {
    const y = Math.round(e.transform[5]);
    zeilen.set(y, Math.max(zeilen.get(y) ?? 0, hoeheVon(e)));
  }
  const ys = [...zeilen.keys()].sort((a, b) => b - a); // von oben nach unten (PDF: y nach oben)
  const block = new Map<number, number>();
  let nr = 0;
  ys.forEach((y, i) => {
    if (i && ys[i - 1] - y > BLOCK_ABSTAND * Math.max(zeilen.get(y)!, zeilen.get(ys[i - 1])!)) nr++;
    block.set(y, nr);
  });
  return (y) => block.get(Math.round(y)) ?? -1;
}

/**
 * Stücke aus Zeilen im Blocksatz, die pdf.js Wort für Wort liefert: mindestens drei Stücke nebeneinander mit gleich
 * breiten Lücken (auf 0,3 pt bzw. ein Zehntel genau; die Breiten von pdf.js sind etwas ungenau), keine breiter als eine Schriftgröße. Ihre Wortanfänge liegen überall und bestätigen keine
 * Spalte (sonst würde zweispaltiger Text im Blocksatz zerteilt). Eine breitere Lücke (Spaltenzwischenraum) beginnt einen
 * neuen Abschnitt der Zeile.
 */
function blocksatzStuecke(mitText: Textelement[]): Set<Textelement> {
  const zeilen = new Map<number, Textelement[]>();
  for (const e of mitText) {
    const y = Math.round(e.transform[5]);
    zeilen.set(y, [...(zeilen.get(y) ?? []), e]);
  }
  const aus = new Set<Textelement>();
  for (const z of zeilen.values()) {
    z.sort((a, b) => a.transform[4] - b.transform[4]);
    let abschnitt: Textelement[] = [];
    const pruefe = () => {
      const l = abschnitt.slice(1).map((e, k) => e.transform[4] - abschnitt[k].transform[4] - abschnitt[k].width);
      if (abschnitt.length >= 3 && Math.max(...l) - Math.min(...l) <= Math.max(0.3, 0.1 * (l.reduce((s, x) => s + x, 0) / l.length))) for (const e of abschnitt) aus.add(e);
      abschnitt = [];
    };
    for (const e of z) {
      const v = abschnitt.at(-1);
      if (v && e.transform[4] - v.transform[4] - v.width > hoeheVon(e)) pruefe();
      abschnitt.push(e);
    }
    pruefe();
  }
  return aus;
}

/**
 * Beginnt ein Wort in einem Textstück genau dort, wo in mindestens zwei anderen Zeilen desselben Blocks ein Stück beginnt
 * (Spaltenanfang), und erklären die Lücken an solchen Stellen die ganze Mehrbreite des Stücks gegenüber seinen Glyphen,
 * wird es dort geteilt. Ebenso, wenn ein Wort genau dort endet, wo in anderen Zeilen Stücke enden (rechtsbündige
 * Zahlen). Sonst bleibt das Stück ganz.
 */
export function zellenTrennen<T extends Textelement>(elemente: T[], breite?: Glyphenbreite): T[] {
  if (!breite) return elemente;
  const mitText = elemente.filter((e) => waagrecht(e) && e.str.trim());
  const blockVon = bloecke(mitText);
  const blocksatz = blocksatzStuecke(mitText);
  const bestaetigend = mitText.filter((e) => !blocksatz.has(e));
  const anfaenge = bestaetigend.map((e) => ({ x: e.transform[4], y: e.transform[5], block: blockVon(e.transform[5]) }));
  const enden = bestaetigend.map((e) => ({ x: e.transform[4] + e.width, y: e.transform[5], block: blockVon(e.transform[5]) }));
  type Punkt = (typeof anfaenge)[number];
  /** In mindestens zwei anderen Zeilen desselben Blocks beginnt (bzw. endet) dort ein Stück */
  const spalte = (liste: Punkt[], x: number, y: number, block: number) =>
    new Set(liste.filter((a) => a.block === block && Math.abs(a.x - x) <= 1 && Math.abs(a.y - y) > 1).map((a) => Math.round(a.y))).size >= 2;
  return elemente.flatMap((e): T[] => {
    if (!waagrecht(e) || !/\S \S/.test(e.str.trim())) return [e];
    const weite = weiteVon(e);
    const x = e.transform[4];
    const y = e.transform[5];
    const block = blockVon(y);
    const breiten: number[] = [];
    for (const z of e.str) {
      const b = breite(e.fontName, z) ?? (z === ' ' ? 278 : undefined); // Leerzeichen, die pdf.js für eine Lücke einsetzt
      if (b === undefined) return [e];
      breiten.push((b / 1000) * weite);
    }
    // Index in e.str (UTF-16) → Index in breiten (Zeichen): bei Zeichen außerhalb der BMP nicht trennen
    if (breiten.length !== e.str.length) return [e];
    const bis = (k: number) => breiten.slice(0, k).reduce((s, b) => s + b, 0);
    // Mehrbreite gegenüber den Glyphen; negativ, wenn pdf.js für eine Lücke ein Leerzeichen einsetzt, das breiter ist
    const mehr = e.width - bis(breiten.length);
    const schnitte: { k: number; x: number }[] = [];
    let verbraucht = 0;
    for (let k = 1; k < e.str.length; k++) {
      if (e.str[k - 1] !== ' ' || e.str[k] === ' ') continue;
      const ohne = x + bis(k) + verbraucht; // Wortanfang ohne weitere Lücke
      const ende = e.str.indexOf(' ', k) < 0 ? e.str.length : e.str.indexOf(' ', k);
      const wort = bis(ende) - bis(k);
      // Abweichung der Lücke von einem gewöhnlichen Leerzeichen: mindestens 0,5 pt (sonst ein Wortabstand), die Lücke
      // selbst mindestens 0,5 pt, und sie passt in die noch nicht erklärte Mehrbreite (Abweichung von pdf-zu-bild, s. o.)
      const rest = mehr - verbraucht;
      const passt = (anfang: number) => {
        const d = anfang - ohne;
        return Math.abs(d) >= 0.5 && d >= 0.5 - breiten[k - 1] && d >= Math.min(0, rest) - 0.5 && d <= Math.max(0, rest) + 0.5;
      };
      // Von mehreren passenden Spaltenanfängen (sonst -enden) gilt der senkrecht nächste
      const naechst = (liste: Punkt[], versatz: number) =>
        liste.filter((a) => a.block === block && passt(a.x - versatz) && spalte(liste, a.x, y, block)).sort((p, q) => Math.abs(p.y - y) - Math.abs(q.y - y))[0];
      const a = naechst(anfaenge, 0);
      const b = a ? undefined : naechst(enden, wort);
      const anfang = a ? a.x : b ? b.x - wort : undefined;
      if (anfang === undefined) continue;
      schnitte.push({ k, x: anfang });
      verbraucht = anfang - x - bis(k);
    }
    if (!schnitte.length || mehr - verbraucht < -0.5 || mehr - verbraucht > (e.nachlauf ?? 0) + 0.5) return [e];
    const grenzen = [{ k: 0, x }, ...schnitte];
    return grenzen.map(({ k, x: von }, i) => {
      const letztes = i + 1 === grenzen.length;
      const ende = letztes ? e.str.length : grenzen[i + 1].k;
      const str = e.str.slice(k, ende).replace(/\s+$/, '');
      const glyphen = bis(k + str.length) - bis(k);
      // Ein Stück aus einem Wort ist so breit wie seine Glyphen. Mit Leerzeichen kann darin noch eine Lücke stecken
      // (Spalte, deren Anfang erst der nächste Durchgang kennt): Es reicht dann bis vor die nächste Zelle.
      const breit = letztes ? x + e.width - von : /\s/.test(str) ? grenzen[i + 1].x - von - (bis(ende) - bis(k + str.length)) : glyphen;
      const nachlauf = letztes ? e.nachlauf : breit - glyphen;
      return { ...e, str, width: breit, nachlauf, ursprung: e.ursprung ?? e, transform: [...e.transform.slice(0, 4), von, y], hasEOL: letztes && e.hasEOL };
    });
  });
}

/** Zweimal: Erst nach dem ersten Teilen sind Enden rechtsbündiger Zahlen bekannt, an denen der Tabellenkopf hängt */
export const zellenTrennenZweimal = <T extends Textelement>(elemente: T[], breite?: Glyphenbreite): T[] => zellenTrennen(zellenTrennen(elemente, breite), breite);
