// Liste als CSV oder Text. Es werden immer alle Treffer ausgegeben, unabhängig vom Filter; abgehakte sind gekennzeichnet.
import type { Pruefung, Treffer } from "./modell.ts";
import { ARTEN, inhaltUngeprueft, KEIN_BEZUG, LISTE_VERTRAULICH, lueckenText, REIHENFOLGE, UNGEPRUEFT, zusammenfassung } from "./texte.ts";

export interface Liste { datei: string; datum: Date; pruefung: Pruefung; abgehakt: Set<Treffer> }

const sortiert = (l: Liste) => [...l.pruefung.treffer].sort((a, b) => REIHENFOLGE.indexOf(a.art) - REIHENFOLGE.indexOf(b.art));
const datumText = (d: Date) => d.toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });

/** Anführungszeichen verdoppeln; Zellen, die eine Tabellenkalkulation als Formel ausführen würde, mit ' entschärfen. */
const zelle = (s: string) => `"${(/^[=+\-@\t]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;

export function alsCsv(l: Liste): string {
  const zeilen = [
    ["Datei", "Geprüft am", "Art", "Treffer", "Fundstelle", "Bewertung"],
    ...sortiert(l).map((t) => [l.datei, datumText(l.datum), ARTEN[t.art], t.text, t.ort, l.abgehakt.has(t) ? KEIN_BEZUG : ""]),
    ...l.pruefung.ungeprueft.map((x) => [l.datei, datumText(l.datum), UNGEPRUEFT, lueckenText([x]), x.ort, ""]),
    ["Hinweis", LISTE_VERTRAULICH, "", "", "", ""],
  ];
  // Kennung am Anfang (BOM), damit Excel die Umlaute richtig liest
  return "\uFEFF" + zeilen.map((z) => z.map(zelle).join(";")).join("\r\n") + "\r\n";
}

export function alsText(l: Liste): string {
  const z = zusammenfassung(l.pruefung), { hinweise, treffer, ungeprueft } = l.pruefung;
  const aus = [
    "Anonymitäts-Check – Liste der Hinweise", "", `Datei:      ${l.datei}`, `Geprüft am: ${datumText(l.datum)}`, `Ergebnis:   ${z.titel}`,
    ...(z.zusatz ? [z.zusatz] : []), ...(z.luecken ? [z.luecken] : []), "", `Achtung: ${LISTE_VERTRAULICH}`,
    "Automatische Prüfung: Hinweise, keine Garantie. Sie kann Angaben übersehen und falsch melden.",
    ...(hinweise.length ? ["", "Hinweise zur Datei:", ...hinweise.map((h) => `- ${h}`)] : []),
  ];
  let art = "";
  for (const t of sortiert(l)) {
    if (t.art !== art) aus.push("", `${ARTEN[t.art]} (${treffer.filter((x) => x.art === t.art).length})`);
    art = t.art;
    aus.push(`- ${t.text} | ${t.ort}${l.abgehakt.has(t) ? ` | ${KEIN_BEZUG}` : ""}`);
  }
  if (ungeprueft.length) aus.push("", UNGEPRUEFT, ...ungeprueft.map((x) => `- ${x.ort}: ${inhaltUngeprueft(x)}`));
  return aus.join("\r\n") + "\r\n";
}

export function herunterladen(name: string, inhalt: string, typ: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([inhalt], { type: `${typ};charset=utf-8` }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
