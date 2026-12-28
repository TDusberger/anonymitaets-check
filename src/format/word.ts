// Word (.docx): Fließtext, Tabellen, Textfelder, Kopf- und Fußzeilen, Fußnoten, Kommentare, Linkziele, Bildtexte und
// die Änderungsverfolgung. Eigener kleiner XML-Durchlauf (kein DOMParser: läuft im Worker und in Node).
//
// Gelöschter Text: Ein Absatz mit verfolgten Löschungen ergibt ZWEI Blöcke – die aktuelle Fassung und direkt danach
// die frühere (mit dem Gelöschten, ohne das Eingefügte). So steht der gelöschte Name in seinem ursprünglichen Satz,
// und die Erkennung kann den Zusammenhang nutzen.
import type { Bereich, Block, Inhalt, Luecke, Sorte, Spanne } from "../modell.ts";
import { Lesefehler } from "../modell.ts";
import { wordAngaben } from "../metadaten/word.ts";
import { attr, xmlUnesc } from "../metadaten/xml.ts";
import { Paket } from "./paket.ts";

type Lage = "normal" | "geloescht" | "eingefuegt";
interface Stueck { text: string; lage: Lage; ausgeblendet: boolean }
type Absatz = Stueck[] & { luecken?: Sorte[] };
interface Fassung { text: string; geloescht: Spanne[]; ausgeblendet: Spanne[] }

function fassung(a: Absatz, frueher: boolean): Fassung {
  const f: Fassung = { text: "", geloescht: [], ausgeblendet: [] };
  for (const s of a) {
    if (s.lage === (frueher ? "eingefuegt" : "geloescht")) continue;
    const von = f.text.length;
    f.text += s.text;
    if (s.lage === "geloescht") f.geloescht.push([von, f.text.length]);
    if (s.ausgeblendet) f.ausgeblendet.push([von, f.text.length]);
  }
  return f;
}

const hatGeloeschtes = (a: Absatz) => a.some((s) => s.lage === "geloescht" && s.text.trim());
const schieben = (s: Spanne[], um: number): Spanne[] => s.map(([a, b]) => [a + um, b + um]);

/** Sammelt die Blöcke eines Dokumentteils (Dokument, Kopfzeile, Kommentare …). */
class Sammler {
  bloecke: Block[] = [];
  luecken: Luecke[] = [];
  private zuletzt = "";
  private absaetze = 0;
  private bereich: Bereich;
  private name: string;
  private gruppe: string;
  constructor(bereich: Bereich, name: string, gruppe: string) {
    this.bereich = bereich;
    this.name = name;
    this.gruppe = gruppe;
  }

  /** Neuer Abschnitt mit eigener Fundstelle (Kommentar 3, Fußnote 2). */
  abschnitt(name: string): void { this.name = name; this.gruppe = name; }

  private ablegen(ort: string, bereich: Bereich, gruppe: string, jetzt: Fassung, frueher: Fassung | null, mehr: Partial<Block> = {}): void {
    const zusatz = (f: Fassung) => (f.ausgeblendet.length ? { ausgeblendet: f.ausgeblendet } : {});
    if (jetzt.text.trim()) this.bloecke.push({ bereich, ort, gruppe, text: jetzt.text, ...zusatz(jetzt), ...mehr });
    if (frueher) this.bloecke.push({ bereich: "geloescht", ort: `${ort}, gelöschter Text`, gruppe: `${gruppe}/geloescht`, text: frueher.text, geloescht: frueher.geloescht, ...zusatz(frueher) });
  }

  /** Nicht geprüfte Inhalte an einer Fundstelle; aufeinanderfolgende an derselben zusammenfassen. */
  private luecke(ort: string, sorten: Sorte[]): void {
    if (!sorten.length) return;
    let l = this.luecken.at(-1);
    if (l?.ort !== ort) this.luecken.push((l = { ort, anzahl: {}, nach: this.bloecke.length - 1 }));
    for (const s of sorten) l.anzahl[s] = (l.anzahl[s] ?? 0) + 1;
  }

  absatz(a: Absatz): void {
    const jetzt = fassung(a, false), frueher = hatGeloeschtes(a) ? fassung(a, true) : null;
    if (!jetzt.text.trim() && !frueher) return this.luecke(this.name || (this.zuletzt ? `nach ${this.zuletzt}` : "Anfang des Dokuments"), a.luecken ?? []);
    const ort = this.name || `Absatz ${++this.absaetze}`;
    this.zuletzt = ort;
    this.ablegen(ort, this.bereich, this.gruppe, jetzt, frueher);
    this.luecke(ort, a.luecken ?? []);
  }

