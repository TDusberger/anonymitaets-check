// Ablauf der Seite: Datei annehmen, prüfen lassen, Ergebnis zeigen. Dateien bleiben im Speicher dieser Seite.
import type { Sicherheit } from "personendaten-erkennung";
import "./style.css";
import { el, hole } from "./dom.ts";
import { alsCsv, alsText, herunterladen, type Liste } from "./export.ts";
import { formatErkennen, type Format } from "./format/erkennen.ts";
import { pdfLesen, pdfOeffnen, pdfWorkerStarten, type PDFDocumentProxy } from "./format/pdf.ts";
import { kopfStarten } from "./gemeinsam/kopf/kopf-verhalten.ts";
import { gruppieren, listeZeigen, type Filter, type Gruppe } from "./liste.ts";
import { inhaltVon, Lesefehler, type Kontext, type Pruefung, type Treffer } from "./modell.ts";
import { arten, LADEFEHLER, lueckenZahl, STUFEN, UNGEPRUEFT, zusammenfassung } from "./texte.ts";
import { Vorschau } from "./vorschau.ts";
import type { Antwort, Auftrag } from "./worker.ts";

const GROESSE_MAX = 100 * 1024 * 1024;

kopfStarten();
const abgehakt = new Set<Treffer>();
const vorschau = new Vorschau(hole("vorschau"), abgehakt);
const ablage = hole("ablage"), dateiwahl = hole<HTMLInputElement>("dateiwahl");
const medizinisch = hole<HTMLInputElement>("medizinisch");
const balken = hole<HTMLProgressElement>("balken");

interface Sitzung { nr: number; datei: File; format: Format; pdf: PDFDocumentProxy | null; /** schließt die PDF, auch beim Öffnen */ abbruch: AbortController; pruefung?: Pruefung; datum: Date }
let sitzung: Sitzung | null = null;
let zaehler = 0;
let filter: Filter = { arten: new Set(), stufen: new Set() };
const kontext = (): Kontext => (medizinisch.checked ? "medizin" : "allgemein");
let haekchenNachfuehren = () => {};

// ---------- Worker ----------
const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const beauftragen = (a: Auftrag, uebergeben: Transferable[] = []) => worker.postMessage(a, uebergeben);
let ladefehler = false;
worker.addEventListener("error", (e) => { e.preventDefault(); ladefehler = true; if (sitzung && !sitzung.pruefung) fehler(LADEFEHLER); });
worker.addEventListener("message", ({ data: a }: MessageEvent<Antwort>) => {
  if (a.art === "bereit") { ladefehler = false; document.documentElement.dataset.bereit = ""; return; }
  if (a.art === "ladefehler") { ladefehler = true; if (sitzung && !sitzung.pruefung) fehler(LADEFEHLER); return; }
  if (a.nr !== sitzung?.nr) return;
  if (a.art === "fortschritt") fortschritt("Personendaten werden gesucht …", a.anteil !== undefined && sitzung.pdf && !sitzung.pruefung ? 0.5 + a.anteil / 2 : a.anteil);
  else if (a.art === "fehler") fehler(ladefehler ? LADEFEHLER : a.text);
  else {
    const vorige = sitzung.pruefung;
    sitzung.pruefung = a.pruefung;
    if (a.pruefung.kontext !== kontext()) neuPruefen(); // während der Prüfung umgeschaltet
    else if (vorige) ergebnisNeu(vorige);
    else ergebnis();
  }
});
// Der pdf.js-Worker wird wie die Wortlisten vorab geladen; danach braucht die Seite kein Netz mehr
pdfWorkerStarten();

// ---------- Schalter „Medizinische Unterlagen“ ----------
// Der gelesene Inhalt geht noch einmal an den Worker; die Datei selbst wird nicht neu gelesen. Nichts wird gespeichert.
medizinisch.addEventListener("change", () => { if (sitzung?.pruefung && hole("fehler").hidden) neuPruefen(); });

