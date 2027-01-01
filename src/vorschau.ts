// Vorschau: PDF als gezeichnete Seite mit Marken, Text und Word als Textansicht, Bilder als Bild. Immer nur ein
// Abschnitt ist im Dokumentbaum, damit auch lange Dateien flüssig bleiben.
import { el } from "./dom.ts";
import { inhaltUngeprueft } from "./texte.ts";
import { seiteZeichnen, type PDFDocumentProxy } from "./format/pdf.ts";
import type { Block, Luecke, Pruefung, Treffer, Zweifel } from "./modell.ts";

/** Textansicht: so viele Blöcke bzw. Zeichen je Abschnitt. */
const BLOECKE = 250, ZEICHEN = 40_000;

const UEBERSCHRIFT: Partial<Record<Block["bereich"], string>> = {
  kopfzeile: "Kopfzeile", fusszeile: "Fußzeile", fussnote: "Fuß- und Endnoten", kommentar: "Kommentare", bildtext: "Beschreibungstexte der Bilder", link: "Linkziele",
};

export class Vorschau {
  private flaeche: HTMLElement;
  private blaettern: HTMLElement;
  private stand: HTMLElement;
  private zurueck: HTMLButtonElement;
  private weiter: HTMLButtonElement;
  private p: Pruefung | null = null;
  private pdf: PDFDocumentProxy | null = null;
  private abschnitte: number[][] = []; // Text: Blocknummern je Abschnitt
  private seite = 0;
  private aktiv: Treffer | Luecke | Zweifel | null = null;
  private lauf = 0;
  private abgehakt: Set<Treffer>;

  constructor(wurzel: HTMLElement, abgehakt: Set<Treffer>) {
    const holen = <T extends HTMLElement>(s: string) => wurzel.querySelector<T>(s)!;
    this.flaeche = holen("#vorschauInhalt");
    this.blaettern = holen("#blaettern");
    this.stand = holen("#blattStand");
    this.zurueck = holen("#blattZurueck");
    this.weiter = holen("#blattWeiter");
    this.abgehakt = abgehakt;
    this.zurueck.addEventListener("click", () => void this.gehe(this.seite - 1));
    this.weiter.addEventListener("click", () => void this.gehe(this.seite + 1));
  }

  leeren(): void {
    this.lauf++;
    this.p = this.pdf = this.aktiv = null;
    this.flaeche.replaceChildren();
    this.blaettern.hidden = true;
  }

  async laden(p: Pruefung, pdf: PDFDocumentProxy | null, bild: Blob | null, seiteBehalten = false): Promise<void> {
    this.leeren();
    this.p = p;
    this.pdf = pdf;
    if (bild) return this.bildZeigen(bild);
    this.abschnitte = [];
    let n = ZEICHEN + 1;
    if (!pdf) p.bloecke.forEach((b, i) => {
      if (b.bereich === "dateiname") return; // steht über der Zusammenfassung
      if (n > ZEICHEN || this.abschnitte.at(-1)!.length >= BLOECKE) { this.abschnitte.push([]); n = 0; }
      this.abschnitte.at(-1)!.push(i);
      n += b.text.length;
    });
    if (!pdf && !this.abschnitte.length) this.abschnitte.push([]);
    await this.gehe(seiteBehalten ? this.seite : 0);
  }

  private get anzahl(): number { return this.pdf ? this.pdf.numPages : this.abschnitte.length; }

  /** Blättert zum Abschnitt (ab 0) und zeichnet ihn. */
  private async gehe(nr: number): Promise<void> {
    this.seite = Math.max(0, Math.min(nr, this.anzahl - 1));
    this.blaettern.hidden = this.anzahl < 2;
    this.stand.textContent = `${this.pdf ? "Seite" : "Abschnitt"} ${this.seite + 1} von ${this.anzahl}`;
    // aria-disabled statt disabled: Der Fokus soll am Ende nicht verloren gehen
    this.zurueck.setAttribute("aria-disabled", String(this.seite === 0));
    this.weiter.setAttribute("aria-disabled", String(this.seite === this.anzahl - 1));
    if (this.pdf) await this.pdfZeichnen();
    else this.textZeichnen();
    this.flaeche.scrollTop = 0;
  }

