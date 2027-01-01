// Trefferliste: nach Art gruppiert, gleiche Werte zusammengefasst, einzeln abhakbar.
import type { Sicherheit } from "personendaten-erkennung";
import { el } from "./dom.ts";
import type { Art, Block, Kontext, Luecke, Treffer, Zweifel } from "./modell.ts";
import { arten, grundText, inhaltUngeprueft, KEIN_BEZUG, lueckenZahl, reihenfolge, STUFEN, stufenRang, UNGEPRUEFT, ZWEIFEL, ZWEIFEL_WARNUNG } from "./texte.ts";

/** So viele Werte je Art bzw. Stellen je Wert zeigt die Liste auf einmal; der Rest folgt auf Knopfdruck. */
const PORTION = 50;
/** Zeichen Umgebung links und rechts des Treffers. */
const UMGEBUNG = 45;

/** Gruppen, nach denen gefiltert wird: Arten und „Nicht geprüft“. */
export type Gruppe = Art | "UNGEPRUEFT";

export interface Filter { arten: Set<Gruppe>; stufen: Set<Sicherheit> }

export interface Umgebung {
  kontext: Kontext;
  bloecke: Block[];
  abgehakt: Set<Treffer>;
  /** Springt in der Vorschau zur Stelle. */
  zeigen: (t: Treffer | Luecke | Zweifel) => void;
  /** Nach dem Abhaken. */
  geaendert: () => void;
}

const wertSchluessel = (t: Treffer) => t.text.toLowerCase().replace(/[\s_]+/g, " ").trim();

/** Sicherste Stufe unter den Stellen eines Werts. */
const besteStufe = (stellen: Treffer[]) => stellen.reduce((a, b) => (stufenRang(b.sicherheit) < stufenRang(a.sicherheit) ? b : a)).sicherheit;

/** Treffer nach Art (Reihenfolge der Anzeige) und darin nach gleichem Wert, sichere Werte vor unsicheren. */
export function gruppieren(treffer: Treffer[], kontext: Kontext): { art: Art; anzahl: number; werte: Treffer[][] }[] {
  const jeArt = new Map<Art, Map<string, Treffer[]>>();
  for (const t of treffer) {
    const werte = jeArt.get(t.art) ?? new Map<string, Treffer[]>();
    jeArt.set(t.art, werte);
    // Metadaten: „Autor“ und „Zuletzt bearbeitet von“ bleiben auch bei gleichem Wert getrennt
    const k = t.art === "METADATEN" ? `${t.ort}\n${t.text}` : wertSchluessel(t);
    const liste = werte.get(k);
    if (liste) liste.push(t);
    else werte.set(k, [t]);
  }
  return reihenfolge(kontext).filter((a) => jeArt.has(a)).map((art) => {
    const werte = [...jeArt.get(art)!.values()].map((w) => ({ w, rang: stufenRang(besteStufe(w)) })).sort((a, b) => a.rang - b.rang).map((x) => x.w);
    return { art, werte, anzahl: werte.reduce((s, w) => s + w.length, 0) };
  });
}

function ausschnitt(b: Block, t: Treffer): HTMLElement {
  let von = Math.max(0, t.start - UMGEBUNG), bis = Math.min(b.text.length, t.ende + UMGEBUNG);
  // An Wortgrenzen kürzen
  if (von > 0) { const l = b.text.slice(von, t.start).search(/\s/); if (l >= 0) von += l + 1; }
  if (bis < b.text.length) { const l = b.text.slice(t.ende, bis).lastIndexOf(" "); if (l > 0) bis = t.ende + l; }
  const glatt = (s: string) => s.replace(/\s+/g, " ");
  return el("span", { class: "ausschnitt" }, von > 0 ? "… " : "", glatt(b.text.slice(von, t.start)), el("mark", {}, glatt(b.text.slice(t.start, t.ende))), glatt(b.text.slice(t.ende, bis)), bis < b.text.length ? " …" : "");
}

/** Etikett „unsicher“ usw.; versteckte Angaben haben keine Stufe. */
const stufe = (s?: Sicherheit) => (s ? el("span", { class: `stufe stufe--${s}`, title: `${s}: ${STUFEN[s]}` }, el("span", { class: "unsichtbar" }, "Sicherheit: "), s) : null);
const wertzeile = (s: Sicherheit | undefined, ...inhalt: (Node | string)[]) => el("span", { class: "wertzeile" }, el("span", { class: "werttext" }, ...inhalt), stufe(s));

/** Bei Unsicherem steht die Begründung sichtbar da, sonst nur in der Kurzinfo. */
const grund = (t: Treffer) => (t.sicherheit === "unsicher" ? el("span", { class: "zusatz" }, t.begruendung) : null);

