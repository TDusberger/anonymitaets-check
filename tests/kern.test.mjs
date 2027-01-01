// Leselogik, Erkennung, Zusammenfassung und Export ohne Browser.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { einordnen, erkennen, fundstelle } from "../src/erkennung.ts";
import { alsCsv, alsText } from "../src/export.ts";
import { formatErkennen } from "../src/format/erkennen.ts";
import { textDekodieren, trennzeichen } from "../src/format/text.ts";
import { lesen, pruefen as pruefenMit } from "../src/pruefen.ts";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { breitenMesser, glyphenbreiten, paareLesen, stelleZuRechtecken, textebeneBauen, trennen } from "pdf-textaufbereitung";
import { bilderFinden } from "../src/format/pdfbilder.ts";
import { ARTEN, arten, GRUENDE, grundText, inhaltUngeprueft, NICHTS, reihenfolge, STUFEN, stufenRang, zusammenfassung, ZWEIFEL_WARNUNG } from "../src/texte.ts";
import { ERSETZ_TYPEN, SICHERHEITEN } from "personendaten-erkennung";
import { FIX, gruppe, PROJEKT } from "./hilfen.mjs";
import { gruppieren } from "../src/liste.ts";
import { inhaltVon } from "../src/modell.ts";
import { allgemein, FAELLE, istTabelle, wieErwartet } from "./rueckmeldung.mjs";
import { MEHRZEILIG, TJ_ZEILEN, tjSpalten, wordAusText } from "./testdateien.mjs";

// Wo nichts anderes steht, im Kontext Medizin geprüft (dort sind PATIENT und PERSON unterscheidbar)
const pruefen = (inhalt, name, kontext = "medizin") => pruefenMit(inhalt, name, kontext);
/** Wie in src/format/pdf.ts */
const bauen = (e) => textebeneBauen(e, e.glyphen, { zellenZusammenfassen: true });
const utf8 = (t) => new TextEncoder().encode(t);
const bytes = (n) => new Uint8Array(readFileSync(join(FIX, n)));
const laden = (n) => { const b = bytes(n); return pruefen(lesen(formatErkennen(n, b.subarray(0, 1024)), n, b), n); };
const luecken = (p) => p.ungeprueft.map((l) => `${l.ort}: ${inhaltUngeprueft(l)}`).join(" | ");
const fehlertext = (f) => { try { f(); return ""; } catch (e) { return e.constructor.name === "Lesefehler" ? e.message : `UNERWARTET ${e.stack}`; } };

