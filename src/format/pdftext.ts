// Aus dem Projekt pdf-zu-bild (src/schwaerzen/text.ts, Commit aa802c1). Neu dazu: Tabellen mit leeren Zellen nach der
// Spaltenerkennung aus anonymisierer (src/einlesen/zeilen.ts und zellen.ts, Commit f880b30), siehe spalten.ts und zellen.ts.
// Seitentext aus der Textebene des PDFs zusammensetzen und Textstellen auf Rechtecke abbilden.
// Ohne DOM und ohne pdf.js-Import. Alle Koordinaten sind PDF-Seitenkoordinaten (Punkt, Ursprung unten links).
import { leerzeichenZwischen, tabellenMitLage, type Wort } from "./spalten.ts";
import { mitPaaren, type Paare } from "./unterschneidung.ts";
import { zellenTrennenZweimal, type Glyphenbreite, type Textelement as Zellstueck } from "./zellen.ts";

export type { Glyphenbreite };

/** Der benutzte Teil eines Textelements aus getTextContent(). */
export interface Textelement {
  str: string;
  dir: string;
  width: number;
  height: number;
  transform: number[];
  fontName: string;
  hasEOL: boolean;
}
export interface Schriftstil { ascent: number; descent: number; vertical: boolean }
/** Achsenparalleles Rechteck in PDF-Seitenkoordinaten, x1 < x2 und y1 < y2. */
export interface Rechteck { x1: number; y1: number; x2: number; y2: number }

/** Aus den Zeichenbefehlen der Seite: Breite je Zeichen und verschobene Buchstabenpaare. */
export interface Glyphen { breite: Glyphenbreite; paare: Paare }

/** Zuordnung Textposition → Textelement. */
export interface Stueck {
  start: number; // Index im Seitentext
  zeile: number;
  element: Textelement;
}
export interface Seitentext { text: string; stuecke: Stueck[] }

const LEER = /^\s*$/;
/** Das Trennen enger Spalten vergleicht jedes Wort mit allen Stücken der Seite. Bei mehr Stücken (sehr dichte Pläne) stünde die Seite zu lange. */
const HOECHSTENS_TRENNEN = 5000;

interface Lage { x: number; y: number; hoehe: number; weite: number; rx: number; ry: number; ox: number; oy: number }
/** Ursprung, Schriftgröße senkrecht (hoehe) und waagrecht (weite, anders bei gestauchter Schrift), Schreibrichtung (rx, ry) und Richtung „oben“ (ox, oy) eines Elements. */
function lage(e: Textelement): Lage {
  const [a, b, c, d, x, y] = e.transform;
  const r = Math.hypot(a, b) || 1;
  const o = Math.hypot(c, d);
  return { x, y, hoehe: o || e.height || r, weite: r, rx: a / r, ry: b / r, ox: o ? c / o : -b / r, oy: o ? d / o : a / r };
}

export interface Teil { element: Textelement; trenner: string }

/**
 * Trenner vor jedem Textelement: Zeilenumbruch bei neuer Zeile (hasEOL oder Sprung quer zur Schreibrichtung bzw.
 * zurück), Tabulator bei großer Lücke in der Zeile (Formularfelder, Tabellen), sonst Leerzeichen.
 */
export function trennen(elemente: Textelement[]): Teil[] {
  let umbruch = false; // hasEOL gesehen
  let leer = false; // Leerraum-Element gesehen
  let vorher: { l: Lage; e: Textelement } | null = null;
  const teile: Teil[] = [];
  for (const e of elemente) {
    if (LEER.test(e.str)) {
      leer ||= e.str !== "";
      umbruch ||= e.hasEOL;
      continue;
    }
    const l = lage(e);
    let trenner = "";
    if (vorher) {
      const dx = l.x - (vorher.l.x + vorher.l.rx * vorher.e.width);
      const dy = l.y - (vorher.l.y + vorher.l.ry * vorher.e.width);
      const laengs = dx * vorher.l.rx + dy * vorher.l.ry;
      const quer = Math.abs(dx * vorher.l.ry - dy * vorher.l.rx);
      const h = Math.max(l.hoehe, vorher.l.hoehe);
      const gedreht = l.rx * vorher.l.rx + l.ry * vorher.l.ry < 0.99;
      if (umbruch || gedreht || quer > 0.5 * h || laengs < -0.5 * h) trenner = "\n";
      else if (laengs > (/:\s*$/.test(vorher.e.str) ? 1 : 1.5) * h) trenner = "\t"; // nach „Name:“ reicht eine kleinere Lücke
      else if ((leer || laengs > 0.2 * h) && !/\s$/.test(vorher.e.str) && !/^\s/.test(e.str)) trenner = " ";
    }
    teile.push({ element: e, trenner });
    vorher = { l, e };
    umbruch = e.hasEOL;
    leer = false;
  }
  return teile;
}