const marken = (t: Treffer) => [
  t.geloescht ? el("span", { class: "marke marke--geloescht" }, "gelöschter Text") : null,
  t.ausgeblendet ? el("span", { class: "marke marke--geloescht" }, "ausgeblendeter Text") : null,
];

/** Kästchen „kein Personenbezug“ für eine oder mehrere Stellen. */
function haken(u: Umgebung, stellen: Treffer[], beschriftung: string): { feld: HTMLElement; stand: () => void } {
  const kasten = el("input", { type: "checkbox", "aria-label": beschriftung });
  const stand = () => {
    const n = stellen.filter((t) => u.abgehakt.has(t)).length;
    kasten.checked = n === stellen.length;
    kasten.indeterminate = n > 0 && n < stellen.length;
  };
  kasten.addEventListener("change", () => {
    for (const t of stellen) if (kasten.checked) u.abgehakt.add(t); else u.abgehakt.delete(t);
    u.geaendert();
  });
  stand();
  return { feld: el("label", { class: "haken" }, kasten, el("span", { "aria-hidden": "true" }, KEIN_BEZUG)), stand };
}

/** Zeigt Kinder in Portionen mit Knopf „Weitere anzeigen“. */
function portionsweise<T>(ziel: HTMLElement, alle: T[], bauen: (x: T) => HTMLElement, was: string): void {
  let n = 0;
  const mehr = () => {
    const erstes = n;
    for (const x of alle.slice(n, n + PORTION)) ziel.append(bauen(x));
    n += PORTION;
    ziel.querySelector(":scope > .mehr")?.remove();
    if (n < alle.length) ziel.append(el("li", { class: "mehr" }, el("button", { type: "button", class: "knopf klein", onclick: mehr }, `Weitere ${was} anzeigen (noch ${alle.length - n})`)));
    if (erstes) (ziel.children[erstes]?.querySelector("button") as HTMLElement | null)?.focus();
  };
  mehr();
}

function stelleBauen(u: Umgebung, t: Treffer, staende: (() => void)[]): HTMLElement {
  const h = haken(u, [t], `${KEIN_BEZUG}: ${t.text}, ${t.ort}`);
  const li = el("li", { class: "stelle" },
    el("button", { type: "button", class: "sprung", onclick: () => u.zeigen(t), title: t.begruendung }, el("span", { class: "ort" }, t.ort, " ", stufe(t.sicherheit), ...marken(t)), ausschnitt(u.bloecke[t.block], t), grund(t)), h.feld);
  staende.push(() => { h.stand(); li.classList.toggle("erledigt", u.abgehakt.has(t)); });
  return li;
}

function wertBauen(u: Umgebung, stellen: Treffer[], staende: (() => void)[]): HTMLElement {
  const [t] = stellen;
  const li = el("li", { class: "wert" });
  staende.push(() => li.classList.toggle("erledigt", stellen.every((x) => u.abgehakt.has(x))));
  if (t.block < 0) {
    const h = haken(u, stellen, `${KEIN_BEZUG}: ${t.ort.replace(/^.*?: /, "")} ${t.text}`);
    staende.push(h.stand);
    li.append(el("div", { class: "angabe" }, el("span", { class: "ort" }, t.ort.replace(/^.*?: /, "")), el("span", { class: "werttext" }, t.text), t.begruendung ? el("span", { class: "zusatz" }, t.begruendung) : null), h.feld);
    return li;
  }
  if (stellen.length === 1) {
    const h = haken(u, stellen, `${KEIN_BEZUG}: ${t.text}, ${t.ort}`);
    staende.push(h.stand);
    li.append(el("button", { type: "button", class: "sprung", onclick: () => u.zeigen(t), title: t.begruendung },
      wertzeile(t.sicherheit, t.text), el("span", { class: "ort" }, t.ort, ...marken(t)), ausschnitt(u.bloecke[t.block], t), grund(t)), h.feld);
    return li;
  }
  const h = haken(u, stellen, `${KEIN_BEZUG}: ${t.text}, alle ${stellen.length} Stellen`);
  staende.push(h.stand);
  const unter = el("ul", { class: "stellen", hidden: true });
  const knopf = el("button", { type: "button", class: "sprung", "aria-expanded": "false" },
    wertzeile(besteStufe(stellen), t.text, " ", el("span", { class: "anzahl" }, `${stellen.length}×`)),
    el("span", { class: "ort" }, `zuerst: ${t.ort}`, ...(stellen.some((x) => x.geloescht) ? marken({ ...t, geloescht: true, ausgeblendet: false }) : [])));
  knopf.addEventListener("click", () => {
    const auf = unter.hidden;
    if (auf && !unter.childElementCount) {
      portionsweise(unter, stellen, (x) => { const s = stelleBauen(u, x, staende); staende.at(-1)!(); return s; }, "Stellen");
    }
    unter.hidden = !auf;
    knopf.setAttribute("aria-expanded", String(auf));
  });
  li.append(knopf, h.feld, unter);
  return li;
}