function neuPruefen(): void {
  const s = sitzung!;
  s.nr = ++zaehler;
  hole("ergebnis").inert = true;
  fortschritt("Personendaten werden neu gesucht …");
  beauftragen({ art: "inhalt", nr: s.nr, name: s.datei.name, kontext: kontext(), inhalt: inhaltVon(s.pruefung!) });
}

/** Ergebnis nach dem Umschalten: Häkchen, Filter und Vorschauseite bleiben, soweit es sie noch gibt. */
function ergebnisNeu(vorige: Pruefung): void {
  const p = sitzung!.pruefung!, stelle = (t: Treffer) => `${t.block}/${t.start}/${t.ende}/${t.block < 0 ? t.ort + t.text : ""}`;
  const haken = new Set(vorige.treffer.filter((t) => abgehakt.has(t)).map(stelle));
  abgehakt.clear();
  for (const t of p.treffer) if (haken.has(stelle(t))) abgehakt.add(t);
  filter.arten = new Set([...filter.arten].filter((a) => a === "UNGEPRUEFT" || p.treffer.some((t) => t.art === a)));
  filter.stufen = new Set([...filter.stufen].filter((x) => p.treffer.some((t) => t.sicherheit === x)));
  ergebnis(true);
  hole("kontextStand").textContent = `Neu geprüft: ${hole("summe").textContent}`;
}

// ---------- Datei annehmen ----------
dateiwahl.addEventListener("change", () => {
  const [d] = dateiwahl.files ?? [];
  if (d) void pruefen(d);
  dateiwahl.value = "";
});
let tiefe = 0;
const mitDateien = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
addEventListener("dragenter", (e) => { if (mitDateien(e)) { e.preventDefault(); tiefe++; ablage.classList.add("ziehen"); } });
addEventListener("dragleave", (e) => { if (mitDateien(e) && --tiefe <= 0) { tiefe = 0; ablage.classList.remove("ziehen"); } });
addEventListener("dragover", (e) => { if (mitDateien(e)) e.preventDefault(); });
addEventListener("drop", (e) => {
  if (!mitDateien(e)) return;
  e.preventDefault();
  tiefe = 0;
  ablage.classList.remove("ziehen");
  const dateien = e.dataTransfer!.files;
  if (dateien.length > 1) { schliessen(); fehler("Bitte immer nur eine Datei auf einmal prüfen."); } else if (dateien[0]) void pruefen(dateien[0]);
});
hole("abbrechen").addEventListener("click", () => { schliessen(); ablageGross(); dateiwahl.focus(); });
// Klick irgendwo ins Feld öffnet die Dateiauswahl wie bei pdf-zu-bild (der Knopf ist ein <label> und öffnet sie selbst)
ablage.addEventListener("click", (e) => { if (!(e.target as Element).closest("label")) dateiwahl.click(); });
function ablageGross(): void { ablage.classList.remove("ablage--kompakt"); hole("dateiinfo").textContent = ""; }

function schliessen(): void {
  if (sitzung) beauftragen({ art: "abbrechen", nr: ++zaehler });
  sitzung?.abbruch.abort(); // die nächste PDF wartet in pdfOeffnen, bis diese ganz geschlossen ist
  sitzung = null;
  abgehakt.clear();
  filter = { arten: new Set(), stufen: new Set() };
  hole("ergebnis").inert = false;
  hole("kontextStand").textContent = "";
  vorschau.leeren();
  hole("liste").replaceChildren();
  for (const id of ["ergebnis", "fortschritt", "fehler"]) hole(id).hidden = true;
}

function fortschritt(text: string, anteil?: number): void {
  hole("fortschritt").hidden = false;
  if (hole("fortschrittText").textContent !== text) hole("fortschrittText").textContent = text;
  if (anteil === undefined) balken.removeAttribute("value");
  else balken.value = anteil;
}

function fehler(text: string): void {
  hole("fortschritt").hidden = true;
  hole("ergebnis").hidden = true;
  const f = hole("fehler");
  f.textContent = text;
  f.hidden = false;
}

