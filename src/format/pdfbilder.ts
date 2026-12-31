// Zählt die Bilder einer PDF-Seite anhand der Zeichenbefehle von pdf.js und liefert ihre Lage. Ohne pdf.js-Import (Tests in Node).
import type { Rechteck } from "pdf-textaufbereitung";

type Matrix = number[];
type Befehle = Record<string, number>;

/** Kleinere Bilder (in Punkt, rund 3 mm) sind Linien, Aufzählungszeichen und Ähnliches. */
const KLEIN = 8;
/** So viele kleine Bilder ergeben zusammen doch Inhalt (etwa Scans, in denen jeder Buchstabe ein Bild ist). */
const VIELE_KLEINE = 20;

const mal = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
/** Ein Bild füllt das Einheitsquadrat seiner Matrix. */
function flaeche(m: Matrix): Rechteck {
  const xs = [m[4], m[4] + m[0], m[4] + m[2], m[4] + m[0] + m[2]], ys = [m[5], m[5] + m[1], m[5] + m[3], m[5] + m[1] + m[3]];
  return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
}

/** Manche Programme zerlegen ein Bild in Streifen: gleich breite, die aneinanderstoßen, zählen als eines. Deckungsgleiche (Bild und Maske) auch. */
function streifenVerbinden(alle: Rechteck[], senkrecht: boolean): Rechteck[] {
  const [a1, a2, b1, b2] = senkrecht ? (["x1", "x2", "y1", "y2"] as const) : (["y1", "y2", "x1", "x2"] as const);
  const spalten = new Map<string, Rechteck[]>();
  for (const r of alle) {
    const k = `${Math.round(r[a1])}/${Math.round(r[a2])}`;
    const s = spalten.get(k);
    if (s) s.push({ ...r }); else spalten.set(k, [{ ...r }]);
  }
  return [...spalten.values()].flatMap((s) => {
    const out: Rechteck[] = [];
    for (const r of s.sort((x, y) => x[b1] - y[b1])) {
      const v = out.at(-1);
      if (v && r[b1] <= v[b2] + 0.5) v[b2] = Math.max(v[b2], r[b2]);
      else out.push(r);
    }
    return out;
  });
}

export function bilderFinden({ fnArray, argsArray }: { fnArray: number[]; argsArray: unknown[] }, OPS: Befehle): Rechteck[] {
  let m: Matrix = [1, 0, 0, 1, 0, 0];
  const stapel: Matrix[] = [], roh: Rechteck[] = [];
  const dazu = (n?: Matrix) => roh.push(flaeche(n ? mal(m, n) : m));
  fnArray.forEach((fn, i) => {
    const a = (argsArray[i] ?? []) as any[];
    switch (fn) {
      case OPS.save: stapel.push(m); break;
      case OPS.restore: case OPS.paintFormXObjectEnd: case OPS.endAnnotation: m = stapel.pop() ?? m; break;
      case OPS.transform: m = mal(m, a); break;
      case OPS.paintFormXObjectBegin: stapel.push(m); if (a[0]) m = mal(m, a[0]); break;
      case OPS.beginAnnotation: stapel.push(m); m = mal(a[2] ?? [1, 0, 0, 1, 0, 0], a[3] ?? [1, 0, 0, 1, 0, 0]); break;
      case OPS.paintImageXObject: case OPS.paintInlineImageXObject: case OPS.paintImageMaskXObject: dazu(); break;
      case OPS.paintInlineImageXObjectGroup: for (const e of a[1]) dazu(e.transform); break;
      case OPS.paintImageMaskXObjectGroup: for (const e of a[0]) dazu(e.transform); break;
      case OPS.paintImageXObjectRepeat: for (let k = 0; k < a[3].length; k += 2) dazu([a[1], 0, 0, a[2], a[3][k], a[3][k + 1]]); break;
      case OPS.paintImageMaskXObjectRepeat: for (let k = 0; k < a[5].length; k += 2) dazu([a[1], a[2] ?? 0, a[3] ?? 0, a[4], a[5][k], a[5][k + 1]]); break;
    }
  });
  const gross = streifenVerbinden(streifenVerbinden(roh, true), false).filter((r) => r.x2 - r.x1 >= KLEIN && r.y2 - r.y1 >= KLEIN);
  if (gross.length || roh.length < VIELE_KLEINE) return gross;
  return [{ x1: Math.min(...roh.map((r) => r.x1)), y1: Math.min(...roh.map((r) => r.y1)), x2: Math.max(...roh.map((r) => r.x2)), y2: Math.max(...roh.map((r) => r.y2)) }];
}