  /** Tabellenzeile: Zellen durch Tabulator getrennt (so versteht die Erkennung „Etikett → Wert“ und Spaltenköpfe). */
  tabellenzeile(tabelle: number, zeile: number, zellen: Absatz[][]): void {
    const einzeilig = zellen.every((z) => z.filter((a) => fassung(a, false).text.trim()).length <= 1);
    const bauen = (frueher: boolean) => {
      const f: Fassung = { text: "", geloescht: [], ausgeblendet: [] };
      const anfaenge: { start: number; name: string }[] = [];
      zellen.forEach((z, i) => {
        if (i) f.text += einzeilig ? "\t" : "\n";
        anfaenge.push({ start: f.text.length, name: `Spalte ${i + 1}` });
        let leer = true;
        for (const a of z) {
          const t = fassung(a, frueher);
          if (!t.text.trim()) continue;
          if (!leer) f.text += "\n";
          leer = false;
          const um = f.text.length;
          f.text += t.text.replace(einzeilig ? /[\t\n]/g : /\t/g, " "); // Tabulator trennt nur Zellen
          f.geloescht.push(...schieben(t.geloescht, um));
          f.ausgeblendet.push(...schieben(t.ausgeblendet, um));
        }
        // bis personendaten-erkennung Nr. 18 behebt (ERKENNUNG-RUECKMELDUNG.md): Zeilen mit nur einer gefüllten Zelle beenden sonst die Tabelle
        if (leer) f.text += "–";
      });
      return { f, anfaenge };
    };
    const jetzt = bauen(false), frueher = zellen.some((z) => z.some(hatGeloeschtes)) ? bauen(true).f : null;
    if (/^[–\s]*$/.test(jetzt.f.text)) jetzt.f.text = ""; // Zeile nur aus Platzhaltern
    const ort = `${this.name ? `${this.name}, ` : ""}Tabelle ${tabelle}, Zeile ${zeile}`;
    this.ablegen(ort, "tabelle", `${this.gruppe}/tabelle${tabelle}`, jetzt.f, frueher, { zellen: jetzt.anfaenge });
    this.zuletzt = `Tabelle ${tabelle}`;
    zellen.forEach((z, i) => this.luecke(`${ort}, Spalte ${i + 1}`, z.flatMap((a) => a.luecken ?? [])));
  }
}

