// Erzeugt alle Testdateien unter tests/.tmp/testdateien. Alles erfunden und selbst gebaut: Personen, Adressen und
// Nummern gibt es nicht (Rufnummern aus den für Beispiele reservierten Bereichen der Bundesnetzagentur, E-Mail
// unter example.org, IBAN aus der öffentlichen Beispielliste).
// Aufruf: npm run testdateien
import { erzeugen } from "./laufzeit.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync, crc32 } from "node:zlib";
import { strToU8, zipSync } from "fflate";
import { browserStarten, FIX } from "./hilfen.mjs";

const IBAN = "DE89 3704 0044 0532 0130 00";

// ---------- Text ----------
export const BRIEF = `Sehr geehrte Frau Dr. Seefeld,

wir berichten über Herrn Ludwig Brandstätter, geb. 14.03.1958, wohnhaft Lindenweg 12, 68723 Oftersheim.
Telefon: 030 23125123, E-Mail: ludwig.brandstaetter@example.org
Die Rechnung überweisen Sie bitte auf das Konto ${IBAN}.
Herr Brandstätter fühlt sich wohl. Größe und Gewicht sind unverändert, der Verlauf ist günstig.
`;
const HARMLOS = "Die Tabelle zeigt den Verlauf. Wir haben das Ergebnis geprüft und legen es ab.\n";
const CSV = `Name;Geburtsdatum;Telefon;E-Mail;Bemerkung
"Brandstätter, Ludwig";14.03.1958;030 23125123;ludwig.brandstaetter@example.org;"ruft
zurück; eilt"
Henrike Seefeld;02.11.1971;;henrike.seefeld@example.org;
`;

function gross() {
  let s = "Protokoll für Herrn Ottokar Wiesengrund, geb. 03.04.1949.\n";
  for (let i = 0; s.length < 600_000; i++) {
    s += `Eintrag ${i}: Der Verlauf ist unauffällig, die Werte sind stabil und die Tabelle wird fortgeschrieben.\n`;
    if (i % 200 === 0) s += `Rückruf erbeten unter 030 23125${String(100 + (i / 200) % 900).padStart(3, "0")}.\n`;
  }
  return s + "Zum Schluss hat Ottokar Wiesengrund alles gelesen.\n";
}

// ---------- Word ----------
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const lauf = (t, eig = "") => `<w:r>${eig}<w:t xml:space="preserve">${t}</w:t></w:r>`;
const absatz = (...l) => `<w:p>${l.map((x) => (x.startsWith("<") ? x : lauf(x))).join("")}</w:p>`;
const weg = (t) => `<w:del w:id="1" w:author="Lisa Revisorin" w:date="2024-05-02T10:00:00Z"><w:r><w:delText xml:space="preserve">${t}</w:delText></w:r></w:del>`;
const neu = (t) => `<w:ins w:id="2" w:author="Lisa Revisorin" w:date="2024-05-02T10:00:00Z">${lauf(t)}</w:ins>`;
const tabelle = (zeilen) => `<w:tbl><w:tblPr/>${zeilen.map((z) => `<w:tr>${z.map((c) => `<w:tc><w:tcPr/>${absatz(c)}</w:tc>`).join("")}</w:tr>`).join("")}</w:tbl>`;
const RT = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/";
const rels = (l) => `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${l.map(([id, typ, ziel, ext]) => `<Relationship Id="${id}" Type="${typ.startsWith("http") ? typ : RT + typ}" Target="${ziel}"${ext ? ' TargetMode="External"' : ""}/>`).join("")}</Relationships>`;