/**
 * Tabellen der Seite: erstes und letztes Teil und die Teile neu geordnet, mit einem Tabulator je Spalte davor.
 * Mit Glyphenbreiten werden Textstücke, die pdf.js über mehrere sehr enge Spalten zusammenfasst, vorher geteilt. Das
 * gilt nur in erkannten Tabellen; ein geteiltes Stück muss ganz darin liegen.
 */
function tabellen(teile: Teil[], glyphen?: Glyphen): { von: number; bis: number; neu: Teil[] }[] {
  // Nur Text in der häufigsten Schreibrichtung (auf gedrehten Seiten nicht waagrecht), Lagen entlang dieser Richtung
  const lagen = teile.map((t) => lage(t.element)), zahl = new Map<string, number>();
  const richtung = (l: Lage) => `${l.rx.toFixed(2)}/${l.ry.toFixed(2)}`.replace(/-0\.00/g, "0.00");
  for (const l of lagen) zahl.set(richtung(l), (zahl.get(richtung(l)) ?? 0) + 1);
  const haupt = [...zahl].sort((a, b) => b[1] - a[1])[0]?.[0];
  const waagrecht = lagen.flatMap((l, nr): (Zellstueck & { nr: number })[] => {
    if (richtung(l) !== haupt) return [];
    const { str, width, fontName, hasEOL, transform: [a, b, c, d] } = teile[nr].element, { rx, ry, x, y } = l;
    return [{ nr, str, width, fontName, hasEOL, transform: [a * rx + b * ry, b * rx - a * ry, c * rx + d * ry, d * rx - c * ry, x * rx + y * ry, y * rx - x * ry] }];
  });
  const anfang = new Map(waagrecht.map((s) => [s.nr, s.transform[4]])), anzahl = new Map<number, number>();
  const herkunft = new Map<Wort, { nr: number; element: Textelement }>(), worte: Wort[] = [];
  const p = glyphen && teile.length <= HOECHSTENS_TRENNEN && mitPaaren(glyphen.breite, glyphen.paare);
  const getrennt = p ? zellenTrennenZweimal(waagrecht.map(p.verschluesseln), p.breite).map((s) => (s.ursprung ? { ...s, str: p.klartext(s.str) } : { ...s, str: teile[s.nr].element.str })) : waagrecht;
  for (const s of getrennt) {
    anzahl.set(s.nr, (anzahl.get(s.nr) ?? 0) + 1);
    const l = lagen[s.nr], ganz = teile[s.nr].element, dx = s.transform[4] - anfang.get(s.nr)!;
    const w: Wort = { text: s.str, x: s.transform[4], y: -s.transform[5], breite: s.width, hoehe: l.hoehe };
    // Fettdruck durch doppeltes Schreiben: ausgelassen, die Tabelle gilt dann nicht als zusammenhängend
    if (worte.slice(-40).some((v) => v.text === w.text && Math.abs(v.x - w.x) < 0.15 * w.hoehe && Math.abs(v.y - w.y) < 0.15 * w.hoehe)) continue;
    herkunft.set(w, {
      nr: s.nr,
      element: !s.ursprung ? ganz : { ...ganz, str: s.str, width: s.width - (s.nachlauf ?? 0), transform: [...ganz.transform.slice(0, 4), l.x + dx * l.rx, l.y + dx * l.ry], hasEOL: s.hasEOL },
    });
    worte.push(w);
  }
  return tabellenMitLage(worte).flatMap((zeilen) => {
    const nrn = zeilen.flat(2).map((w) => herkunft.get(w)!.nr), von = Math.min(...nrn), bis = Math.max(...nrn);
    // Die Tabelle muss in der Textebene am Stück stehen und ganze Zeilen umfassen
    let erwartet = 0;
    for (let i = von; i <= bis; i++) erwartet += anzahl.get(i) ?? 1;
    if (nrn.length !== erwartet || (von && teile[von].trenner !== "\n") || (teile[bis + 1] && teile[bis + 1].trenner !== "\n")) return [];
    // Ein bisheriger Tabulator darf nicht in eine Zelle fallen
    const erste = new Map<number, Wort[]>(), letzte = new Map<number, Wort[]>(); // Zelle, in der ein Teil beginnt und endet
    for (const c of zeilen.flat()) for (const w of c) {
      const { nr } = herkunft.get(w)!;
      if (!erste.has(nr)) erste.set(nr, c);
      letzte.set(nr, c);
    }
    for (let i = von + 1; i <= bis; i++) if (teile[i].trenner === "\t" && erste.get(i) === letzte.get(i - 1)) return [];
    const neu: Teil[] = [];
    zeilen.forEach((zellen, z) => {
      let offen = z ? "\n" : teile[von].trenner; // Trenner vor dem nächsten Teil
      let spalte = 0;
      zellen.forEach((zelle, ziel) => {
        if (!zelle.length) return; // leere Zellen am Zeilenende entfallen
        offen += "\t".repeat(ziel - spalte);
        spalte = ziel;
        zelle.forEach((w, k) => {
          if (k) offen = leerzeichenZwischen(zelle[k - 1], w) ? " " : "";
          neu.push({ element: herkunft.get(w)!.element, trenner: offen });
          offen = "";
        });
      });
    });
    return [{ von, bis, neu }];
  });
}

