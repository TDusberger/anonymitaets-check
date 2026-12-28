// Leselogik, Erkennung, Zusammenfassung und Export ohne Browser.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { erkennen, fundstelle } from "../src/erkennung.ts";
import { alsCsv, alsText } from "../src/export.ts";
import { formatErkennen } from "../src/format/erkennen.ts";
import { textDekodieren, trennzeichen } from "../src/format/text.ts";
import { lesen, pruefen } from "../src/pruefen.ts";
import { bilderFinden } from "../src/format/pdfbilder.ts";
import { ARTEN, inhaltUngeprueft, NICHTS, zusammenfassung } from "../src/texte.ts";
import { ERSETZ_TYPEN } from "personendaten-erkennung";
import { FIX, gruppe } from "./hilfen.mjs";
import { FAELLE, istTabelle } from "./rueckmeldung.mjs";
import { wordAusText } from "./testdateien.mjs";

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
  const OPS = Object.fromEntries(["save", "restore", "transform", "paintFormXObjectBegin", "paintFormXObjectEnd", "beginAnnotation", "endAnnotation", "paintImageXObject", "paintInlineImageXObject", "paintImageMaskXObject", "paintInlineImageXObjectGroup", "paintImageMaskXObjectGroup", "paintImageXObjectRepeat", "paintImageMaskXObjectRepeat"].map((n, i) => [n, i + 1]));
  const bilder = (...b) => bilderFinden({ fnArray: b.map(([n]) => OPS[n]), argsArray: b.map(([, ...a]) => a) }, OPS).map((r) => [r.x1, r.y1, r.x2, r.y2].join());
  g.pruefe("verschachtelte Lage", bilder(["save"], ["transform", 2, 0, 0, 2, 10, 10], ["paintFormXObjectBegin", [1, 0, 0, 1, 5, 5], null], ["transform", 50, 0, 0, 40, 0, 0], ["paintImageXObject", "a"], ["paintFormXObjectEnd"], ["restore"]).join() === "20,20,120,100");
  g.pruefe("Wiederholung und Gruppe", bilder(["paintImageXObjectRepeat", "a", 20, 20, [0, 0, 100, 0]]).length === 2 && bilder(["paintInlineImageXObjectGroup", {}, [{ transform: [20, 0, 0, 20, 0, 0] }, { transform: [20, 0, 0, 20, 0, 90] }]]).length === 2);
  g.pruefe("Stempel als Anmerkung", bilder(["beginAnnotation", "1", [0, 0, 50, 50], [50, 0, 0, 50, 100, 100], [1, 0, 0, 1, 0, 0]], ["paintImageXObject", "a"], ["endAnnotation"]).join() === "100,100,150,150");
  const klein = (n) => bilder(["paintImageXObjectRepeat", "a", 5, 5, Array.from({ length: n * 2 }, (_, i) => (i % 2 ? 0 : i * 10))]).length;
  g.pruefe("einzelne winzige Bilder zählen nicht, viele zusammen als eines", klein(3) === 0 && klein(40) === 1);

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
  g.pruefe("Rufnummern über alle Stücke", gross.treffer.filter((t) => t.art === "TELEFON").length === 30);
  g.pruefe("600 KB unter 20 Sekunden", dauer < 20_000, `${dauer} ms`);
  let schritte = 0;
  const abbruch = await erkennen(gross.bloecke, () => schritte++, () => schritte < 2);
  g.pruefe("Abbrechen zwischen zwei Stücken", abbruch === null && schritte === 2);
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

  g.abschnitt("Fälle aus ERKENNUNG-RUECKMELDUNG.md");
  for (const [nr, text, soll] of FAELLE) {
    const roh = new TextEncoder().encode(text), falsch = [];
    for (const [f, n, b] of [["text", "x.txt", roh], ...(istTabelle(text) ? [["text", "x.csv", roh]] : []), ["word", "x.docx", wordAusText(text)]]) {
      const ist = (await pruefen(lesen(f, n, b), n)).treffer.filter((t) => t.art !== "METADATEN").map((t) => `${t.art} ${t.text}`);
      if (ist.join("|") !== soll.join("|")) falsch.push(`${n}: ${ist.join(" | ") || "nichts"}`);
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

  g.abschnitt("Zusammenfassung");
  const leer = await laden("harmlos.txt");
  // Nachgebaute Prüfung: „M“ = versteckte Angabe, sonst Treffer im Text
  const z = (arten, mitText = true, ungeprueft = []) => zusammenfassung({ treffer: arten.map((art) => ({ art, block: art === "METADATEN" ? -1 : 0 })), bloecke: mitText ? [{ bereich: "text" }] : [{ bereich: "dateiname" }], ungeprueft });
  g.pruefe("null Treffer: vorgegebener Satz", leer.treffer.length === 0 && zusammenfassung(leer).titel === NICHTS && NICHTS === "Die automatische Prüfung hat nichts gefunden. Sie kann Angaben übersehen – bitte trotzdem selbst durchsehen.");
  g.pruefe("Zählung", z(["TELEFON", "TELEFON", "IBAN"]).titel === "3 Hinweise in 2 Arten gefunden" && z(["IBAN"]).titel === "1 Hinweis in 1 Art gefunden");
  g.pruefe("nur Metadaten: Zusatz zum Text", /Im Text selbst .* nichts gefunden\..*selbst durchsehen/.test(z(["METADATEN"]).zusatz) && z(["METADATEN"], false).zusatz === "");
  g.pruefe("null Treffer, aber ein Bild: Bild wird genannt", z([], true, [{ ort: "Seite 1", anzahl: { bild: 1 } }]).luecken === "Nicht geprüft: 1 Bild. Bitte selbst ansehen.");
  const texte = [[], ["METADATEN"], ["IBAN"]].flatMap((a) => [true, false].flatMap((h) => Object.values(z(a, h))));
  g.pruefe("nie „keine personenbezogenen Daten“", texte.every((t) => !/keine\s+(personen|daten|hinweise)|anonym/i.test(t)));

  g.abschnitt("Export");
  const liste = { datei: "vollstaendig.docx", datum: new Date(2026, 11, 27, 16, 30), pruefung: w, abgehakt: new Set([w.treffer[0]]) };
  const c = alsCsv(liste), t = alsText(liste);
  g.pruefe("CSV: Kennung, Kopfzeile, alle Treffer", c.startsWith('\uFEFF"Datei";"Geprüft am";"Art";"Treffer";"Fundstelle";"Bewertung"\r\n') && c.trimEnd().split("\r\n").length === w.treffer.length + 3);
  g.pruefe("CSV: Datei, Datum, Treffer, Fundstelle", c.includes('"vollstaendig.docx";"27.12.2026, 16:30";"Telefon";"030 23125789";"Kommentar 1";""'));
  g.pruefe("CSV: Abgehaktes gekennzeichnet", c.includes('"Ludwig Brandstätter";"Absatz 1";"kein Personenbezug"'));
  const boese = alsCsv({ ...liste, pruefung: { ...w, treffer: [{ ...w.treffer[0], text: '=HYPERLINK("x")' }] } });
  g.pruefe("CSV: keine Formeln, Anführungszeichen verdoppelt", boese.includes(`"'=HYPERLINK(""x"")"`));
  g.pruefe("Text: Datei, Datum, Treffer, Fundstelle", ["vollstaendig.docx", "27.12.2026, 16:30", "- Mathilde Hasenbein | Absatz 2, gelöschter Text"].every((x) => t.includes(x)));
  g.pruefe("beide: nicht Geprüftes mit Fundstelle", c.includes('"Nicht geprüft";"1 Bild";"Ohne feste Stelle";""') && t.includes("- Ohne feste Stelle: 1 Bild – Inhalt wird nicht geprüft"));
  g.pruefe("beide: Hinweis auf personenbezogene Daten in der Liste", [c, t].every((x) => x.includes("Die Liste enthält selbst personenbezogene Daten.")));
  const konto = await pruefen(lesen("text", "k.txt", new TextEncoder().encode("Konto 532013000, BLZ 37040044\nKundennummer 4711882")), "k.txt");
  const kl = { datei: "k.txt", datum: new Date(2026, 11, 28), pruefung: konto, abgehakt: new Set() };
  g.pruefe("beide: Kontonummer und Vorgangs-, Kunden- oder Rechnungsnummer benannt", ['"Kontonummer oder BLZ";"532013000";"Zeile 1"', '"Vorgangs-, Kunden- oder Rechnungsnummer";"4711882";"Zeile 2"'].every((x) => alsCsv(kl).includes(x)) && ["Kontonummer oder BLZ (2)", "Vorgangs-, Kunden- oder Rechnungsnummer (1)"].every((x) => alsText(kl).includes(x)));
  return g;
}