  /** Springt zur Stelle und hebt sie hervor. */
  async zeigen(t: Treffer | Luecke | Zweifel): Promise<void> {
    if (!this.p) return;
    this.aktiv = t;
    const block = "art" in t ? t.block : "nach" in t ? t.nach ?? -1 : -1;
    const ziel = this.pdf ? ("art" in t ? this.p.bloecke[block].seite! : t.seite!) - 1 : Math.max(0, this.abschnitte.findIndex((a) => a.includes(block)));
    const lauf = this.lauf;
    if (ziel !== this.seite || !this.flaeche.querySelector("[data-treffer], [data-luecke], [data-zweifel]")) await this.gehe(ziel);
    if (lauf !== this.lauf && this.aktiv !== t) return; // inzwischen anderer Treffer oder andere Datei
    this.markenNachfuehren();
    const marke = this.flaeche.querySelector<HTMLElement>(".aktiv");
    if (!marke) return;
    // Nur die Vorschaufläche rollen, nicht die ganze Seite
    const f = this.flaeche.getBoundingClientRect(), m = marke.getBoundingClientRect();
    this.flaeche.scrollTop += m.top - f.top - Math.min(f.height / 3, Math.max(12, (f.height - m.height) / 2));
  }

  /** Nimmt die Hervorhebung weg (Treffer im Dateinamen stehen nicht in der Vorschau). */
  ohneAuswahl(): void { this.aktiv = null; this.markenNachfuehren(); }

  /** Hervorhebung und Abgehaktes nachführen, ohne neu zu zeichnen. */
  markenNachfuehren(): void {
    for (const m of this.flaeche.querySelectorAll<HTMLElement>("[data-treffer]")) {
      const t = this.p?.treffer[Number(m.dataset.treffer)];
      m.classList.toggle("aktiv", !!t && t === this.aktiv);
      m.classList.toggle("abgehakt", !!t && this.abgehakt.has(t));
    }
    for (const m of this.flaeche.querySelectorAll<HTMLElement>("[data-luecke]")) m.classList.toggle("aktiv", this.p?.ungeprueft[Number(m.dataset.luecke)] === this.aktiv);
    for (const m of this.flaeche.querySelectorAll<HTMLElement>("[data-zweifel]")) m.classList.toggle("aktiv", this.p?.zweifelhaft[Number(m.dataset.zweifel)] === this.aktiv);
  }

  private textZeichnen(): void {
    const p = this.p!;
    const jeBlock = new Map<number, number[]>();
    p.treffer.forEach((t, i) => { if (t.block >= 0) jeBlock.set(t.block, [...(jeBlock.get(t.block) ?? []), i]); });
    const inhalt = el("div", { class: "textansicht" });
    let bereich = "";
    // Platzhalter für Bilder, Diagramme usw. an ihrer Stelle
    const platzhalter = (nach: number) => p.ungeprueft.forEach((l, n) => { if (l.nach === nach) inhalt.append(el("p", { class: "block block--luecke", "data-luecke": String(n) }, inhaltUngeprueft(l))); });
    if (this.seite === 0) platzhalter(-1);
    for (const i of this.abschnitte[this.seite] ?? []) {
      const b = p.bloecke[i];
      if (b.bereich !== bereich && b.bereich !== "geloescht") {
        const h = UEBERSCHRIFT[b.bereich];
        if (h) inhalt.append(el("h3", {}, h));
        bereich = b.bereich;
      }
      const zeile = el("p", { class: `block block--${b.bereich}` });
      if (b.geloescht) zeile.append(el("span", { class: "marke marke--geloescht" }, "Frühere Fassung mit gelöschtem Text"), " ");
      else if (b.gruppe === "text" && b.ort.startsWith("Zeile") || b.gruppe === "csv") zeile.append(el("span", { class: "zeilennummer", "aria-hidden": "true" }, /\d+/.exec(b.ort)![0]));
      // Schnittpunkte aus Treffern, Löschungen und ausgeblendeten Stellen
      const treffer = jeBlock.get(i) ?? [];
      const spannen = [...(b.geloescht ?? []), ...(b.ausgeblendet ?? [])];
      const punkte = [...new Set([0, b.text.length, ...spannen.flat(), ...treffer.flatMap((n) => [p.treffer[n].start, p.treffer[n].ende])])].sort((x, y) => x - y);
      for (let k = 0; k + 1 < punkte.length; k++) {
        const [von, bis] = [punkte[k], punkte[k + 1]];
        const n = treffer.find((x) => p.treffer[x].start <= von && p.treffer[x].ende >= bis);
        let knoten: Node = document.createTextNode(b.text.slice(von, bis));
        const in_ = (s?: [number, number][]) => s?.some(([x, y]) => x <= von && y >= bis);
        if (in_(b.geloescht)) knoten = el("del", {}, knoten);
        else if (in_(b.ausgeblendet)) knoten = el("span", { class: "ausgeblendet", title: "Ausgeblendeter Text" }, knoten);
        zeile.append(n === undefined ? knoten : el("mark", { "data-treffer": String(n) }, knoten));
      }
      if (!b.text) zeile.append("\u00a0");
      inhalt.append(zeile);
      platzhalter(i);
    }
    this.flaeche.replaceChildren(inhalt);
    this.markenNachfuehren();
  }

