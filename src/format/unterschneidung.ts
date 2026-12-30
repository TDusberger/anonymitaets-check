// Unterschneidung (Kerning): Manche Buchstabenpaare rücken zusammen („Te“, „Vo“). pdf.js meldet nur die Breite des ganzen
// Textstücks; zellenTrennen (zellen.ts) hält das Stück dann für schmaler, als es sein dürfte, und teilt es nicht. Edge und
// Chrome setzen solche Paare mit einer Verschiebung zwischen zwei Buchstaben, sie lässt sich aus den Zeichenbefehlen lesen.
// Eigener Zusatz, nicht aus dem Projekt anonymisierer. Ohne DOM und ohne pdf.js-Import.
import type { Glyphenbreite, Operatoren, Textelement } from "./zellen.ts";

export interface TextOperatoren extends Operatoren {
  beginText: number; setTextMatrix: number; moveText: number;
  setCharSpacing: number; setWordSpacing: number; setHScale: number;
}
/** Verschiebung je Schrift und Buchstabenpaar („schrift\nTe“) in 1/1000 der Schriftgröße; negativ = zusammengerückt */
export type Paare = Map<string, number>;

/** Größere Verschiebungen sind Wort- oder Spaltenlücken, kleinere Rundung. */
const HOECHSTENS = 150, MINDESTENS = 5;

export function paareLesen(ops: TextOperatoren, liste: { fnArray: number[]; argsArray: unknown[] }): Paare {
  const alle = new Map<string, number[]>(), stapel: [string, number][] = [];
  let schrift = "", groesse = 0;
  let weg = 0; // seit dem letzten Setzen der Schreibstelle zurückgelegt
  let luecke = 0; // Verschiebung seit dem letzten Buchstaben
  let vorher = ""; // letzter Buchstabe, "" wenn die Schreibstelle neu gesetzt wurde
  let abstand = false; // geänderter Zeichen- oder Wortabstand: nichts ableiten
  liste.fnArray.forEach((fn, i) => {
    const a = (liste.argsArray[i] ?? []) as any[];
    if (fn === ops.save) stapel.push([schrift, groesse]);
    else if (fn === ops.restore) [schrift, groesse] = stapel.pop() ?? [schrift, groesse];
    else if (fn === ops.setFont) { [schrift, groesse] = a; vorher = ""; }
    else if (fn === ops.setGState) { for (const [k, v] of a[0]) if (k === "Font") { [schrift, groesse] = v; vorher = ""; } }
    else if (fn === ops.setCharSpacing || fn === ops.setWordSpacing) abstand ||= a[0] !== 0;
    else if (fn === ops.setHScale) abstand ||= a[0] !== 100 && a[0] !== 1;
    else if (fn === ops.beginText || fn === ops.setTextMatrix) { weg = 0; luecke = 0; vorher = ""; }
    else if (fn === ops.moveText) {
      if (a[1] || !groesse) vorher = "";
      else luecke += (a[0] / groesse) * 1000 - weg;
      weg = 0;
    } else if (fn === ops.showText) {
      for (const g of a[0]) {
        if (typeof g === "number") { luecke -= g; weg -= g; continue; }
        if (!g || typeof g.width !== "number") { vorher = ""; continue; }
        const z: string = g.unicode ?? "";
        if (/^\S$/.test(vorher) && /^\S$/.test(z) && Math.abs(luecke) <= HOECHSTENS) {
          const k = `${schrift}\n${vorher}${z}`, l = alle.get(k);
          if (l) l.push(luecke); else alle.set(k, [luecke]);
        }
        weg += g.width;
        luecke = 0;
        vorher = z;
      }
    }
  });
  const paare: Paare = new Map();
  if (abstand) return paare;
  // Nur Paare, die auf der Seite immer gleich weit verschoben sind
  for (const [k, l] of alle) if (Math.abs(l[0]) >= MINDESTENS && Math.max(...l) - Math.min(...l) <= 15) paare.set(k, l[0]);
  return paare;
}

/**
 * Ersetzt den ersten Buchstaben jedes verschobenen Paares durch ein Sonderzeichen, dessen Breite die Verschiebung
 * enthält. So rechnet zellenTrennen richtig, ohne die Paare zu kennen. klartext() macht es rückgängig.
 */
export function mitPaaren(breite: Glyphenbreite, paare: Paare): { breite: Glyphenbreite; verschluesseln: <T extends Textelement>(e: T) => T; klartext: (s: string) => string } {
  const zeichen = new Map<string, { z: string; um: number }>(), codes = new Map<string, string>();
  return {
    breite: (schrift, z) => {
      const e = zeichen.get(z);
      if (!e) return breite(schrift, z);
      const b = breite(schrift, e.z);
      return b === undefined ? undefined : b + e.um;
    },
    verschluesseln: (e) => {
      if (!paare.size || /[\ue000-\uf8ff]/.test(e.str)) return e; // enthält selbst Sonderzeichen: unverändert
      let str = "";
      for (let i = 0; i < e.str.length; i++) {
        const k = `${e.fontName}\n${e.str.slice(i, i + 2)}`, um = paare.get(k);
        let code = um === undefined ? undefined : codes.get(k);
        if (um !== undefined && !code && codes.size < 6000) {
          code = String.fromCharCode(0xe000 + codes.size);
          codes.set(k, code);
          zeichen.set(code, { z: e.str[i], um });
        }
        str += code ?? e.str[i];
      }
      return { ...e, str };
    },
    klartext: (s) => s.replace(/[\ue000-\uf8ff]/g, (c) => zeichen.get(c)?.z ?? c),
  };
}