function lueckenBauen(u: Umgebung, luecken: Luecke[]): HTMLElement {
  const ul = el("ul", { class: "werte" });
  portionsweise(ul, luecken, (l) => {
    const inhalt = [el("span", { class: "werttext" }, `${l.ort}: `), inhaltUngeprueft(l)];
    const stelle = l.seite !== undefined || l.nach !== undefined;
    return el("li", {}, stelle ? el("button", { type: "button", class: "sprung sprung--zeile", onclick: () => u.zeigen(l) }, el("span", {}, ...inhalt)) : el("p", { class: "angabe" }, el("span", {}, ...inhalt)));
  }, "Stellen");
  return el("section", { class: "art art--ungeprueft", "aria-labelledby": "art-UNGEPRUEFT" },
    el("h3", { id: "art-UNGEPRUEFT" }, UNGEPRUEFT, " ", el("span", { class: "anzahl" }, String(lueckenZahl(luecken)))),
    el("p", { class: "arthinweis" }, "Auch hier können Namen, Gesichter oder Unterschriften stehen. Bitte selbst ansehen."), ul);
}

/** Zweifelhafte Tabellen: immer ganz oben und von den Filtern unabhängig, denn dort können Hinweise jeder Art fehlen. */
function zweifelBauen(u: Umgebung, zweifelhaft: Zweifel[]): HTMLElement {
  const ul = el("ul", { class: "werte" });
  portionsweise(ul, zweifelhaft, (z) => el("li", {}, el("button", { type: "button", class: "sprung sprung--zeile", onclick: () => u.zeigen(z) },
    el("span", { class: "werttext" }, z.ort), el("span", {}, ZWEIFEL_WARNUNG), el("span", { class: "zusatz" }, grundText(z.grund)))), "Tabellen");
  return el("section", { class: "art art--zweifel", "aria-labelledby": "art-ZWEIFEL" },
    el("h3", { id: "art-ZWEIFEL" }, ZWEIFEL, " ", el("span", { class: "anzahl" }, String(zweifelhaft.length))), ul);
}

/** Baut die Liste neu auf. Rückgabe: Funktion, die Häkchen und Durchstreichungen nachführt. */
export function listeZeigen(ziel: HTMLElement, treffer: Treffer[], luecken: Luecke[], zweifelhaft: Zweifel[], filter: Filter, u: Umgebung): () => void {
  const staende: (() => void)[] = [];
  const { arten: nurArten, stufen } = filter, namen = arten(u.kontext);
  const passend = stufen.size ? treffer.filter((t) => t.sicherheit && stufen.has(t.sicherheit)) : treffer;
  const gruppen: HTMLElement[] = gruppieren(passend, u.kontext).filter((g) => !nurArten.size || nurArten.has(g.art)).map((g) => {
    const id = `art-${g.art}`;
    const ul = el("ul", { class: "werte" });
    portionsweise(ul, g.werte, (w) => {
      const ab = staende.length;
      const li = wertBauen(u, w, staende);
      for (const s of staende.slice(ab)) s();
      return li;
    }, "Werte");
    return el("section", { class: "art", "aria-labelledby": id },
      el("h3", { id }, namen[g.art], " ", el("span", { class: "anzahl" }, String(g.anzahl))),
      g.art === "METADATEN" ? el("p", { class: "arthinweis" }, "Diese Angaben stehen in der Datei, sind beim Lesen aber nicht zu sehen. ",
        el("a", { href: "https://metadaten.dusberger.com", target: "_blank", rel: "noopener" }, "Mit „Metadaten entfernen“ bereinigen"), " (für HEIC-Fotos nicht möglich).") : null,
      ul);
  });
  if (luecken.length && !stufen.size && (!nurArten.size || nurArten.has("UNGEPRUEFT"))) gruppen.push(lueckenBauen(u, luecken));
  if (!gruppen.length && (treffer.length || luecken.length)) gruppen.push(el("p", { class: "leer" }, "Kein Hinweis passt zu beiden Filtern."));
  if (zweifelhaft.length) gruppen.unshift(zweifelBauen(u, zweifelhaft));
  ziel.replaceChildren(...gruppen);
  return () => { for (const s of staende) s(); };
}