function word(koerper, zusatz = {}, meta = true) {
  const teile = {
    "[Content_Types].xml": `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    "_rels/.rels": rels([["rId1", "officeDocument", "word/document.xml"], ...(meta ? [["rId2", "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties", "docProps/core.xml"], ["rId3", "extended-properties", "docProps/app.xml"]] : [])]),
    "word/document.xml": `${XML}<w:document ${NS}><w:body>${koerper}<w:sectPr/></w:body></w:document>`,
    ...(meta ? {
      "docProps/core.xml": `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:creator>Erika Testautorin</dc:creator><cp:lastModifiedBy>Max Zuletztbearbeiter</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">2024-03-14T15:09:26Z</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">2024-07-21T08:30:00Z</dcterms:modified></cp:coreProperties>`,
      "docProps/app.xml": `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Textwerk Pro</Application><Company>Kranich Testfirma GmbH</Company></Properties>`,
    } : {}),
    ...zusatz,
  };
  return zipSync(Object.fromEntries(Object.entries(teile).map(([n, s]) => [n, typeof s === "string" ? strToU8(s) : s])));
}

function wordVoll() {
  const teil = (el, inhalt) => `${XML}<w:${el} ${NS}>${inhalt}</w:${el}>`;
  const textfeld = `<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wp:docPr id="1" name="Feld" descr="Foto von Frau Klara Birkenfeld"/><wps:txbx><w:txbxContent>${absatz("Mobil: 0171 3920012")}</w:txbxContent></wps:txbx></w:drawing></mc:Choice><mc:Fallback><w:pict><w:txbxContent>${absatz("Mobil: 0171 3920012")}</w:txbxContent></w:pict></mc:Fallback></mc:AlternateContent></w:r>`;
  return word([
    absatz("Bericht über Herrn Ludwig ", "Brandstätter, geb. 14.03.1958"), // Name über zwei Läufe verteilt
    absatz("Die Unterlagen gingen an ", weg("Frau Mathilde Hasenbein"), neu("die zuständige Stelle"), " zur Prüfung."),
    absatz(textfeld),
    tabelle([["Name", "Geburtsdatum", "Telefon"], ["Henrike Seefeld", "02.11.1971", "030 23125456"], ["Konrad Ulmenhof", "", "030 23125457"]]),
    absatz('<w:r><w:rPr><w:vanish/></w:rPr><w:t>Rückfragen: konrad.ulmenhof@example.org</w:t></w:r>'),
    absatz(`<w:hyperlink r:id="rId20">${lauf("Hier schreiben")}</w:hyperlink>`),
  ].join(""), {
    "word/_rels/document.xml.rels": rels([["rId10", "header", "header1.xml"], ["rId11", "footer", "footer1.xml"], ["rId12", "comments", "comments.xml"], ["rId13", "footnotes", "footnotes.xml"], ["rId20", "hyperlink", "mailto:sekretariat.birke@example.org?subject=Akte", true]]),
    "word/header1.xml": teil("hdr", absatz("Fallnummer: 4711882")),
    "word/footer1.xml": teil("ftr", absatz(`IBAN ${IBAN}`)),
    "word/comments.xml": teil("comments", `<w:comment w:id="0" w:author="Hugo Kommentator" w:initials="HK">${absatz("Bitte Frau Seefeld unter 030 23125789 anrufen.")}</w:comment>`),
    "word/footnotes.xml": teil("footnotes", `<w:footnote w:type="separator" w:id="-1"><w:p/></w:footnote><w:footnote w:id="1">${absatz("Auskunft: klara.birkenfeld@example.org")}</w:footnote>`),
    "word/media/image1.png": png(),
  });
}

/** Vier Kopfzeilen-Teile wie aus LibreOffice: leer, gleich, gleich, anders. Dazu belanglose Eigenschaften. */
function wordKopfzeilen() {
  const kopf = (t) => `${XML}<w:hdr ${NS}>${absatz(t)}</w:hdr>`;
  return word(absatz("Text ohne Angaben."), {
    "word/_rels/document.xml.rels": rels([1, 2, 3, 4].map((n) => [`rId${n}`, "header", `header${n}.xml`])),
    "word/header1.xml": kopf(""), "word/header2.xml": kopf("Fallnummer: 4711882"), "word/header3.xml": kopf("Fallnummer: 4711882"), "word/header4.xml": kopf("Fallnummer: 4711993"),
    "docProps/app.xml": `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Template>Normal.dotm</Template><TotalTime>0</TotalTime><Company>Kranich Testfirma GmbH</Company></Properties>`,
  });
}

/** Alles, was das Werkzeug nicht prüfen kann: Bilder an verschiedenen Stellen, SmartArt, Diagramm, Teildokument, eingebettete Datei. */
function wordUngeprueft() {
  const zeichnung = (inhalt) => `<w:r><w:drawing><wp:inline><wp:docPr id="1" name="x"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData>${inhalt}</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  const bild = (id) => zeichnung(`<pic:pic xmlns:pic="x"><pic:blipFill><a:blip r:embed="${id}"/></pic:blipFill></pic:pic>`);
  return word([
    absatz(bild("rId1")),
    absatz("Befund von Herrn Ludwig Brandstätter.", bild("rId1"), bild("rId2")),
    absatz(zeichnung('<dgm:relIds xmlns:dgm="x" r:dm="rId3" r:lo="rId3" r:qs="rId3" r:cs="rId3"/>')),
    tabelle([["Name", "Foto"], ["Henrike Seefeld", bild("rId2")]]),
    absatz(zeichnung('<c:chart xmlns:c="x" r:id="rId4"/>')),
    absatz(`<w:r><mc:AlternateContent><mc:Choice Requires="cx">${zeichnung('<cx:chart xmlns:cx="x" r:id="rId4"/>')}</mc:Choice><mc:Fallback>${bild("rId5")}</mc:Fallback></mc:AlternateContent></w:r>`),
    absatz('<w:r><w:object><v:shape xmlns:v="x"><v:imagedata r:id="rId6"/></v:shape><o:OLEObject xmlns:o="x" Type="Embed" r:id="rId7"/></w:object></w:r>'),
    absatz(`<w:del w:id="9" w:author="Lisa Revisorin">${bild("rId2")}</w:del>`),
    '<w:altChunk r:id="rId8"/>',
  ].join(""), {
    "word/_rels/document.xml.rels": rels([["rId1", "image", "media/image1.png"], ["rId2", "image", "media/image2.png"], ["rId3", "diagramData", "diagrams/data1.xml"], ["rId4", "chart", "charts/chart1.xml"], ["rId5", "image", "media/ersatz.png"], ["rId6", "image", "media/vorschau.emf"], ["rId7", "package", "embeddings/tabelle.xlsx"], ["rId8", "aFChunk", "teil.docx"], ["rId9", "header", "header1.xml"], ["rId10", "header", "header2.xml"]]),
    "word/_rels/header1.xml.rels": rels([["rId1", "image", "media/logo.png"]]), "word/_rels/header2.xml.rels": rels([["rId1", "image", "media/logo.png"]]),
    "word/header1.xml": `${XML}<w:hdr ${NS}>${absatz(bild("rId1"))}</w:hdr>`, "word/header2.xml": `${XML}<w:hdr ${NS}>${absatz(bild("rId1"))}</w:hdr>`,
    ...Object.fromEntries(["image1.png", "image2.png", "ersatz.png", "vorschau.emf", "logo.png", "aufzaehlung.png"].map((n) => [`word/media/${n}`, png()])),
    "word/embeddings/tabelle.xlsx": "x", "word/embeddings/diagrammdaten.xlsx": "x", "word/teil.docx": "x", "word/diagrams/data1.xml": "<x/>", "word/charts/chart1.xml": "<x/>",
  }, false);
}

/** Viele Treffer für die Ansichtsprüfung. */
function wordViele() {
  const VOR = ["Ludwig", "Henrike", "Konrad", "Klara", "Mathilde", "Ottokar"], NACH = ["Brandstätter", "Seefeld", "Ulmenhof", "Birkenfeld", "Hasenbein", "Wiesengrund"];
  const zeilen = Array.from({ length: 40 }, (_, i) => [`${VOR[i % 6]} ${NACH[(i * 5 + 1) % 6]}`, `${String(i % 27 + 1).padStart(2, "0")}.0${i % 9 + 1}.19${50 + i % 40}`, `030 23125${100 + i}`, `person${i}@example.org`]);
  return word([
    absatz(BRIEF.split("\n")[2]), absatz(BRIEF.split("\n")[3]), absatz(BRIEF.split("\n")[4]),
    absatz("Ansprechpartnerin war ", weg("Frau Mathilde Hasenbein"), neu("die Leitung"), "."),
    tabelle([["Name", "Geburtsdatum", "Telefon", "E-Mail"], ...zeilen]),
    ...Array.from({ length: 12 }, (_, i) => absatz(`Am ${i + 10}.05.2024 rief Herr Brandstätter erneut an und bat um Rückruf unter 030 23125123.`)),
  ].join(""));
}

// ---------- PDF (von Hand geschrieben) ----------
const winansi = (s) => Buffer.from(s.replace(/–/g, "\x96"), "latin1");
/** Seiten für die Spaltenerkennung, von Edge als PDF gedruckt: Name → HTML. */
const KOPF19 = ["Name", "Station", "Zimmer", "Fallnummer", "Telefon"], VOLL19 = [["Klara Birkenfeld", "3", "12", "4711882", "030 23125123"], ["Konrad Ulmenhof", "4", "11", "4711883", "030 23125124"]];
const LEER19 = [["", "", "", "4711999", ""], ["", "4C", "", "", ""], ["Ottokar Wiesengrund", "", "17", "4711777", ""], ["", "", "", "", "030 23125999"], ["Henrike Seefeld", "", "", "4711555", ""]];
const ZWEI = [["Name", "Fallnummer"], ["Klara Birkenfeld", "4711882"], ["", "4711999"], ["Konrad Ulmenhof", "4711883"]];
const OHNE_FUND = [["Name", "Station", "Zimmer", "Fallnummer"], ["Ottokar Wiesengrund", "", "17", "4711777"], ["Ottokar Wiesengrund", "", "18", "4711778"]];
export const MEHRZEILIG = [["Name", "Station", "Zimmer", "Fallnummer"], ["Klara Birkenfeld", "3", "12", "4711882"], ["Yasemin<br>Oberreit", "4", "17", "4711105"], ["Konrad Ulmenhof", "5", "11", "4711883"]];
/** Linker Rand jeder Spalte in tjPdf (Courier 11 pt: jedes Zeichen 6,6 pt breit) */
export const tjSpalten = (zeilen, abstand) => zeilen[0].map((_, s) => zeilen[0].slice(0, s).reduce((x, _k, i) => x + Math.max(...zeilen.map((z) => z[i].length)) * 6.6 + abstand, 57));
export const TJ_ZEILEN = [KOPF19, VOLL19[0], ...LEER19, VOLL19[1]];
/** Jede Tabellenzeile in einem TJ-Befehl, Spaltenlücken als Verschiebung: pdf.js fasst enge Zellen zu einem Textstück zusammen (nach anonymisierer, scripts/teste-enge-spalten.ts). Zeile i hat die Grundlinie 750 − 14 i. */
function tjPdf(zeilen, abstand) {
  const xs = tjSpalten(zeilen, abstand), t = (x, y, s) => `BT /F1 11 Tf ${x.toFixed(2)} ${y} Td [${s}] TJ ET\n`;
  const strom = t(57, 780, "(Stationsliste vom 02.05.2025)") + zeilen.map((z, i) => {
    let ende = null, s = "", start = 0;
    z.forEach((c, k) => {
      if (!c) return;
      if (ende === null) start = xs[k]; else s += ` ${Math.round((-(xs[k] - ende) / 11) * 1000)} `;
      s += `(${c})`;
      ende = xs[k] + c.length * 6.6;
    });
    return t(start, 750 - i * 14, s);
  }).join("") + t(57, 730 - zeilen.length * 14, "(Erstellt von der Stationsleitung.)");
  const objekte = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Count 1 /Kids [3 0 R] >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
    `<< /Length ${Buffer.byteLength(strom, "latin1")} >>\nstream\n${strom}endstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>"];
  let pdf = "%PDF-1.4\n";
  const orte = objekte.map((o, i) => { const ort = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return ort; });
  const xref = pdf.length;
  return Buffer.from(`${pdf}xref\n0 6\n0000000000 65535 f \n${orte.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`, "latin1");
}
export function tabellenseiten() {
  const tab = (zeilen, art = "") => `<table class="${art}">${zeilen.map((z) => `<tr>${z.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table>`;
  const alle = [KOPF19, VOLL19[0], ...LEER19, VOLL19[1]];
  const text = "Der Verlauf ist unauffällig, die Werte sind stabil und der Plan wird fortgeschrieben. Rückfragen beantwortet Frau Petra Schmidt jederzeit gern. ".repeat(8);
  return {
    halbleer: tab(alle), eng: tab(alle, "eng"), rechtsbuendig: tab(alle, "rechts"), gedreht: `<div class="gedreht">${tab(alle)}</div>`,
    mitText: `<p>${text}</p>${tab(alle)}<p>${text}</p>`,
    // Bleiben zeichengleich
    fliesstext: `<p>${text}</p><p style="text-align:justify">${text}</p>`, zweispaltig: `<div style="columns:2">${text}${text}</div>`,
    brief: '<div style="display:flex;justify-content:space-between"><div>Herrn<br>Ludwig Brandstätter<br>Lindenstraße 7<br>10115 Berlin</div><div>Testklinik Nord<br>Tel. 030 23125100<br>Fax 030 23125101<br>Berlin, 02.05.2025</div></div>',
    formular: tab([["Name:", "Klara Birkenfeld", "geb.:", "14.03.1958"], ["Station:", "3", "Zimmer:", "12"], ["Telefon:", "030 23125123", "Fallnummer:", "4711882"]]),
    zweiSpalten: tab(ZWEI),
    ohneKopf: tab([VOLL19[0], LEER19[0], VOLL19[1]]), eineZeile: tab([KOPF19, LEER19[0]]), ...Object.fromEntries([2, 4, 6, 12].flatMap((a) => [
      [`abstand${a}`, tab(alle, `a${a}`)], [`abstand${a}rechts`, tab(alle, `a${a} zahlen`)], [`abstand${a}gedreht`, `<div class="gedreht">${tab(alle, `a${a}`)}</div>`],
    ])),
    blocksatz: `<p style="text-align:justify;width:260pt">${text}</p>`, zweispaltigBlocksatz: `<div style="columns:2;column-gap:14pt;text-align:justify">${text}${text}</div>`,
    zweiSpaltenEng: tab(ZWEI, "a2"), zweiSpaltenRechts: tab(ZWEI, "a2 rechts"),
    // Grenzen: Lücke so breit wie ein Leerzeichen; rechtsbündige Zahlen, die in jeder vollen Zeile an die nächste Zelle stoßen
    wieLeerzeichen: tab(alle, "a3"), telefonRechts: tab(alle, "a4 rechts"),
    // Zwei solche Tabellen auf zwei Seiten, ohne Telefon: Die Erkennung findet darin nichts
    nurZweifel: `<p>Der Verlauf ist stabil.</p>${tab(OHNE_FUND, "a3")}<p style="break-before:page">Der Plan wird fortgeschrieben.</p>${tab(OHNE_FUND, "a3")}`,
    // Tabelle über zwei Seiten, der Kopf steht nur auf der ersten
    fortsetzung: `${tab([KOPF19, ...VOLL19])}<div style="break-before:page">${tab([VOLL19[0], ...LEER19, VOLL19[1]])}</div>`,
    // Name über zwei bzw. drei Zeilen einer Zelle: Edge schreibt die Zelle ganz, dann die nächste
    ...Object.fromEntries([2, 6, 12].map((a) => [`mehrzeilig${a}`, tab(MEHRZEILIG, `a${a} oben`)])),
    mehrzeiligMittig: tab(MEHRZEILIG, "a6"), // Die Nummern stehen auf halber Höhe zwischen Vor- und Nachname
  };
}
const SEITENSTIL = `<style>body { font: 11pt Arial } td { padding: 1px 10pt 1px 0 } .eng td { padding-right: 6pt } table[class^=a] { border-collapse: collapse; font: inherit } ${[2, 3, 4, 6, 12].map((a) => `.a${a} td { padding: 1px ${a}pt 1px 0 }`).join(" ")} .zahlen td:nth-child(n+2):nth-child(-n+3) { text-align: right } .rechts td:nth-child(n+2) { text-align: right } .oben td { vertical-align: top } .gedreht { position: absolute; top: 700px; left: 60px; transform-origin: top left; transform: rotate(-90deg) }</style>`;

export function pdfBauen({ seiten, info, xmp, falsch, anhang }) {
  const obj = [];
  const neuesObj = (b) => obj.push(Buffer.isBuffer(b) ? b : winansi(b));
  const strom = (dict, d) => Buffer.concat([winansi(`<< ${dict} /Length ${d.length} >>\nstream\n`), d, winansi("\nendstream")]);
  const esc = (s) => s.replace(/[\\()]/g, "\\$&");
  neuesObj(""); neuesObj(""); // 1 Katalog, 2 Seitenbaum
  neuesObj("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding" + (falsch ? " /ToUnicode 5 0 R" : "") + " >>"); // 3
  neuesObj(strom("/Type /XObject /Subtype /Image /Width 60 /Height 80 /ColorSpace /DeviceGray /BitsPerComponent 8", Buffer.alloc(4800, 170))); // 4
  // falsch: ToUnicode-Tabelle ordnet dem Zeichen „~“ das Steuerzeichen U+001E zu (so in echten LibreOffice-PDFs gesehen)
  if (falsch) neuesObj(strom("", winansi("/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /X def /CMapType 2 def 1 begincodespacerange <00> <FF> endcodespacerange 1 beginbfchar <7E> <001E> endbfchar endcmap end end"))); // 5
  const nrn = [], felder = [];
  for (const s of seiten) {
    const text = s.zeilen?.length ? `BT /F1 11 Tf 60 780 Td 16 TL ${s.zeilen.map((z) => `(${esc(z)}) Tj T*`).join(" ")} ET` : "";
    // zellen: [x, y, Text] an fester Stelle, für Tabellen
    const zellen = (s.zellen ?? []).map(([x, y, z]) => `BT /F1 11 Tf ${x} ${y} Td (${esc(z)}) Tj ET`).join(" ");
    const striche = Array.from({ length: s.striche ?? 0 }, (_, i) => `${60 + (i % 480)} ${60 + (i % 90)} m ${70 + (i % 460)} ${(i % 100) + 60} l S\n`).join("");
    const inhalt = neuesObj(strom("", winansi(striche + (s.bild ? [[475, 700, 60, 70]] : s.bilder ?? []).map(([b, h, x, y]) => `q ${b} 0 0 ${h} ${x} ${y} cm /B Do Q `).join("") + text + zellen)));
    const annots = (s.anmerkungen ?? []).map((a) => {
      const n = neuesObj(`<< /Type /Annot /Rect [60 ${a.y} 300 ${a.y + 20}] ${a.dict} >>`);
      if (a.feld) felder.push(n);
      return `${n} 0 R`;
    });
    nrn.push(neuesObj(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${inhalt} 0 R /Resources << /Font << /F1 3 0 R >> /XObject << /B 4 0 R >> >> /Annots [${annots.join(" ")}] >>`));
  }
  const datei = anhang ? neuesObj(`<< /Type /Filespec /F (liste.txt) /EF << /F ${neuesObj(strom("/Type /EmbeddedFile", winansi("x")))} 0 R >> >>`) : 0;
  const meta = xmp ? neuesObj(strom("/Type /Metadata /Subtype /XML", Buffer.from(xmp, "utf8"))) : 0;
  const infoNr = info ? neuesObj(`<< ${Object.entries(info).map(([k, v]) => `/${k} (${esc(v)})`).join(" ")} >>`) : 0;
  obj[0] = winansi(`<< /Type /Catalog /Pages 2 0 R ${meta ? `/Metadata ${meta} 0 R` : ""} ${datei ? `/Names << /EmbeddedFiles << /Names [(liste.txt) ${datei} 0 R] >> >>` : ""} ${felder.length ? `/AcroForm << /Fields [${felder.map((n) => `${n} 0 R`).join(" ")}] /DR << /Font << /F1 3 0 R >> >> /DA (/F1 11 Tf 0 g) >>` : ""} >>`);
  obj[1] = winansi(`<< /Type /Pages /Count ${nrn.length} /Kids [${nrn.map((n) => `${n} 0 R`).join(" ")}] >>`);
  const teile = [winansi("%PDF-1.7\n")], ab = [];
  let pos = teile[0].length;
  const dazu = (b) => { teile.push(b); pos += b.length; };
  obj.forEach((o, i) => { ab.push(pos); dazu(Buffer.concat([winansi(`${i + 1} 0 obj\n`), o, winansi("\nendobj\n")])); });
  const xref = pos;
  dazu(winansi(`xref\n0 ${obj.length + 1}\n0000000000 65535 f \n${ab.map((a) => `${String(a).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${obj.length + 1} /Root 1 0 R ${infoNr ? `/Info ${infoNr} 0 R` : ""} >>\nstartxref\n${xref}\n%%EOF\n`));
  return Buffer.concat(teile);
}
const PDF_INFO = { Author: "Erika Testautorin", Creator: "Textwerk Pro", Producer: "PDF-Werk 2", CreationDate: "D:20240314150926Z" };
const PDF_XMP = '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:photoshop="http://ns.adobe.com/photoshop/1.0/"><dc:creator><rdf:Seq><rdf:li>Erika Testautorin</rdf:li></rdf:Seq></dc:creator><photoshop:Credit>Bildstelle Pelikan</photoshop:Credit></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>';

// ---------- Bilder ----------
function png(text) {
  const chunk = (typ, d) => { const k = Buffer.concat([Buffer.from(typ, "latin1"), d]), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(d.length); c.writeUInt32BE(crc32(k)); return Buffer.concat([l, k, c]); };
  const kopf = Buffer.alloc(13); kopf.writeUInt32BE(8, 0); kopf.writeUInt32BE(8, 4); kopf[8] = 8;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk("IHDR", kopf), ...(text ? [chunk("tEXt", Buffer.from(text, "latin1"))] : []), chunk("IDAT", deflateSync(Buffer.alloc(8 * 9, 0x99))), chunk("IEND", Buffer.alloc(0))]);
}

/** TIFF/EXIF (Big Endian) mit Autor, Kamera, Datum und GPS 52° 31' 12" N, 13° 24' 36" O; unabhängig vom Programmcode. */
export function exif() {
  const asc = (s) => ({ typ: 2, n: Buffer.byteLength(s) + 1, d: Buffer.from(s + "\0", "utf8") });
  const rat = (...z) => { const d = Buffer.alloc(z.length * 8); z.forEach((x, i) => { d.writeUInt32BE(x, i * 8); d.writeUInt32BE(1, i * 8 + 4); }); return { typ: 5, n: z.length, d }; };
  const lang = (x) => { const d = Buffer.alloc(4); d.writeUInt32BE(x); return { typ: 4, n: 1, d }; };
  const ifd = (ab, eintraege) => {
    const k = Buffer.alloc(2 + eintraege.length * 12 + 4), daten = [];
    k.writeUInt16BE(eintraege.length);
    let pos = ab + k.length;
    eintraege.forEach(([tag, e], i) => {
      const o = 2 + i * 12;
      k.writeUInt16BE(tag, o); k.writeUInt16BE(e.typ, o + 2); k.writeUInt32BE(e.n, o + 4);
      if (e.d.length <= 4) e.d.copy(k, o + 8);
      else { k.writeUInt32BE(pos, o + 8); daten.push(e.d); pos += e.d.length; }
    });
    return Buffer.concat([k, ...daten]);
  };
  const erste = (e, g) => ifd(8, [[0x010f, asc("TestKamera AG")], [0x0110, asc("Modell XZ-9")], [0x013b, asc("Ilse Linse")], [0x8769, lang(e)], [0x8825, lang(g)]]);
  const l0 = 8 + erste(0, 0).length;
  const e = ifd(l0, [[0x829a, rat(1)], [0x9003, asc("2024:05:06 07:08:09")], [0xa431, asc("SN-99887766")]]);
  const g = ifd(l0 + e.length, [[1, asc("N")], [2, rat(52, 31, 12)], [3, asc("E")], [4, rat(13, 24, 36)]]);
  return Buffer.concat([Buffer.from("MM\0*\0\0\0\x08", "latin1"), erste(l0, l0 + e.length), e, g]);
}
export function jpegMit(b, t) {
  const d = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), t]), k = Buffer.from([0xff, 0xe1, 0, 0]);
  k.writeUInt16BE(d.length + 2, 2);
  return Buffer.concat([b.subarray(0, 2), k, d, b.subarray(2)]);
}
/** HEIC-Behälter mit einem EXIF-Objekt, ohne Bilddaten. */
function heic(t) {
  const box = (typ, ...d) => { const x = Buffer.concat(d), k = Buffer.alloc(8); k.writeUInt32BE(x.length + 8); k.write(typ, 4, "latin1"); return Buffer.concat([k, x]); };
  const daten = Buffer.concat([Buffer.from([0, 0, 0, 6]), Buffer.from("Exif\0\0", "latin1"), t]);
  const ftyp = box("ftyp", Buffer.from("heic\0\0\0\0mif1heic", "latin1"));
  const meta = (ab) => {
    const loc = Buffer.alloc(24); loc[4] = 0x44; loc.writeUInt16BE(1, 6); loc.writeUInt16BE(1, 8); loc.writeUInt16BE(1, 12); loc.writeUInt32BE(ab, 14); loc.writeUInt32BE(daten.length, 18);
    return box("meta", Buffer.alloc(4), box("iinf", Buffer.from([0, 0, 0, 0, 0, 1]), box("infe", Buffer.from([2, 0, 0, 0, 0, 1, 0, 0]), Buffer.from("Exif\0", "latin1"))), box("iloc", loc.subarray(0, 22)));
  };
  const ab = ftyp.length + meta(0).length + 8;
  return Buffer.concat([ftyp, meta(ab), box("mdat", daten)]);
}

/** Kleines Word-Dokument aus Text; Tabulator oder Semikolon ergibt eine Tabelle. */
export const wordAusText = (t) => word(/[\t;]/.test(t) ? tabelle(t.split("\n").map((z) => z.split(/[\t;]/))) : t.split("\n").map((z) => absatz(z)).join(""), {}, false);

export async function testdateienErzeugen() {
  mkdirSync(FIX, { recursive: true });
  const schreiben = (n, d) => writeFileSync(join(FIX, n), d);
  schreiben("brief.txt", BRIEF);
  schreiben("windows1252.txt", Buffer.from(BRIEF, "latin1"));
  schreiben("notiz.md", `# Notiz\n\n- Rückruf bei **Herrn Konrad Ulmenhof**\n`);
  schreiben("harmlos.txt", HARMLOS);
  schreiben("stufen.txt", "Unser Mieter Ottokar Wiesengrund zahlt nicht.\nRückfragen an Frau Petra Schmidt, Telefon 030 23125123.\nName: Konrad Ulmenhof\nEs grüßt Ottokar Wiesengrund.\n"); // alle drei Sicherheitsstufen
  schreiben("personen.csv", CSV);
  schreiben("gross.txt", gross());
  schreiben("sehr-gross.txt", erzeugen("Fließtext", 5000));
  schreiben("leer.txt", "");
  schreiben("vollstaendig.docx", wordVoll());
  schreiben("viele.docx", wordViele());
  schreiben("kopfzeilen.docx", wordKopfzeilen());
  schreiben("zeichen.pdf", pdfBauen({ falsch: true, seiten: [{ zeilen: ["Bericht u~ber Herrn Ludwig Brandsta~tter, geb. 14.03.1958, Telefon 030 23125123"] }] }));
  schreiben("ungeprueft.docx", wordUngeprueft());
  const ZEILEN = ["Bericht über Herrn Ludwig Brandstätter, geb. 14.03.1958, Telefon 030 23125123.", "Der Verlauf ist unauffällig, die Werte sind stabil."];
  schreiben("bilder.pdf", pdfBauen({ anhang: true, seiten: [
    { zeilen: ZEILEN, bilder: [[200, 100, 60, 500], [150, 150, 300, 300], [3, 3, 60, 700]] }, // das letzte ist nur ein Aufzählungspunkt
    { zeilen: ZEILEN },
    { zeilen: ZEILEN, bilder: Array.from({ length: 10 }, (_, i) => [300, 20, 60, 300 + i * 20]) }, // ein Bild in zehn Streifen
  ] }));
  // Je drei Seiten mit eigener Fallnummer, für den schnellen Wechsel. Seite 1 ist aufwendig zu zeichnen, damit das
  // Schließen in laufende Arbeit fällt
  mkdirSync(join(FIX, "wechsel"), { recursive: true });
  for (let i = 0; i < 30; i++) schreiben(`wechsel/${i}.pdf`, pdfBauen({ seiten: [1, 2, 3].map((n) => ({ striche: n === 1 ? 15_000 : 0, zeilen: [`Seite ${n}, Fallnummer: 47110${String(i).padStart(2, "0")}`, ...Array(35).fill(ZEILEN[1])], bilder: [[200, 100, 60, 100]] })) }));
  // Tabelle mit halbleeren Zeilen (Nr. 18 und 19)
  const TAB = [["Name", "Station", "Zimmer", "Fallnummer"], ["Klara Birkenfeld", "3", "12", "4711882"], ["", "4C", "", ""], ["", "", "", "4711999"], ["Ottokar Wiesengrund", "", "17", "4711777"], ["Konrad Ulmenhof", "5", "14", "4711883"]];
  schreiben("tabelle.pdf", pdfBauen({ seiten: [{ zellen: TAB.flatMap((z, i) => z.flatMap((t, j) => (t ? [[[60, 200, 300, 400][j], 740 - i * 20, t]] : []))) }] }));
  schreiben("Arztbrief_Ludwig_Brandstätter_030-23125123.txt", HARMLOS);
  schreiben("harmlos.docx", word(absatz(HARMLOS.trim()), {}, false));
  schreiben("beschaedigt.docx", Buffer.from(wordVoll()).subarray(0, 900));
  schreiben("beschaedigt.pdf", Buffer.from("%PDF-1.7\nkaputt"));
  schreiben("brief.pdf", pdfBauen({
    info: PDF_INFO, xmp: PDF_XMP,
    seiten: [
      { zeilen: BRIEF.trim().split("\n") },
      { bild: true },
      {
        zeilen: ["Anlage zum Bericht. Die Kontrolle erfolgt durch Frau Henrike Seefeld.", "Bitte die Felder unten vollständig ausfüllen und das Blatt zurückgeben."],
        anmerkungen: [
          { y: 600, feld: true, dict: "/Subtype /Widget /FT /Tx /T (Telefon) /V (030 23125999) /DA (/F1 11 Tf 0 g) /F 4" },
          { y: 500, dict: "/Subtype /Text /T (Hugo Kommentator) /Contents (Bitte klara.birkenfeld@example.org fragen) /F 4" },
        ],
      },
    ],
  }));
  schreiben("foto.png", png("Author\0Ilse Linse"));
  schreiben("foto.heic", heic(exif()));
  const b = await browserStarten();
  try {
    const p = await b.newPage();
    mkdirSync(join(FIX, "tabellen"), { recursive: true });
    for (const [name, html] of Object.entries(tabellenseiten())) {
      await p.setContent(SEITENSTIL + html);
      schreiben(`tabellen/${name}.pdf`, await p.pdf({ format: "A4" }));
    }
    for (const a of [2, 4, 6, 12]) schreiben(`tabellen/tj${a}.pdf`, tjPdf(TJ_ZEILEN, a));
    await p.setContent("");
    const url = await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 320; c.height = 200; const x = c.getContext("2d"); x.fillStyle = "#9ab"; x.fillRect(0, 0, 320, 200); return c.toDataURL("image/jpeg"); });
    const jpg = Buffer.from(url.split(",")[1], "base64");
    schreiben("foto.jpg", jpegMit(jpg, exif()));
    schreiben("ohne-angaben.jpg", jpg);
  } finally {
    await b.close();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()) {
  await testdateienErzeugen();
  console.log(`✓ Testdateien unter ${FIX}`);
}