/**
 * Setzt die Textelemente zu einem Text zusammen, Zeilen mit „\n“, Lücken mit Tabulator. In Tabellen mit Kopf und
 * mindestens drei Spalten steht je Spalte ein Tabulator, auch vor leeren Zellen („⇥⇥⇥4711999“). Sehr enge Spalten
 * brauchen die Glyphenbreiten der Seite. Prüfung und Vorschau müssen dieselben übergeben, sonst passen die Stellen nicht.
 */
export function seitentextBauen(elemente: Textelement[], glyphen?: Glyphen): Seitentext {
  const teile = trennen(elemente);
  for (const t of tabellen(teile, glyphen).sort((a, b) => b.von - a.von)) teile.splice(t.von, t.bis - t.von + 1, ...t.neu);
  let text = "", zeile = 0;
  const stuecke: Stueck[] = [];
  for (const { element, trenner } of teile) {
    if (trenner.startsWith("\n")) zeile++;
    text += trenner;
    stuecke.push({ start: text.length, zeile, element });
    text += element.str;
  }
  return { text, stuecke };
}

/**
 * Anfang und Ende der Zeichen von..bis innerhalb eines Elements, entlang der Schreibrichtung.
 * Weicht die Elementbreite von der Summe der Glyphenbreiten ab, hat das PDF Schriftbreite, Zeichen- oder
 * Wortabstand verändert. Was davon, ist nicht bekannt – genommen wird der Bereich, der alle drei Fälle abdeckt.
 */
function bereichImElement(e: Textelement, von: number, bis: number, weite: number, breite: Glyphenbreite): [number, number] {
  if (e.dir !== "ltr") return [0, e.width]; // linksläufig oder senkrecht: ganzes Element
  const messen = (s: string) => {
    let summe = 0, anzahl = 0, leer = 0;
    for (const z of s) {
      summe += ((breite(e.fontName, z) ?? 500) / 1000) * weite;
      anzahl++;
      if (/\s/.test(z)) leer++;
    }
    return { summe, anzahl, leer };
  };
  const ganz = messen(e.str), a = messen(e.str.slice(0, von)), b = messen(e.str.slice(0, bis));
  const rest = e.width - ganz.summe;
  const lagen = (m: typeof ganz) => [
    m.summe * (e.width / (ganz.summe || 1)), // Schriftbreite
    m.summe + (rest * m.anzahl) / (ganz.anzahl || 1), // Zeichenabstand
    ...(ganz.leer ? [m.summe + (rest * m.leer) / ganz.leer] : []), // Wortabstand
  ];
  return [von === 0 ? 0 : Math.min(...lagen(a)), bis >= e.str.length ? e.width : Math.max(...lagen(b))];
}

/** Über und unter der Grundlinie, in Schriftgrößen: deckt Umlaute auf Großbuchstaben und Unterlängen ab. */
const OBEN = 0.95, UNTEN = 0.25;
/** Kleiner Rand links und rechts (in Schriftgrößen; ein Leerzeichen ist etwa 0,28 breit). */
const RAND = 0.1;

/** Bildet die Textstelle start..ende (Indizes im Seitentext) auf Rechtecke ab, je Zeile eines. */
export function stelleZuRechtecken(
  seite: Seitentext, start: number, ende: number, stile: Record<string, Schriftstil>, breite: Glyphenbreite,
): Rechteck[] {
  const jeZeile = new Map<number, Rechteck>();
  for (const { start: s, zeile, element: e } of seite.stuecke) {
    let von = Math.max(start, s) - s, bis = Math.min(ende, s + e.str.length) - s;
    while (von < bis && /\s/.test(e.str[von])) von++;
    while (bis > von && /\s/.test(e.str[bis - 1])) bis--;
    if (von >= bis) continue;
    const l = lage(e), stil = stile[e.fontName];
    const [a, b] = bereichImElement(e, von, bis, l.weite, breite);
    const rand = RAND * l.weite;
    // Angaben der Schrift nur nehmen, wenn sie mehr abdecken und plausibel sind
    const oben = Math.min(Math.max(OBEN, stil?.ascent || 0), 1.2) * l.hoehe;
    const unten = Math.min(Math.max(UNTEN, -stil?.descent || 0), 0.4) * l.hoehe;
    const ecken = [[a - rand, -unten], [b + rand, -unten], [a - rand, oben], [b + rand, oben]]
      .map(([r, o]) => [l.x + l.rx * r + l.ox * o, l.y + l.ry * r + l.oy * o]);
    const xs = ecken.map((p) => p[0]), ys = ecken.map((p) => p[1]);
    const alt = jeZeile.get(zeile);
    jeZeile.set(zeile, {
      x1: Math.min(...xs, alt?.x1 ?? Infinity), y1: Math.min(...ys, alt?.y1 ?? Infinity),
      x2: Math.max(...xs, alt?.x2 ?? -Infinity), y2: Math.max(...ys, alt?.y2 ?? -Infinity),
    });
  }
  return [...jeZeile.values()];
}