const TOKEN = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<(\/?)([\w:.-]+)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
/** Text und Tags der Reihe nach; Namen ohne Präfix (Word nutzt „w:“, andere Programme dürfen abweichen). */
function* zeichen(xml: string): Generator<{ text?: string; name: string; zu: boolean; leer: boolean; tag: string }> {
  let pos = 0;
  for (const m of xml.matchAll(TOKEN)) {
    if (m.index > pos) yield { text: xmlUnesc(xml.slice(pos, m.index)), name: "", zu: false, leer: false, tag: "" };
    pos = m.index + m[0].length;
    if (m[1] !== undefined) yield { text: m[1], name: "", zu: false, leer: false, tag: "" };
    else if (m[3]) yield { name: m[3].slice(m[3].indexOf(":") + 1), zu: m[2] === "/", leer: m[4].endsWith("/"), tag: m[4] };
  }
}
/** Attribut unabhängig vom Präfix. */
const wert = (tag: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)((?:\\w+:)?${name})\\s*=`).exec(tag);
  return m ? attr(tag, m[1]) : undefined;
};

function teilLesen(xml: string, s: Sammler, links: Set<string>, bildtexte: Set<string>, benutzt: (id: string | undefined) => void, eintrag?: { name: string; titel: (nr: number) => string }): void {
  const absaetze: Absatz[] = []; // Stapel: Textfelder stecken in Absätzen
  const tabellen: { nr: number; zeile: number; zellen: Absatz[][] | null }[] = [];
  let tabellenNr = 0, eintragNr = 0, ueberspringen = 0;
  let inObjekt = 0;
  let geloescht = 0, eingefuegt = 0, imLauf = 0, inEigenschaften = 0, ausgeblendet = false;
  let sammelt: "text" | "feld" | null = null, feld = "";

  const dazu = (text: string) => {
    absaetze.at(-1)?.push({ text, lage: geloescht ? "geloescht" : eingefuegt ? "eingefuegt" : "normal", ausgeblendet });
  };
  const absatzFertig = (a: Absatz) => {
    const t = tabellen[0];
    if (!t?.zellen) s.absatz(a);
    else t.zellen.at(-1)?.push(a);
  };
  // Nicht Prüfbares hängt am umgebenden Absatz; außerhalb von Absätzen (altChunk) bekommt es einen leeren eigenen
  const ungeprueft = (sorte: Sorte) => {
    const a = absaetze.at(-1);
    if (a) (a.luecken ??= []).push(sorte);
    else absatzFertig(Object.assign([], { luecken: [sorte] }));
  };
  const feldFertig = () => {
    const m = /HYPERLINK\s+"?((?:mailto|tel):[^"\s]+)/i.exec(feld);
    if (m) links.add(m[1]);
    feld = "";
  };

  for (const z of zeichen(xml)) {
    if (z.text !== undefined) {
      if (ueberspringen) continue;
      if (sammelt === "text") dazu(z.text);
      else if (sammelt === "feld") feld += z.text;
      continue;
    }
    const auf = !z.zu && !z.leer;
    // Zweitfassung von Textfeldern für alte Word-Versionen: derselbe Inhalt noch einmal
    if (z.name === "Fallback") { ueberspringen += auf ? 1 : z.zu ? -1 : 0; continue; }
    const bildId = !z.zu && /^(blip|svgBlip|imagedata)$/.test(z.name) ? wert(z.tag, "embed") ?? wert(z.tag, "link") ?? wert(z.tag, "id") : undefined;
    benutzt(bildId);
    if (ueberspringen) continue;
    if (eintrag && z.name === eintrag.name && auf) {
      if (/separator/i.test(wert(z.tag, "type") ?? "")) continue;
      s.abschnitt(eintrag.titel(++eintragNr));
      continue;
    }
    switch (z.name) {
      case "p":
        if (auf) absaetze.push([]);
        else if (z.zu) { const a = absaetze.pop(); if (a) absatzFertig(a); }
        break;
      case "r": if (auf) { imLauf++; ausgeblendet = false; } else if (z.zu) { imLauf--; ausgeblendet = false; } break;
      case "rPr": case "pPr": case "trPr": inEigenschaften += auf ? 1 : z.zu ? -1 : 0; break;
      case "vanish": if (imLauf && inEigenschaften && !/^(0|false|off)$/.test(wert(z.tag, "val") ?? "")) ausgeblendet = true; break;
      // In Eigenschaften markiert <w:del/> nur Absatzmarke oder Zeile, nicht Text
      case "del": case "moveFrom": if (!inEigenschaften) geloescht += auf ? 1 : z.zu ? -1 : 0; break;
      case "ins": case "moveTo": if (!inEigenschaften) eingefuegt += auf ? 1 : z.zu ? -1 : 0; break;
      case "t": case "delText": sammelt = auf ? "text" : null; break;
      case "instrText": case "delInstrText": sammelt = auf ? "feld" : null; break;
      case "fldChar": if (/separate|end/.test(wert(z.tag, "fldCharType") ?? "")) feldFertig(); break;
      case "fldSimple": if (auf) { feld = wert(z.tag, "instr") ?? ""; feldFertig(); } break;
      case "tab": if (imLauf && !inEigenschaften) dazu("\t"); break;
      case "br": case "cr": if (imLauf && !z.zu) dazu("\n"); break;
      case "noBreakHyphen": if (!z.zu) dazu("-"); break;
      case "docPr": {
        const t = !z.zu && [wert(z.tag, "title"), wert(z.tag, "descr")].filter(Boolean).join(" – ");
        if (t) bildtexte.add(t.replace(/\s+/g, " "));
        break;
      }
      case "blip": case "imagedata": if (bildId && !inObjekt) ungeprueft(geloescht ? "geloeschtesBild" : "bild"); break;
      case "contentPart": if (!z.zu) ungeprueft("bild"); break; // Freihandzeichnung
      case "chart": if (!z.zu) ungeprueft("diagramm"); break;
      case "relIds": if (!z.zu) ungeprueft("smartart"); break;
      case "altChunk": case "subDoc": if (!z.zu) ungeprueft("teildokument"); break;
      case "object": inObjekt += auf ? 1 : z.zu ? -1 : 0; if (auf) ungeprueft("objekt"); break; // samt Vorschaubild
      case "OLEObject": if (!z.zu) benutzt(wert(z.tag, "id")); break;
      case "tbl": if (auf) tabellen.push({ nr: tabellen.length ? 0 : ++tabellenNr, zeile: 0, zellen: null }); else if (z.zu) tabellen.pop(); break;
      case "tr":
        if (tabellen.length !== 1) break; // verschachtelte Tabellen zählen zur äußeren Zelle
        if (auf) { tabellen[0].zeile++; tabellen[0].zellen = []; }
        else if (z.zu && tabellen[0].zellen) { s.tabellenzeile(tabellen[0].nr, tabellen[0].zeile, tabellen[0].zellen); tabellen[0].zellen = null; }
        break;
      case "tc": if (auf && tabellen.length === 1) tabellen[0].zellen?.push([]); break;
    }
  }
  feldFertig();
}

export function wordLesen(b: Uint8Array): Inhalt {
  const p = new Paket(b);
  const haupt = p.beziehungen("").find((r) => r.typ.endsWith("/officeDocument") && !r.extern)?.teil ?? "word/document.xml";
  const xml = p.text(haupt);
  if (p.hat("xl/workbook.xml") || p.hat("ppt/presentation.xml")) throw new Lesefehler("Excel- und PowerPoint-Dateien werden noch nicht geprüft.");
  if (!xml || !/<(?:\w+:)?body\b/.test(xml)) throw new Lesefehler("Die Datei ist beschädigt oder kein Word-Dokument.");

  const links = new Set<string>(), bildtexte = new Set<string>();
  const bloecke: Block[] = [], ungeprueft: Luecke[] = [];
  const benutzt = new Set<string>(); // Bilder und eingebettete Dateien mit Fundstelle
  const lesen = (teil: string, s: Sammler, eintrag?: Parameters<typeof teilLesen>[5], gilt = (_: Sammler) => true) => {
    teilLesen((p.text(teil) ?? "").normalize("NFC"), s, links, bildtexte, (id) => {
      const r = id && p.beziehungen(teil).find((x) => x.id === id);
      if (r) benutzt.add(r.teil);
    }, eintrag);
    if (gilt(s)) {
      ungeprueft.push(...s.luecken.map((l) => ({ ...l, nach: l.nach! + bloecke.length })));
      bloecke.push(...s.bloecke);
    }
    for (const r of p.beziehungen(teil)) if (r.extern && /^(mailto|tel):/i.test(r.ziel)) links.add(r.ziel);
  };
  lesen(haupt, new Sammler("text", "", "text"));

  const teile = (endung: string) => [...new Set(p.beziehungen(haupt).filter((r) => r.typ.endsWith("/" + endung) && !r.extern && p.hat(r.teil)).map((r) => r.teil))].sort();
  for (const [endung, bereich, name] of [["header", "kopfzeile", "Kopfzeile"], ["footer", "fusszeile", "Fußzeile"]] as const) {
    // Je Abschnitt und für erste/gerade Seiten gibt es eigene Teile, oft leer oder mit gleichem Text: nur verschiedene zählen
    const bekannt = new Set<string>();
    for (const t of teile(endung)) {
      const n = bekannt.size ? `${name} ${bekannt.size + 1}` : name;
      lesen(t, new Sammler(bereich, n, n), undefined, (x) => {
        const inhalt = [...x.bloecke.map((b) => b.text), ...x.luecken.map((l) => JSON.stringify(l.anzahl))].join("\n");
        return !!inhalt && !bekannt.has(inhalt) && !!bekannt.add(inhalt);
      });
    }
  }
  for (const [endung, bereich, element, name] of [
    ["footnotes", "fussnote", "footnote", "Fußnote"], ["endnotes", "fussnote", "endnote", "Endnote"], ["comments", "kommentar", "comment", "Kommentar"],
  ] as const) for (const t of teile(endung)) lesen(t, new Sammler(bereich, name, name), { name: element, titel: (n) => `${name} ${n}` });

  [...bildtexte].forEach((t, i) => bloecke.push({ bereich: "bildtext", ort: `Beschreibungstext Bild ${i + 1}`, gruppe: `bild${i}`, text: t }));
  [...links].forEach((l, i) => {
    let t = l;
    try { t = decodeURIComponent(l); } catch { /* unverändert */ }
    bloecke.push({ bereich: "link", ort: `Linkziel ${i + 1}`, gruppe: `link${i}`, text: t.replace(/^mailto:/i, "E-Mail: ").replace(/^tel:/i, "Telefon: ").replace(/\?.*$/, "") });
  });

  const hinweise: string[] = [];
  // Ohne Fundstelle, z. B. Aufzählungszeichen als Bild oder die Excel-Daten eines Diagramms
  const zahl = (re: RegExp) => p.namen().filter((n) => re.test(n) && !benutzt.has(n)).length;
  const geloescht = bloecke.filter((x) => x.geloescht).length;
  if (geloescht) hinweise.push(`Das Dokument enthält gelöschten Text, der noch in der Datei steht (${geloescht === 1 ? "eine Stelle" : `${geloescht} Stellen`}). Wer die Datei bekommt, kann ihn lesen.`);
  if (bloecke.some((x) => x.ausgeblendet)) hinweise.push("Das Dokument enthält ausgeblendeten Text. Er ist in Word nicht zu sehen, steht aber in der Datei.");
  const bilder = zahl(/^word\/media\//), dateien = zahl(/^word\/embeddings\//);
  if (bilder || dateien) ungeprueft.push({ ort: "Ohne feste Stelle", anzahl: { ...(bilder && { bild: bilder }), ...(dateien && { datei: dateien }) } });
  return { format: "Word-Dokument", bloecke, meta: wordAngaben(p, haupt), hinweise, ungeprueft };
}