async function pruefen(datei: File): Promise<void> {
  schliessen();
  const nr = ++zaehler;
  const s: Sitzung = (sitzung = { nr, datei, format: "text", pdf: null, abbruch: new AbortController(), datum: new Date() });
  const gilt = () => sitzung === s;
  ablage.classList.add("ablage--kompakt");
  hole("dateiinfo").textContent = datei.name;
  fortschritt(`„${datei.name}“ wird gelesen …`);
  try {
    if (datei.size > GROESSE_MAX) throw new Lesefehler("Die Datei ist größer als 100 MB und kann im Browser nicht geprüft werden.");
    const kopf = new Uint8Array(await datei.slice(0, 1024).arrayBuffer());
    s.format = formatErkennen(datei.name, kopf);
    const bytes = new Uint8Array(await datei.arrayBuffer());
    if (!gilt()) return;
    if (s.format !== "pdf") return beauftragen({ art: "datei", nr, format: s.format, name: datei.name, kontext: kontext(), bytes }, [bytes.buffer]);
    const pdf = await pdfOeffnen(bytes, s.abbruch.signal);
    if (!pdf || !gilt()) return;
    s.pdf = pdf;
    const inhalt = await pdfLesen(pdf, (seite, von) => fortschritt("Der Text der Seiten wird gelesen …", (seite - 1) / von / 2), gilt);
    if (inhalt) beauftragen({ art: "inhalt", nr, name: datei.name, kontext: kontext(), inhalt });
  } catch (e) {
    if (!gilt()) return;
    if (!(e instanceof Lesefehler)) console.error(e);
    fehler(e instanceof Lesefehler ? e.message : "Die Datei konnte nicht gelesen werden. Vielleicht ist sie beschädigt.");
  }
}

// ---------- Ergebnis ----------
function ergebnis(neu = false): void {
  const s = sitzung!, p = s.pruefung!;
  hole("fortschritt").hidden = true;
  hole("ergebnis").hidden = false;
  hole("ergebnis").inert = false;
  const z = zusammenfassung(p);
  dateinameZeigen();
  hole("summe").textContent = z.titel;
  hole("summeZweifel").textContent = z.zweifel;
  hole("summeZweifel").hidden = !z.zweifel;
  hole("summeUnsicher").textContent = z.unsicher;
  hole("summeUnsicher").hidden = !z.unsicher;
  hole("summeZusatz").textContent = z.zusatz;
  hole("summeZusatz").hidden = !z.zusatz;
  hole("summeLuecken").textContent = z.luecken;
  hole("summeLuecken").hidden = !z.luecken;
  hole("hinweise").replaceChildren(...p.hinweise.map((h) => el("li", {}, h)));
  hole("hinweise").hidden = !p.hinweise.length;
  hole("listenbereich").hidden = !p.treffer.length && !p.ungeprueft.length && !p.zweifelhaft.length;
  filterZeigen();
  listeNeu();
  standZeigen();
  if (!neu) {
    hole("summe").focus({ preventScroll: true });
    hole("ergebnis").scrollIntoView({ block: "start" });
  }
  const bild = s.format === "jpeg" || s.format === "png" || s.format === "heic";
  void vorschau.laden(p, s.pdf, bild ? s.datei : null, neu);
}

/** Dateiname über der Zusammenfassung, Treffer darin markiert. */
function dateinameZeigen(aktiv?: Treffer): void {
  const p = sitzung!.pruefung!, i = p.bloecke.findIndex((b) => b.bereich === "dateiname"), { text } = p.bloecke[i];
  const teile: (Node | string)[] = [];
  let pos = 0;
  for (const t of p.treffer) {
    if (t.block !== i || t.start < pos) continue;
    teile.push(text.slice(pos, t.start), el("mark", t === aktiv ? { class: "aktiv" } : {}, text.slice(t.start, t.ende)));
    pos = t.ende;
  }
  hole("dateiname").replaceChildren(...teile, text.slice(pos), ` · ${p.format}`);
}