export async function ausfuehren() {
  const g = gruppe("Kern: Lesen, Erkennen, Export (Node)");
  const hat = (p, art, text, ort, mehr = {}) => {
    const t = p.treffer.find((x) => x.art === art && x.text === text && x.ort === ort);
    g.pruefe(`${ARTEN[art]} „${text}“ in „${ort}“`, !!t && Object.entries(mehr).every(([k, v]) => t[k] === v));
  };

  g.abschnitt("Text");
  for (const n of ["brief.txt", "windows1252.txt"]) {
    const p = await laden(n);
    g.pruefe(`${n}: Zeichensatz erkannt`, p.format.includes(n === "brief.txt" ? "UTF-8" : "Windows-1252"), p.format);
    hat(p, "PATIENT", "Ludwig Brandstätter", "Zeile 3");
    hat(p, "GEBURTSDATUM", "14.03.1958", "Zeile 3");
    hat(p, "IBAN", "DE89 3704 0044 0532 0130 00", "Zeile 5");
    g.pruefe(`${n}: Umlaute richtig`, p.bloecke.some((b) => b.text.includes("Größe")));
    g.pruefe(`${n}: Position passt zum Text`, p.treffer.every((t) => p.bloecke[t.block].text.slice(t.start, t.ende) === t.text));
  }
  g.pruefe("UTF-16 mit Kennung", textDekodieren(new Uint8Array(Buffer.from("\uFEFFÄrztin", "utf16le"))).text.includes("Ärztin"));
  const nfd = await pruefen(lesen("text", "mac.txt", new TextEncoder().encode("Bericht über Herrn Ludwig Brandstätter".normalize("NFD"))), "mac.txt");
  hat(nfd, "PATIENT", "Ludwig Brandstätter".normalize("NFC"), "Zeile 1");
  hat(await laden("notiz.md"), "PATIENT", "Konrad Ulmenhof", "Zeile 3");

  g.abschnitt("CSV");
  const csv = await laden("personen.csv");
  hat(csv, "TELEFON", "030 23125123", "Zeile 2, Spalte 3 (Telefon)");
  hat(csv, "PATIENT", "Brandstätter, Ludwig", "Zeile 2, Spalte 1 (Name)");
  hat(csv, "GEBURTSDATUM", "02.11.1971", "Zeile 4, Spalte 2 (Geburtsdatum)"); // Zeile 2 enthält einen Umbruch in Anführungszeichen
  hat(csv, "EMAIL", "henrike.seefeld@example.org", "Zeile 4, Spalte 4 (E-Mail)"); // hinter einer leeren Zelle
  g.pruefe("Trennzeichen: Semikolon, Komma, Tabulator", trennzeichen('a;b\n"x,y,z,w";c') === ";" && trennzeichen("a,b\nc,d") === "," && trennzeichen("a\tb") === "\t");

  g.abschnitt("Word");
  const w = await laden("vollstaendig.docx");
  hat(w, "PATIENT", "Ludwig Brandstätter", "Absatz 1");
  hat(w, "PATIENT", "Henrike Seefeld", "Tabelle 1, Zeile 2, Spalte 1");
  hat(w, "TELEFON", "030 23125457", "Tabelle 1, Zeile 3, Spalte 3"); // Zelle davor ist leer
  hat(w, "FALLNUMMER", "4711882", "Kopfzeile");
  hat(w, "IBAN", "DE89 3704 0044 0532 0130 00", "Fußzeile");
  hat(w, "TELEFON", "030 23125789", "Kommentar 1");
  hat(w, "EMAIL", "klara.birkenfeld@example.org", "Fußnote 1");
  hat(w, "PATIENT", "Mathilde Hasenbein", "Absatz 2, gelöschter Text", { geloescht: true });
  hat(w, "EMAIL", "konrad.ulmenhof@example.org", "Absatz 4", { ausgeblendet: true });
  hat(w, "EMAIL", "sekretariat.birke@example.org", "Linkziel 1");
  hat(w, "PATIENT", "Klara Birkenfeld", "Beschreibungstext Bild 1");
  g.pruefe("Textfeld nur einmal gelesen", w.treffer.filter((t) => t.text === "0171 3920012").length === 1);
  g.pruefe("Gelöschtes steht nicht im aktuellen Text", w.bloecke.filter((b) => !b.geloescht).every((b) => !b.text.includes("Hasenbein")));
  g.pruefe("Hinweis auf gelöschten Text", w.hinweise.some((h) => h.includes("gelöschten Text")));
  g.pruefe("Bild ohne Fundstelle gemeldet", luecken(w) === "Ohne feste Stelle: 1 Bild – Inhalt wird nicht geprüft", luecken(w));

  g.abschnitt("Nicht geprüft (Word)");
  const u = await laden("ungeprueft.docx");
  const SOLL = ["Anfang des Dokuments: 1 Bild", "Absatz 1: 2 Bilder", "nach Absatz 1: 1 SmartArt-Grafik", "Tabelle 1, Zeile 2, Spalte 2: 1 Bild", "nach Tabelle 1: 1 gelöschtes Bild (noch enthalten), 2 Diagramme, 1 eingefügtes Teildokument, 1 eingebettetes Objekt", "Kopfzeile: 1 Bild", "Ohne feste Stelle: 1 Bild, 1 enthaltene Datei"].map((x) => `${x} – Inhalt wird nicht geprüft`);
  g.pruefe("Bilder, SmartArt, Diagramme, Teildokument und Objekt mit Fundstelle, Ersatz- und Vorschaubilder nicht doppelt", luecken(u) === SOLL.join(" | "), luecken(u));
  g.pruefe("Summe steht in der Zusammenfassung", zusammenfassung(u).luecken === "Nicht geprüft: 6 Bilder, 1 gelöschtes Bild (noch enthalten), 1 SmartArt-Grafik, 2 Diagramme, 1 eingefügtes Teildokument, 1 eingebettetes Objekt, 1 enthaltene Datei. Bitte selbst ansehen.", zusammenfassung(u).luecken);

  g.abschnitt("Bilder zählen (PDF)");
  const NR = Object.fromEntries(["save", "restore", "transform", "paintFormXObjectBegin", "paintFormXObjectEnd", "beginAnnotation", "endAnnotation", "paintImageXObject", "paintInlineImageXObject", "paintImageMaskXObject", "paintInlineImageXObjectGroup", "paintImageMaskXObjectGroup", "paintImageXObjectRepeat", "paintImageMaskXObjectRepeat"].map((n, i) => [n, i + 1]));
  const bilder = (...b) => bilderFinden({ fnArray: b.map(([n]) => NR[n]), argsArray: b.map(([, ...a]) => a) }, NR).map((r) => [r.x1, r.y1, r.x2, r.y2].join());
  g.pruefe("verschachtelte Lage", bilder(["save"], ["transform", 2, 0, 0, 2, 10, 10], ["paintFormXObjectBegin", [1, 0, 0, 1, 5, 5], null], ["transform", 50, 0, 0, 40, 0, 0], ["paintImageXObject", "a"], ["paintFormXObjectEnd"], ["restore"]).join() === "20,20,120,100");
  g.pruefe("Wiederholung und Gruppe", bilder(["paintImageXObjectRepeat", "a", 20, 20, [0, 0, 100, 0]]).length === 2 && bilder(["paintInlineImageXObjectGroup", {}, [{ transform: [20, 0, 0, 20, 0, 0] }, { transform: [20, 0, 0, 20, 0, 90] }]]).length === 2);
  g.pruefe("Stempel als Anmerkung", bilder(["beginAnnotation", "1", [0, 0, 50, 50], [50, 0, 0, 50, 100, 100], [1, 0, 0, 1, 0, 0]], ["paintImageXObject", "a"], ["endAnnotation"]).join() === "100,100,150,150");
  const klein = (n) => bilder(["paintImageXObjectRepeat", "a", 5, 5, Array.from({ length: n * 2 }, (_, i) => (i % 2 ? 0 : i * 10))]).length;
  g.pruefe("einzelne winzige Bilder zählen nicht, viele zusammen als eines", klein(3) === 0 && klein(40) === 1);

  g.abschnitt("PDF-Tabellen mit leeren Zellen (Nr. 18 und 19)");
  const elementeVon = async (b) => {
    const auftrag = getDocument({ data: new Uint8Array(b), verbosity: 0, useSystemFonts: true }), d = await auftrag.promise, seiten = [];
    for (let i = 1; i <= d.numPages; i++) {
      const s = await d.getPage(i), inhalt = await s.getTextContent(), e = inhalt.items.filter((x) => "str" in x), befehle = await s.getOperatorList();
      seiten.push(Object.assign(e, { stile: inhalt.styles, glyphen: { breite: breitenMesser(glyphenbreiten(OPS, befehle)), paare: paareLesen(OPS, befehle) } }));
    }
    await auftrag.destroy();
    return seiten;
  };
  const zeigen = (t) => t.replace(/\t/g, "⇥").replace(/\n/g, "⏎");
  const SOLL19 = "Name⇥Station⇥Zimmer⇥Fallnummer⇥Telefon⏎Klara Birkenfeld⇥3⇥12⇥4711882⇥030 23125123⏎⇥⇥⇥4711999⏎⇥4C⏎Ottokar Wiesengrund⇥⇥17⇥4711777⏎⇥⇥⇥⇥030 23125999⏎Henrike Seefeld⇥⇥⇥4711555⏎Konrad Ulmenhof⇥4⇥11⇥4711883⇥030 23125124";
  const grundtext = (e) => trennen(e).map((t) => t.trenner + t.element.str).join(""); // Text ohne Spaltenerkennung
  // Jedes Zeichen genau einmal; geteilte Stücke liegen nebeneinander und ergeben zusammen das Stück von pdf.js
  const ohneLeer = (t) => t.replace(/\s/g, "");
  const stueckeStimmen = (s, e) => s.stuecke.every((x) => s.text.startsWith(x.element.str, x.start)) && s.stuecke.every((x, i) => !i || x.start >= s.stuecke[i - 1].start + s.stuecke[i - 1].element.str.length)
    && s.stuecke.map((x) => ohneLeer(x.element.str)).join("") === trennen(e).map((x) => ohneLeer(x.element.str)).join("");
  const ABSTAENDE = [2, 4, 6, 12].flatMap((a) => [`abstand${a}`, `abstand${a}gedreht`, `tj${a}`, `abstand${a}rechts`]);
  const RUMPF = (t) => t.replace(/^Stationsliste vom 02\.05\.2025⏎|⏎Erstellt von der Stationsleitung\.$/g, "");
  for (const n of ["halbleer", "eng", "rechtsbuendig", "gedreht", "mitText", ...ABSTAENDE]) {
    const [e] = await elementeVon(bytes(`tabellen/${n}.pdf`)), s = bauen(e), t = RUMPF(zeigen(s.text));
    g.pruefe(`${n}: ein Tabulator je Spalte, auch vor leeren Zellen`, n === "mitText" ? t.includes(`⏎${SOLL19}⏎`) && t.split(SOLL19).every((x) => zeigen(grundtext(e)).includes(x)) : t === SOLL19, t === SOLL19 || n === "mitText" ? "" : t);
    g.pruefe(`${n}: jedes Textstück genau einmal, an seiner Stelle`, stueckeStimmen(s, e));
    if (n === "mitText") continue;
    const p = await pruefen({ format: "PDF", bloecke: [{ bereich: "text", ort: "Seite 1", gruppe: "seite1", text: t.replace(/⇥/g, "\t").replace(/⏎/g, "\n"), seite: 1, zeilenZaehlen: true }], meta: [], hinweise: [], ungeprueft: [], zweifelhaft: [] }, "x.pdf");
    const ist = (z) => p.treffer.filter((x) => x.ort === `Seite 1, Zeile ${z}`).map((x) => `${x.art} ${x.text} ${x.sicherheit}`).join("|");
    g.pruefe(`${n}: richtige Art und Sicherheit in jeder halbleeren Zeile`, ist(3) === "FALLNUMMER 4711999 sicher" && ist(4) === "STATION 4C sicher" && ist(5) === "PATIENT Ottokar Wiesengrund sicher|ZIMMER 17 sicher|FALLNUMMER 4711777 sicher" && ist(6) === "TELEFON 030 23125999 sicher" && ist(8) === "PATIENT Konrad Ulmenhof sicher|STATION 4 sicher|ZIMMER 11 sicher|FALLNUMMER 4711883 sicher|TELEFON 030 23125124 sicher", [3, 4, 5, 6, 7, 8].map(ist).join(" / "));
  }
  // Lage: Die geteilten Zellen stehen genau dort, wo tjPdf sie gezeichnet hat (pdf.js liefert „030 23125123“ in zwei Stücken: dann zählt das erste)
  for (const a of [2, 4]) {
    const [e] = await elementeVon(bytes(`tabellen/tj${a}.pdf`)), xs = tjSpalten(TJ_ZEILEN, a), s = bauen(e);
    const falsch = TJ_ZEILEN.flatMap((z, i) => z.flatMap((c, k) => (!c || s.stuecke.some(({ element: x }) => (x.str === c || x.str === c.split(" ")[0]) && Math.abs(x.transform[4] - xs[k]) < 0.1 && Math.abs(x.transform[5] - (750 - 14 * i)) < 0.1 && Math.abs(x.width - 6.6 * x.str.length) < 0.1) ? [] : [c])));
    g.pruefe(`tj${a}: jede Zelle an ihrer gezeichneten Stelle`, !falsch.length && e.some((x) => /Station Zimmer/.test(x.str)), falsch.join());
  }
  const [un] = await elementeVon(bytes("tabellen/abstand2.pdf")), te = [...un.glyphen.paare].find(([k]) => k.endsWith("\nTe"));
  g.pruefe("Unterschneidung „Te“ aus den Zeichenbefehlen gelesen", te && te[1] < -90 && te[1] > -130, te?.[1]);
  // Grenzen: Diese engen Tabellen werden nicht erkannt, der Text bleibt wie bisher
  for (const n of ["fliesstext", "zweispaltig", "brief", "formular", "zweiSpalten", "ohneKopf", "eineZeile", "blocksatz", "zweispaltigBlocksatz", "zweiSpaltenEng", "zweiSpaltenRechts", "wieLeerzeichen", "telefonRechts", "../brief", "../bilder", "../zeichen"]) {
    const alle = await elementeVon(bytes(`tabellen/${n}.pdf`));
    g.pruefe(`${n.replace("../", "")}: keine Tabelle, zeichengleich`, alle.every((e) => bauen(e).text === grundtext(e)) && alle.some((e) => grundtext(e).length > 20));
  }

  const alsInhalt = (text) => ({ format: "PDF", bloecke: [{ bereich: "text", ort: "Seite 1", gruppe: "seite1", text, seite: 1, zeilenZaehlen: true }], meta: [], hinweise: [], ungeprueft: [], zweifelhaft: [] });
  for (const a of [2, 6, 12]) {
    const [e] = await elementeVon(bytes(`tabellen/mehrzeilig${a}.pdf`)), s = bauen(e), i = s.text.indexOf("Yasemin Oberreit");
    g.pruefe(`mehrzeilig${a}: Name über zwei Zeilen zusammengefasst`, zeigen(s.text) === MEHRZEILIG.map((z) => z.join("⇥")).join("⏎").replace("<br>", " "), zeigen(s.text));
    const p = await pruefen(alsInhalt(s.text), "x.pdf"), t = p.treffer.find((x) => x.text === "Yasemin Oberreit");
    g.pruefe(`mehrzeilig${a}: „Yasemin Oberreit“ ist ein Fund, sicher`, t?.art === "PATIENT" && t.sicherheit === "sicher", p.treffer.map((x) => x.text).join());
    const r = stelleZuRechtecken(s, i, i + 16, e.stile, e.glyphen.breite);
    g.pruefe(`mehrzeilig${a}: ein Rechteck je Seitenzeile`, r.length === 2 && r[0].y1 > r[1].y1 && r.every((x) => x.x2 - x.x1 < 60), JSON.stringify(r));
  }
  {
    // Nummern auf halber Höhe daneben
    const [e] = await elementeVon(bytes("tabellen/mehrzeiligMittig.pdf")), s = bauen(e), p = await pruefen(alsInhalt(s.text), "x.pdf");
    g.pruefe("mehrzeiligMittig: Name zusammengefasst, ein sicherer Fund", zeigen(s.text) === MEHRZEILIG.map((z) => z.join("⇥")).join("⏎").replace("<br>", " ") && p.treffer.some((t) => t.text === "Yasemin Oberreit" && t.sicherheit === "sicher") && !p.treffer.some((t) => t.text === "Yasemin"), zeigen(s.text));
  }

  g.abschnitt("Zweifelhafte Tabellen");
  const mitZweifel = ["wieLeerzeichen", "telefonRechts", "nurZweifel", "ohneKopf", "fortsetzung"], gemeldet = [], gruende = new Set();
  for (const f of readdirSync(join(FIX, "tabellen")).sort()) for (const e of await elementeVon(bytes(`tabellen/${f}`))) {
    const { text, zweifelhafteTabellen: z } = bauen(e);
    if (z.length) gemeldet.push(f.replace(".pdf", ""));
    for (const x of z) gruende.add(x.art);
    const weiter = /ohneKopf|fortsetzung/.test(f);
    if (z.some((x) => x.art !== (weiter ? "fortsetzung" : "kopf"))) gemeldet.push(`falscher Grund in ${f}`);
    if (weiter && z.length) { if (z.length > 1 || z[0].start !== 0 || z[0].ende !== text.trimEnd().length) gemeldet.push(`falsche Stelle in ${f}`); }
    else if (z.length && !(z.length === 1 && text.slice(z[0].start, z[0].ende).startsWith("Name\t") && text.slice(z[0].start, z[0].ende).includes("Ottokar Wiesengrund"))) gemeldet.push(`falsche Stelle in ${f}`);
  }
  g.pruefe("nur die Tabellen, die sich nicht trennen lassen", gemeldet.sort().join() === [...mitZweifel, "nurZweifel"].sort().join(), gemeldet.join());
  g.pruefe("jeder Grund des Pakets ist übersetzt (Deutsch und Englisch), ohne Fachbegriffe", gruende.size === 2 && [...gruende].every((x) => GRUENDE[x]?.de && GRUENDE[x].en) && Object.values(GRUENDE).every((x) => !/tabulator|layout|getrennt|kopf|block/i.test(x.de)), [...gruende].join());
  g.pruefe("unbekannter Grund: allgemeiner Satz", [grundText("etwas Neues"), grundText("constructor"), grundText("etwas Neues", "en")].every((x) => x.length > 20 && !x.includes("Neues")));

  g.abschnitt("Dateiname");
  const dn = await laden("Arztbrief_Ludwig_Brandstätter_030-23125123.txt");
  g.pruefe("Name und Telefon im Dateinamen", dn.treffer.some((t) => /Ludwig_Brandstätter$/.test(t.text) && t.ort === "Dateiname") && dn.treffer.some((t) => t.art === "TELEFON" && t.text === "030-23125123" && t.ort === "Dateiname"), dn.treffer.map((t) => `${t.art} ${t.text}`).join(" | "));
  g.pruefe("nur im Dateinamen: Zusatz zum Text", /Im Text selbst .* nichts gefunden/.test(zusammenfassung(dn).zusatz));
  const brief = bytes("brief.txt"), dn2 = await pruefen(lesen("text", "x", brief), "Kopie Brandstätter.txt");
  g.pruefe("Name aus dem Dokument wird im Dateinamen erkannt", dn2.treffer.some((t) => t.text === "Brandstätter" && t.ort === "Dateiname"));
  g.pruefe("auch bei Bildern", (await pruefen(lesen("jpeg", "x", bytes("ohne-angaben.jpg")), "Foto Frau Henrike Seefeld.jpg")).treffer.some((t) => t.text === "Henrike Seefeld"));
  const NEUTRAL = ["harmlos.txt", "Bericht 2024.docx", "IMG_4711.jpg", "Rechnung-Entwurf_v2.pdf", "Protokoll.final.docx"];
  const falsch = [];
  for (const n of NEUTRAL) falsch.push(...(await pruefen(lesen("text", "x", bytes("harmlos.txt")), n)).treffer.map((t) => `${n}: ${t.art} ${t.text}`));
  g.pruefe("übliche Dateinamen ohne Fehlalarm", !falsch.length, falsch.join());
  const lo = await laden("kopfzeilen.docx");
  g.pruefe("gleiche und leere Kopfzeilen zählen nur einmal", JSON.stringify(lo.treffer.filter((t) => t.art === "FALLNUMMER").map((t) => t.ort)) === '["Kopfzeile","Kopfzeile 2"]', lo.treffer.map((t) => `${t.text} ${t.ort}`).join(" | "));
  g.pruefe("belanglose Eigenschaften zählen nicht (Normal.dotm, Bearbeitungszeit)", !lo.treffer.some((t) => /Vorlage|Bearbeitungszeit/.test(t.ort)) && lo.treffer.some((t) => t.ort.endsWith("Firma")));
  for (const [titel, wert] of [["Autor", "Erika Testautorin"], ["Zuletzt bearbeitet von", "Max Zuletztbearbeiter"], ["Firma", "Kranich Testfirma GmbH"], ["Software", "Textwerk Pro"], ["Erstellt am", "14.03.2024, 15:09"], ["Name in Kommentaren oder Änderungen", "Lisa Revisorin"]]) hat(w, "METADATEN", wert, `Versteckte Angabe: ${titel}`);

  g.abschnitt("Bilder");
  for (const n of ["foto.jpg", "foto.heic"]) {
    const p = await laden(n);
    hat(p, "METADATEN", "52,52000° N, 13,41000° O", "Versteckte Angabe: Aufnahmeort (GPS)");
    hat(p, "METADATEN", "Ilse Linse", "Versteckte Angabe: Urheber (Fotograf)");
    hat(p, "METADATEN", "TestKamera AG · Modell XZ-9", "Versteckte Angabe: Kamera");
    g.pruefe(`${n}: Hinweis, dass der Bildinhalt nicht geprüft wird`, p.hinweise.some((h) => h.includes("nicht geprüft")));
  }
  hat(await laden("foto.png"), "METADATEN", "Ilse Linse", "Versteckte Angabe: Autor");

  g.abschnitt("Große Datei");
  const beginn = performance.now(), gross = await laden("gross.txt"), dauer = Math.round(performance.now() - beginn);
  hat(gross, "GEBURTSDATUM", "03.04.1949", "Zeile 1");
  g.pruefe("Name vom Anfang wird am Ende wiedererkannt", gross.treffer.some((t) => t.text === "Ottokar Wiesengrund" && t.block > 5000));
  g.pruefe("Rufnummern vollständig", gross.treffer.filter((t) => t.art === "TELEFON").length === 30);
  g.pruefe("600 KB unter 20 Sekunden", dauer < 20_000, `${dauer} ms`);
  const meldungen = async (bloecke, bis = Infinity) => { const l = []; return { l, t: await erkennen(bloecke, "allgemein", (a) => l.push(a), () => l.length < bis) }; };
  g.pruefe("bis 2 MB ein Aufruf je Dokument", ((x) => x.length === 1 && x[0] === undefined)((await meldungen(gross.bloecke)).l));
  // Über 2 MB: Sitzung in Stücken. Die Tabelle liegt über der ersten Schnittstelle (1 MB) und darf nicht getrennt werden
  const satz = "Der Verlauf ist unauffällig, die Werte sind stabil und der Plan wird fortgeschrieben.\n", zeilen = 2000;
  const mitTabelle = "Protokoll für Herrn Ottokar Wiesengrund.\n" + satz.repeat(Math.floor(990_000 / satz.length)) + "\nName\tStation\tFallnummer\n"
    + Array.from({ length: zeilen }, (_, i) => `Klara Birkenfeld\t${(i % 9) + 1}\t${4711000 + i}\n`).join("") + "\n" + satz.repeat(13_000) + "Zum Schluss hat Wiesengrund alles gelesen.\n";
  const lange = lesen("text", "lang.txt", utf8(mitTabelle)), sitz = await meldungen(lange.bloecke);
  g.pruefe("über 2 MB: Stücke mit Fortschritt", mitTabelle.length > 2_000_000 && sitz.l.length > 1 && sitz.l[0] === 0 && sitz.l.at(-1) < 1, sitz.l.join());
  g.pruefe("Tabelle über der Schnittstelle bleibt ganz", sitz.t.filter((t) => t.art === "FALLNUMMER").length === zeilen, sitz.t.filter((t) => t.art === "FALLNUMMER").length);
  g.pruefe("Nachname aus dem ersten Stück wird im letzten erkannt", sitz.t.at(-1).text === "Wiesengrund" && sitz.t.at(-1).art === "PERSON");
  g.pruefe("Abbrechen zwischen zwei Stücken", (await meldungen(lange.bloecke, 2)).t === null);
  const csvLang = lesen("text", "lang.csv", utf8("Name;Fallnummer;Bemerkung\n" + Array.from({ length: 2200 }, (_, i) => `Klara Birkenfeld;${4711000 + i};${"ohne Befund ".repeat(80)}\n`).join(""))), cl = await meldungen(csvLang.bloecke);
  g.pruefe("CSV über 2 MB wird nie geteilt", cl.l.length === 1 && cl.t.filter((t) => t.art === "FALLNUMMER").length === 2200, cl.l.length);
  const lang = lesen("text", "lang.txt", new TextEncoder().encode("Wort ".repeat(10_000) + "Telefon: 030 23125123"));
  g.pruefe("Überlange Zeile wird geteilt", lang.bloecke.length === 3 && fundstelle(lang.bloecke[1], 0) === "Zeile 1 (Teil 2)");

  g.abschnitt("Fehlerfälle");
  const kopf = (n) => bytes(n).subarray(0, 1024);
  g.pruefe("leere Datei", fehlertext(() => formatErkennen("leer.txt", kopf("leer.txt"))) === "Die Datei ist leer.");
  g.pruefe("beschädigtes Word-Dokument", /beschädigt/.test(fehlertext(() => lesen("word", "x.docx", bytes("beschaedigt.docx")))));
  g.pruefe("abgeschnittenes JPEG", /unvollständig|beschädigt/.test(fehlertext(() => lesen("jpeg", "x.jpg", bytes("foto.jpg").subarray(0, 60)))));
  const eins = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  g.pruefe("anderes Format nennt die möglichen", /\.docx.*\.heic/.test(fehlertext(() => formatErkennen("a.xlsx", eins))));
  g.pruefe(".doc: in .docx umwandeln", /als \.docx speichern/.test(fehlertext(() => formatErkennen("a.doc", eins))));
  g.pruefe("falscher Inhalt trotz .pdf", /keine echte \.pdf/.test(fehlertext(() => formatErkennen("a.pdf", eins))));
  g.pruefe("Binärdatei als .txt", /keinen lesbaren Text/.test(fehlertext(() => lesen("text", "a.txt", new Uint8Array([65, 0, 1, 2])))));
  // Beliebig verstümmelte Dateien: nur verständliche Meldungen, kein Absturz
  let abstuerze = 0;
  for (const [n, f] of [["vollstaendig.docx", "word"], ["foto.jpg", "jpeg"], ["foto.png", "png"], ["foto.heic", "heic"]]) {
    const b = bytes(n);
    for (let i = 1; i < 40; i++) {
      const k = b.slice(0, i % 2 ? b.length : Math.floor((b.length * i) / 40));
      for (let j = 0; j < 8; j++) k[(i * 7919 + j * 104729) % k.length] ^= 0x5a;
      if (fehlertext(() => lesen(f, n, k)).startsWith("UNERWARTET")) abstuerze++;
    }
  }
  g.pruefe("156 verstümmelte Dateien ohne Absturz", abstuerze === 0, abstuerze ? `${abstuerze} Abstürze` : "");

  g.abschnitt("Typen des Pakets");
  const ohne = ERSETZ_TYPEN.filter((t) => !ARTEN[t]?.trim()), fremd = Object.keys(ARTEN).filter((t) => t !== "METADATEN" && !ERSETZ_TYPEN.includes(t));
  g.pruefe("jeder Typ hat eine Bezeichnung", ERSETZ_TYPEN.length > 30 && !ohne.length, ohne.join());
  g.pruefe("keine Bezeichnung ohne Typ, keine doppelt", !fremd.length && new Set(Object.values(ARTEN)).size === Object.keys(ARTEN).length, fremd.join());
  g.pruefe("Bezeichnungen der Nummern", ARTEN.KONTONUMMER === "Kontonummer oder BLZ" && ARTEN.ADRESSE === "Straße, Postfach" && ARTEN.VORGANGSNUMMER === "Vorgangs-, Kunden- oder Rechnungsnummer");

  g.abschnitt("Sicherheit");
  g.pruefe("jede Stufe des Pakets hat eine Erklärung, sicher vor unsicher", Object.keys(STUFEN).join() === SICHERHEITEN.join() && Object.keys(STUFEN).join() === "sicher,wahrscheinlich,unsicher");
  g.pruefe("jeder Treffer im Dokument hat eine Stufe, Metadaten keine", w.treffer.every((t) => (t.block < 0 ? t.sicherheit === undefined : SICHERHEITEN.includes(t.sicherheit))));
  const st = await pruefen(lesen("text", "s.txt", utf8("Unser Mieter Ottokar Wiesengrund zahlt.\nVertreten durch Petra Schmidt.\nName: Konrad Ulmenhof")), "s.txt", "allgemein");
  const [grp] = gruppieren(st.treffer, "allgemein"), folge = grp.werte.map((x) => x[0].sicherheit);
  g.pruefe("in der Gruppe sicher vor unsicher", grp.art === "PERSON" && folge.length === 3 && folge[0] === "sicher" && folge[2] === "unsicher" && folge.every((x, i) => !i || stufenRang(folge[i - 1]) <= stufenRang(x)), folge.join());
  const nu = st.treffer.filter((t) => t.sicherheit === "unsicher").length;
  g.pruefe("Zusammenfassung nennt die Zahl", nu > 0 && zusammenfassung(st).unsicher === `Davon ${nu} unsicher – bitte besonders prüfen.` && zusammenfassung({ ...st, treffer: st.treffer.filter((t) => t.sicherheit !== "unsicher") }).unsicher === "");
  const sl = { datei: "s.txt", datum: new Date(2026, 11, 28), pruefung: st, abgehakt: new Set() }, sc = alsCsv(sl), sx = alsText(sl);
  g.pruefe("Export mit Stufe, sicher vor unsicher", /"Person";"Konrad Ulmenhof";"Zeile 3";"sicher";""/.test(sc) && sc.indexOf("Konrad") < sc.indexOf("Ottokar") && sx.includes("- Ottokar Wiesengrund | Zeile 1 | unsicher") && sx.includes(zusammenfassung(st).unsicher));

  g.abschnitt("Kontext");
  const brief2 = await pruefen(lesen("text", "b.txt", bytes("brief.txt")), "b.txt", "allgemein");
  hat(brief2, "PERSON", "Ludwig Brandstätter", "Zeile 3");
  const wieder = await pruefen(inhaltVon(brief2), "b.txt", "medizin");
  hat(wieder, "PATIENT", "Ludwig Brandstätter", "Zeile 3");
  g.pruefe("erneute Prüfung: Dateiname nicht doppelt, Kontext vermerkt", wieder.bloecke.length === brief2.bloecke.length && wieder.kontext === "medizin" && brief2.kontext === "allgemein");
  g.pruefe("Bezeichnungen", arten("allgemein").PERSON === "Person" && arten("medizin").PATIENT === "Person (Patient, Betroffene)" && alsText({ ...sl, pruefung: brief2 }).includes("\r\nPerson (") && reihenfolge("allgemein")[0] === "PERSON" && reihenfolge("medizin")[0] === "PATIENT");
  g.pruefe("in beiden Kontexten jede Art einmal und eindeutig benannt", ["allgemein", "medizin"].every((k) => new Set(reihenfolge(k)).size === ERSETZ_TYPEN.length + 1 && new Set(Object.values(arten(k))).size === ERSETZ_TYPEN.length + 1));

  g.abschnitt("Fälle aus ERKENNUNG-RUECKMELDUNG.md");
  for (const [nr, text, soll] of FAELLE) {
    const roh = new TextEncoder().encode(text), falsch = [];
    for (const [f, n, b] of [["text", "x.txt", roh], ...(istTabelle(text) ? [["text", "x.csv", roh]] : []), ["word", "x.docx", wordAusText(text)]]) {
      for (const [k, erwartet] of [["medizin", soll], ["allgemein", allgemein(soll)]]) {
        const ist = (await pruefen(lesen(f, n, b), n, k)).treffer.filter((t) => t.art !== "METADATEN").map((t) => `${t.art} ${t.text} ${t.sicherheit}`);
        if (!wieErwartet(ist, erwartet)) falsch.push(`${n} (${k}): ${ist.join(" | ") || "nichts"}`);
      }
    }
    g.pruefe(`Nr. ${nr}: ${text.replace(/\t/g, "⇥").replace(/\n/g, "⏎")}`, !falsch.length, falsch.join("; "));
  }
  for (const [n, b, ort] of [["x.csv", new TextEncoder().encode(FAELLE.find(([nr]) => nr === 11)[1]), "Zeile 2, Spalte 3 (Zimmer)"], ["x.docx", wordAusText(FAELLE.find(([nr]) => nr === 11)[1]), "Tabelle 1, Zeile 2, Spalte 3"]]) {
    const p = await pruefen(lesen(n.endsWith("csv") ? "text" : "word", n, b), n);
    hat(p, "ZIMMER", "12", ort);
  }

  // Nr. 18: Zeile mit nur einer gefüllten Zelle
  const nr18 = "Name\tStation\tFallnummer\nKlara Birkenfeld\t3\t4711882\n\t4\t\nKonrad Ulmenhof\t5\t4711883";
  const soll18 = "PATIENT Klara Birkenfeld|STATION 3|FALLNUMMER 4711882|STATION 4|PATIENT Konrad Ulmenhof|STATION 5|FALLNUMMER 4711883";
  for (const [f, n, b, ort] of [["text", "x.csv", new TextEncoder().encode(nr18), "Zeile 4, Spalte 3 (Fallnummer)"], ["text", "x.txt", new TextEncoder().encode(nr18), "Zeile 4"], ["text", "x.md", new TextEncoder().encode(nr18), "Zeile 4"], ["word", "x.docx", wordAusText(nr18), "Tabelle 1, Zeile 4, Spalte 3"]]) {
    const p = await pruefen(lesen(f, n, b), n), ist = p.treffer.map((t) => `${t.art} ${t.text}`).join("|");
    g.pruefe(`Nr. 18 (${n}): Zeile mit einer gefüllten Zelle beendet die Tabelle nicht`, ist === soll18, ist === soll18 ? "" : ist);
    hat(p, "FALLNUMMER", "4711883", ort);
    g.pruefe(`${n}: leere Zellen bleiben leer, kein Platzhalter`, p.bloecke.every((x) => !x.text.includes("–")) && p.bloecke.some((x) => x.text === "\t4\t"));
  }

  // Nr. 19: einziger Wert unter einem Tab-Kopf, ohne Tabulatoren (wie aus PDF)
  const kopf19 = "Name\tStation\tZimmer\tFallnummer\tTelefon\nKlara Birkenfeld\t3\t12\t4711882\t030 23125123\n";
  for (const [wert, art, stufe] of [["4C", "STATION", "unsicher"], ["17", "VORGANGSNUMMER", "unsicher"], ["4711999", "VORGANGSNUMMER", "unsicher"], ["030 23125999", "TELEFON", "unsicher"], ["Ottokar Wiesengrund", "PATIENT", "unsicher"], ["Seefeld", "PATIENT", "unsicher"]]) {
    const p = await pruefen(lesen("text", "x.txt", utf8(`${kopf19}${wert}\nKonrad Ulmenhof\t5\t14\t4711883\t030 23125124`)), "x.txt");
    const [t, ...rest] = p.treffer.filter((x) => x.block === 2);
    g.pruefe(`Nr. 19: „${wert}“ allein in der Zeile wird gemeldet`, t?.text === wert && t.art === art && t.sicherheit === stufe && !rest.length && p.treffer.some((x) => x.art === "FALLNUMMER" && x.text === "4711883"), t && `${t.art}, ${t.sicherheit}`);
  }

  // Nr. 20: Spaltenkopf geht vor „Nummer nach dem Namen“; CSV mit zwei Spalten in Anführungszeichen (Nummer fehlte vor v1.4.1/v1.4.2)
  for (const [z, n] of [[",", "x.csv"], [";", "x.csv"], [",", "x.txt"]]) {
    const p = await pruefen(lesen("text", n, utf8(`"Name"${z}"Fallnummer"\n"Henrike Seefeld"${z}"4711555"\n"Klara Birkenfeld"${z}"4711556"`)), n);
    g.pruefe(`${n}: zwei Spalten in Anführungszeichen mit „${z}“`, p.treffer.map((t) => `${t.art} ${t.text} ${t.sicherheit}`).join("|") === "PATIENT Henrike Seefeld sicher|FALLNUMMER 4711555 sicher|PATIENT Klara Birkenfeld sicher|FALLNUMMER 4711556 sicher");
    hat(p, "FALLNUMMER", "4711556", n === "x.csv" ? "Zeile 3, Spalte 2 (Fallnummer)" : "Zeile 3");
  }
  hat(await pruefen(lesen("text", "x.txt", utf8("Name\tFallnummer\nHenrike Seefeld\t4711555")), "x.txt"), "FALLNUMMER", "4711555", "Zeile 2", { sicherheit: "sicher" });

  // Neu mit v1.5.0: Einrichtungen, Arbeitgeber, Berufe (Liste aus Wikidata), Initialen, Nummern – [Text, Treffer mit Stufe im Kontext Medizin]
  g.abschnitt("Neue Funde ab personendaten-erkennung v1.5.0");
  for (const [text, soll] of [
    ["Sie zog in die Residenz Am Park.", "EINRICHTUNG Residenz Am Park wahrscheinlich"],
    // seit v1.5.2 sicher nur mit Einrichtungswort und bekanntem Eigennamen
    ["Einrichtung: Seniorenheim Lindental", "EINRICHTUNG Seniorenheim Lindental sicher"],
    ["Einrichtung: Wohnstift Sonnenhang", "EINRICHTUNG Wohnstift Sonnenhang wahrscheinlich"],
    ["Die Bewohnerin lebt seit März im Haus Morgenrot.", "EINRICHTUNG Haus Morgenrot wahrscheinlich"],
    ["Er spielt beim TSV Lindental 1899 Handball.", "EINRICHTUNG TSV Lindental 1899 wahrscheinlich"],
    ["Verkäuferin bei Kaufhaus Ulmenhof", "ARBEITGEBER Kaufhaus Ulmenhof wahrscheinlich"],
    ["Sie ist Glasbläserin.", "BERUF Glasbläserin wahrscheinlich"],
    ["Patientin G.H. klagt über Schwindel.", "PATIENT G.H. wahrscheinlich"],
    ["Rückfragen unter App. 4471", "TELEFON 4471 sicher"],
    ["Verlegt auf Station G 3 B", "STATION G 3 B sicher"],
    ["Im Haus der Tochter gibt es keine Treppen.", ""],
    ["Mitte des Monats kommt die Lieferung.", ""],
  ]) {
    const ist = (await pruefen(lesen("text", "x.txt", utf8(text)), "x.txt")).treffer.map((t) => `${t.art} ${t.text} ${t.sicherheit}`).join("|");
    g.pruefe(text, ist === soll, ist === soll ? "" : ist || "nichts");
  }

  const ex = await pruefen(lesen("text", "x.txt", utf8("Einrichtung: Wohnstift Sonnenhang\nVerkäuferin bei Kaufhaus Ulmenhof\nSie ist Glasbläserin.")), "x.txt");
  const exl = { datei: "x.txt", datum: new Date(2026, 11, 30), pruefung: ex, abgehakt: new Set() };
  g.pruefe("Export: Einrichtung, Arbeitgeber, Beruf mit Stufe", ['"Einrichtung";"Wohnstift Sonnenhang";"Zeile 1";"wahrscheinlich"', '"Arbeitgeber";"Kaufhaus Ulmenhof";"Zeile 2";"wahrscheinlich"', '"Beruf";"Glasbläserin";"Zeile 3";"wahrscheinlich"'].every((x) => alsCsv(exl).includes(x)) && ["Wohnstift Sonnenhang", "Kaufhaus Ulmenhof", "Glasbläserin"].every((x) => alsText(exl).includes(x)));

  g.abschnitt("Zusammenfassung");
  const leer = await laden("harmlos.txt");
  // Nachgebaute Prüfung: „M“ = versteckte Angabe, sonst Treffer im Text
  const z = (arten, mitText = true, ungeprueft = [], zweifelhaft = []) => zusammenfassung({ treffer: arten.map((art) => ({ art, block: art === "METADATEN" ? -1 : 0 })), bloecke: mitText ? [{ bereich: "text" }] : [{ bereich: "dateiname" }], ungeprueft, zweifelhaft });
  g.pruefe("null Treffer: vorgegebener Satz", leer.treffer.length === 0 && zusammenfassung(leer).titel === NICHTS && NICHTS === "Die automatische Prüfung hat nichts gefunden. Sie kann Angaben übersehen – bitte trotzdem selbst durchsehen.");
  g.pruefe("Zählung", z(["TELEFON", "TELEFON", "IBAN"]).titel === "3 Hinweise in 2 Arten gefunden" && z(["IBAN"]).titel === "1 Hinweis in 1 Art gefunden");
  g.pruefe("nur Metadaten: Zusatz zum Text", /Im Text selbst .* nichts gefunden\..*selbst durchsehen/.test(z(["METADATEN"]).zusatz) && z(["METADATEN"], false).zusatz === "");
  g.pruefe("null Treffer, aber ein Bild: Bild wird genannt", z([], true, [{ ort: "Seite 1", anzahl: { bild: 1 } }]).luecken === "Nicht geprüft: 1 Bild. Bitte selbst ansehen.");
  const texte = [[], ["METADATEN"], ["IBAN"]].flatMap((a) => [true, false].flatMap((h) => Object.values(z(a, h))));
  g.pruefe("nie „keine personenbezogenen Daten“", texte.every((t) => !/keine\s+(personen|daten|hinweise)|anonym/i.test(t)));

  const zw = { ort: "Seite 1, Zeile 1 bis 8", seite: 1, spanne: [0, 10], grund: Object.keys(GRUENDE)[0] };
  const mitZw = [[], ["METADATEN"], ["IBAN"]].flatMap((a) => [true, false].map((h) => z(a, h, [], [zw])));
  g.pruefe("zweifelhafte Tabelle: immer genannt, nie „nichts gefunden“ oder „keine Hinweise“", mitZw.every((x) => { const t = Object.values(x).join(" "); return t.includes("1 Tabelle konnte nicht sicher gelesen werden.") && !/nichts gefunden|keine? hinweis/i.test(t); }), JSON.stringify(mitZw[0]));
  g.pruefe("mehrere zweifelhafte Tabellen: Mehrzahl", z([], true, [], [zw, zw]).titel.startsWith("2 Tabellen konnten nicht sicher gelesen werden."));

  g.abschnitt("Stufen und Begründung");
  const neue = [{ sicherheit: "sehr-sicher", begruendung: "" }, { sicherheit: undefined, begruendung: undefined }, { sicherheit: "", begruendung: "  " }, { sicherheit: "toString", begruendung: "x" }].map(einordnen);
  g.pruefe("unbekannte oder fehlende Stufe gilt als unsicher, Begründung nie leer", neue.every((x) => x.sicherheit === "unsicher" && x.begruendung.trim()), JSON.stringify(neue));
  g.pruefe("bekannte Stufen und ihre Begründung bleiben", SICHERHEITEN.every((s) => { const x = einordnen({ sicherheit: s, begruendung: "Grund" }); return x.sicherheit === s && x.begruendung === "Grund"; }));
  const pw = (await pruefen(lesen("text", "p.txt", utf8("Das Passwort ist Nordlicht")), "p.txt")).treffer[0];
  g.pruefe("unbestätigtes Passwort: unsicher mit verständlicher Begründung", pw.art === "PASSWORT" && pw.sicherheit === "unsicher" && pw.begruendung === "Ein Wort nach „Passwort ist“ – vielleicht ein Passwort", pw.begruendung);

  g.abschnitt("Export");
  const liste = { datei: "vollstaendig.docx", datum: new Date(2026, 11, 27, 16, 30), pruefung: w, abgehakt: new Set([w.treffer[0]]) };
  const c = alsCsv(liste), t = alsText(liste);
  g.pruefe("CSV: Kennung, Kopfzeile, alle Treffer", c.startsWith('\uFEFF"Datei";"Geprüft am";"Art";"Treffer";"Fundstelle";"Sicherheit";"Bewertung"\r\n') && c.trimEnd().split("\r\n").length === w.treffer.length + 3);
  g.pruefe("CSV: Datei, Datum, Treffer, Fundstelle", c.includes('"vollstaendig.docx";"27.12.2026, 16:30";"Telefon";"030 23125789";"Kommentar 1";"sicher";""'));
  g.pruefe("CSV: Abgehaktes gekennzeichnet", c.includes('"Ludwig Brandstätter";"Absatz 1";"wahrscheinlich";"kein Personenbezug"'));
  const boese = alsCsv({ ...liste, pruefung: { ...w, treffer: [{ ...w.treffer[0], text: '=HYPERLINK("x")' }] } });
  g.pruefe("CSV: keine Formeln, Anführungszeichen verdoppelt", boese.includes(`"'=HYPERLINK(""x"")"`));
  g.pruefe("Text: Datei, Datum, Treffer, Fundstelle", ["vollstaendig.docx", "27.12.2026, 16:30", "- Mathilde Hasenbein | Absatz 2, gelöschter Text"].every((x) => t.includes(x)));
  g.pruefe("beide: nicht Geprüftes mit Fundstelle", c.includes('"Nicht geprüft";"1 Bild";"Ohne feste Stelle";"";""') && t.includes("- Ohne feste Stelle: 1 Bild – Inhalt wird nicht geprüft"));
  const zl = { ...liste, pruefung: { ...w, zweifelhaft: [zw] } }, zc = alsCsv(zl), zt = alsText(zl);
  g.pruefe("beide: zweifelhafte Tabelle vor allen Treffern", zc.split("\r\n")[1].includes(`"Nicht sicher gelesene Tabellen";"${ZWEIFEL_WARNUNG}";"Seite 1, Zeile 1 bis 8"`) && zt.includes(`- Seite 1, Zeile 1 bis 8: ${ZWEIFEL_WARNUNG}`) && zt.indexOf("- Seite 1, Zeile 1 bis 8") < zt.indexOf("- Ludwig"));
  g.pruefe("Kontextwechsel behält zweifelhafte Tabellen", inhaltVon(zl.pruefung).zweifelhaft[0] === zw);
  g.pruefe("beide: Hinweis auf personenbezogene Daten in der Liste", [c, t].every((x) => x.includes("Die Liste enthält selbst personenbezogene Daten.")));
  const konto = await pruefen(lesen("text", "k.txt", new TextEncoder().encode("Konto 532013000, BLZ 37040044\nKundennummer 4711882")), "k.txt");
  const kl = { datei: "k.txt", datum: new Date(2026, 11, 28), pruefung: konto, abgehakt: new Set() };
  g.pruefe("beide: Kontonummer und Vorgangs-, Kunden- oder Rechnungsnummer benannt", ['"Kontonummer oder BLZ";"532013000";"Zeile 1"', '"Vorgangs-, Kunden- oder Rechnungsnummer";"4711882";"Zeile 2"'].every((x) => alsCsv(kl).includes(x)) && ["Kontonummer oder BLZ (2)", "Vorgangs-, Kunden- oder Rechnungsnummer (1)"].every((x) => alsText(kl).includes(x)));
  return g;
}