  private async pdfZeichnen(): Promise<void> {
    const lauf = ++this.lauf, p = this.p!, nr = this.seite + 1;
    let bild;
    try {
      bild = await seiteZeichnen(this.pdf!, nr, Math.max(280, this.flaeche.clientWidth - 24));
    } catch (e) {
      if (lauf !== this.lauf) return;
      console.error(e);
      this.flaeche.replaceChildren(el("p", { class: "leer" }, `Seite ${nr} kann nicht angezeigt werden.`));
      return;
    }
    if (lauf !== this.lauf) return;
    const { canvas, marken } = bild;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `Seite ${nr} des Dokuments`);
    const blatt = el("div", { class: "blatt" }, canvas);
    const markieren = (attribute: Record<string, string>, stellen: ReturnType<typeof marken>) => {
      for (const m of stellen) {
        const d = el("div", { ...attribute, "aria-hidden": "true" });
        Object.assign(d.style, { left: `${m.links * 100}%`, top: `${m.oben * 100}%`, width: `${m.breite * 100}%`, height: `${m.hoehe * 100}%` });
        blatt.append(d);
      }
    };
    // Zuerst, damit die Treffer darüber liegen: eine Fläche um alle Zeilen der Tabelle
    p.zweifelhaft.forEach((z, i) => {
      const zeilen = z.seite === nr ? marken({}, z.spanne) : [];
      if (!zeilen.length) return;
      const links = Math.min(...zeilen.map((m) => m.links)), oben = Math.min(...zeilen.map((m) => m.oben));
      const breite = Math.max(...zeilen.map((m) => m.links + m.breite)) - links, hoehe = Math.max(...zeilen.map((m) => m.oben + m.hoehe)) - oben;
      markieren({ class: "zweifelmarke", "data-zweifel": String(i) }, [{ links, oben, breite, hoehe }]);
    });
    p.ungeprueft.forEach((l, i) => { if (l.seite === nr) for (const rechteck of l.rechtecke ?? []) markieren({ class: "bildmarke", "data-luecke": String(i) }, marken({ rechteck }, [0, 0])); });
    p.treffer.forEach((t, i) => {
      const b = p.bloecke[t.block];
      if (b?.seite === nr) markieren({ class: "pdfmarke", "data-treffer": String(i) }, marken(b, [t.start, t.ende]));
    });
    this.flaeche.replaceChildren(blatt);
    this.markenNachfuehren();
  }

  private async bildZeigen(datei: Blob): Promise<void> {
    const lauf = this.lauf;
    try {
      const b = await createImageBitmap(datei);
      if (lauf !== this.lauf) return b.close();
      const f = Math.min(1, 1200 / Math.max(b.width, b.height));
      const canvas = el("canvas", { role: "img", "aria-label": "Das geprüfte Bild" });
      canvas.width = Math.max(1, Math.round(b.width * f));
      canvas.height = Math.max(1, Math.round(b.height * f));
      canvas.getContext("2d")!.drawImage(b, 0, 0, canvas.width, canvas.height);
      b.close();
      this.flaeche.replaceChildren(el("div", { class: "blatt" }, canvas));
    } catch {
      if (lauf === this.lauf) this.flaeche.replaceChildren(el("p", { class: "leer" }, "Dieses Bild kann der Browser nicht anzeigen. Die Metadaten wurden trotzdem gelesen."));
    }
  }
}