/** Eine Reihe Filterknöpfe; nichts gewählt = „Alle“. */
function filterReihe<T extends string>(ziel: HTMLElement, gewaehlt: Set<T>, alle: [text: string, n: number], eintraege: [wert: T, text: string, n: number, titel?: string][]): void {
  const knoepfe = new Map<T | "", HTMLButtonElement>();
  const stand = () => { for (const [a, k] of knoepfe) k.setAttribute("aria-pressed", String(a ? gewaehlt.has(a) : !gewaehlt.size)); };
  const knopf = (wert: T | "", text: string, n: number, titel = "") => {
    const k = el("button", { type: "button", class: "chip", title: titel || false, onclick: () => {
      if (!wert) gewaehlt.clear();
      else if (!gewaehlt.delete(wert)) gewaehlt.add(wert);
      stand();
      listeNeu();
    } }, text, " ", el("span", { class: "anzahl" }, String(n)));
    knoepfe.set(wert, k);
    return k;
  };
  ziel.replaceChildren(knopf("", ...alle), ...eintraege.map((e) => knopf(...e)));
  ziel.parentElement!.hidden = eintraege.length < 2;
  stand();
}

function filterZeigen(): void {
  const p = sitzung!.pruefung!, namen = arten(p.kontext);
  filterReihe<Gruppe>(hole("filter"), filter.arten, ["Alle", p.treffer.length], [
    ...gruppieren(p.treffer, p.kontext).map((g): [Gruppe, string, number] => [g.art, namen[g.art], g.anzahl]),
    ...(p.ungeprueft.length ? [["UNGEPRUEFT", UNGEPRUEFT, lueckenZahl(p.ungeprueft)] as [Gruppe, string, number]] : []),
  ]);
  const mitStufe = p.treffer.filter((t) => t.sicherheit);
  filterReihe<Sicherheit>(hole("filterStufe"), filter.stufen, ["Alle", mitStufe.length], (Object.keys(STUFEN) as Sicherheit[])
    .map((x): [Sicherheit, string, number, string] => [x, x, mitStufe.filter((t) => t.sicherheit === x).length, STUFEN[x]]).filter(([, , n]) => n));
}

function listeNeu(): void {
  const p = sitzung!.pruefung!;
  haekchenNachfuehren = listeZeigen(hole("liste"), p.treffer, p.ungeprueft, p.zweifelhaft, filter, {
    kontext: p.kontext, bloecke: p.bloecke, abgehakt,
    zeigen: (t) => {
      const imNamen = "art" in t && p.bloecke[t.block]?.bereich === "dateiname";
      dateinameZeigen(imNamen ? t : undefined);
      if (imNamen) { vorschau.ohneAuswahl(); hole("dateiname").scrollIntoView({ block: "center" }); return; }
      void vorschau.zeigen(t);
      // Schmale Ansicht: Vorschau steht unter der Liste
      if (matchMedia("(max-width: 899.98px)").matches) hole("vorschau").scrollIntoView({ block: "start" });
    },
    geaendert: () => { haekchenNachfuehren(); vorschau.markenNachfuehren(); standZeigen(); },
  });
}

function standZeigen(): void {
  const alle = sitzung!.pruefung!.treffer.length, n = abgehakt.size;
  hole("stand").textContent = n ? `${n} von ${alle} als „kein Personenbezug“ abgehakt, ${alle - n} offen. Die Häkchen gelten nur, solange die Datei hier geöffnet ist.` : "";
}

hole("zurListe").addEventListener("click", () => { hole("listenTitel").focus({ preventScroll: true }); hole("listenbereich").scrollIntoView({ block: "start" }); });

const exportieren = (endung: "csv" | "txt") => () => {
  const s = sitzung;
  if (!s?.pruefung) return;
  const l: Liste = { datei: s.datei.name, datum: s.datum, pruefung: s.pruefung, abgehakt };
  const name = `Hinweisliste ${s.datei.name.replace(/\.[^.]+$/, "")}.${endung}`;
  herunterladen(name, endung === "csv" ? alsCsv(l) : alsText(l), endung === "csv" ? "text/csv" : "text/plain");
};
hole("exportCsv").addEventListener("click", exportieren("csv"));
hole("exportText").addEventListener("click", exportieren("txt"));

// Lizenzen der Wortlisten erst beim Aufklappen
hole("lizenzen").addEventListener("toggle", () => void import("./lizenzen.ts"), { once: true });
