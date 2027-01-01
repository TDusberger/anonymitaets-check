// Bedienung in Edge gegen dist/ mit den Headern aus vercel.json. Der Server wird nach dem Laden gesperrt:
// Alles Weitere muss ohne Netz gehen.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { arten } from "../src/texte.ts";
import { browserStarten, FIX, gruppe } from "./hilfen.mjs";
import { allgemein, FAELLE, ohneStufe } from "./rueckmeldung.mjs";
import { TJ_ZEILEN, tjSpalten } from "./testdateien.mjs";
import { serverStarten } from "./vercel-server.mjs";

const NICHTS = "Die automatische Prüfung hat nichts gefunden. Sie kann Angaben übersehen – bitte trotzdem selbst durchsehen.";

export async function ausfuehren() {
  const g = gruppe("Seite in Edge: Bedienung, Netz, Fehlerfälle");
  const s = await serverStarten(), browser = await browserStarten();
  try {
    const kontext = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, locale: "de-DE" });
    const p = await kontext.newPage();
    const anfragen = [], meldungen = [];
    kontext.on("request", (r) => anfragen.push(r.url()));
    p.on("console", (m) => { if (["error", "warning"].includes(m.type())) meldungen.push(m.text()); });
    p.on("pageerror", (e) => meldungen.push(String(e)));
    await p.addInitScript(() => { window.__csp = []; addEventListener("securitypolicyviolation", (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`)); });
    await p.goto(s.url);
    await p.waitForSelector("html[data-bereit]", { state: "attached", timeout: 30_000 });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForLoadState("networkidle");

    g.abschnitt("Start");
    g.pruefe("nur Dateien vom eigenen Server, alle gefunden", anfragen.every((u) => u.startsWith(s.url)) && s.protokoll.every((x) => x.status === 200), s.protokoll.filter((x) => x.status !== 200).map((x) => x.pfad).join());
    g.pruefe("Berufeliste kommt vom eigenen Server, schon beim Start", anfragen.filter((u) => u.startsWith(`${s.url.replace(/\/$/, "")}/assets/berufe-wikidata-`)).length === 1);
    g.pruefe("Fachlexikon wird nicht geladen", !anfragen.some((u) => /fachwoerter-wi(kidata|ktionary)/.test(u)) && anfragen.some((u) => /fachwoerter-bfarm-1/.test(u)));
    g.pruefe("zwei Worker laufen (Erkennung und pdf.js)", p.workers().length === 2 && p.workers().some((w) => /\/worker-/.test(w.url())) && p.workers().some((w) => /pdf\.worker/.test(w.url())));
    g.pruefe("Schriften Inter und Outfit", await p.evaluate(() => document.fonts.check('400 16px "Inter"') && document.fonts.check('300 30px "Outfit"')));
    g.pruefe("Dauerhinweis sichtbar", /keine Garantie.*übersehen.*Zimmer 3/s.test(await p.textContent(".grenzen")) && await p.isVisible(".grenzen"));
    const vorher = anfragen.length;
    s.gesperrt = true;

    const text = (sel) => p.textContent(sel);
    const laden = async (name, datei = join(FIX, name)) => {
      await p.setInputFiles("#dateiwahl", datei);
      await p.waitForFunction(() => document.getElementById("fortschritt").hidden && !(document.getElementById("ergebnis").hidden && document.getElementById("fehler").hidden), null, { timeout: 60_000 });
    };
    const vorschauText = () => p.innerText("#vorschauInhalt");
    const imBlick = (sel) => p.evaluate((q) => {
      const e = document.querySelector(q), f = document.getElementById("vorschauInhalt").getBoundingClientRect();
      if (!e) return false;
      const r = e.getBoundingClientRect();
      return r.height > 0 && r.top >= f.top - 1 && r.bottom <= f.bottom + 1;
    }, sel);

    g.abschnitt("Word: Liste, Vorschau, Sprung");
    await laden("vollstaendig.docx");
    g.pruefe("Zusammenfassung", /^25 Hinweise in \d+ Arten gefunden$/.test(await text("#summe")), await text("#summe"));
    g.pruefe("Fokus auf der Zusammenfassung", await p.evaluate(() => document.activeElement.id) === "summe");
    g.pruefe("Dauerhinweis bleibt", await p.isVisible(".grenzen"));
    const wert = (t) => p.locator(".wert").filter({ has: p.locator(".werttext", { hasText: t }) });
    const telefon = wert("030 23125789");
    const geloescht = p.locator(".wert", { hasText: "Mathilde Hasenbein" });
    g.pruefe("gelöschter Text eigens markiert", (await geloescht.locator(".marke--geloescht").textContent()) === "gelöschter Text");
    await geloescht.locator(".sprung").click();
    await p.waitForSelector("mark.aktiv");
    g.pruefe("Sprung zum gelöschten Text", (await p.locator("mark.aktiv del").allTextContents()).join("") === "Mathilde Hasenbein" && await imBlick("mark.aktiv"));
    await p.locator(".wert", { hasText: "klara.birkenfeld@example.org" }).locator(".sprung").click();
    g.pruefe("Sprung zur Fußnote, nur eine Stelle hervorgehoben", (await p.locator("mark.aktiv").allTextContents()).join("") === "klara.birkenfeld@example.org" && await imBlick("mark.aktiv"));
    g.pruefe("Treffer im Ausschnitt hervorgehoben", await telefon.locator(".ausschnitt mark").textContent() === "030 23125789");
    const meta = p.locator(".art", { hasText: "Versteckte Angaben" });
    g.pruefe("Versteckte Angaben mit Link zum Entfernen", (await meta.textContent()).includes("Erika Testautorin") && await meta.locator('a[href^="https://metadaten.dusberger.com"]').count() === 1);

    g.abschnitt("Fälle aus ERKENNUNG-RUECKMELDUNG.md in der Liste");
    const abweichend = [];
    const datei = (name, t) => ({ name, mimeType: "text/plain", buffer: Buffer.from(t) });
    for (const [nr, t, soll] of FAELLE) {
      await laden("", datei(`fall-${nr}.txt`, t));
      const ist = await p.evaluate(() => [...document.querySelectorAll(".art")].flatMap((a) => [...a.querySelectorAll(".werttext")].map((w) => `${a.querySelector("h3").firstChild.textContent} ${w.textContent}`)));
      const erwartet = allgemein(soll).map(ohneStufe).map((x) => { const i = x.indexOf(" "); return `${arten("allgemein")[x.slice(0, i)]} ${x.slice(i + 1)}`; });
      if (ist.sort().join("|") !== erwartet.sort().join("|")) abweichend.push(`Nr. ${nr}: ${ist.join(" | ") || "nichts"}`);
    }
    g.pruefe(`${FAELLE.length} Texte, Art und Wert wie erwartet`, !abweichend.length, abweichend.join("; "));
    await laden("", datei("arbeit.txt", "Einrichtung: Wohnstift Sonnenhang\nVerkäuferin bei Kaufhaus Ulmenhof\nSie ist Glasbläserin."));
    const gruppen = await p.locator(".art h3").allTextContents(), chips = (await p.locator(".chip").allTextContents()).join("|");
    g.pruefe("Einrichtung, Arbeitgeber und Beruf: Gruppe und Filter", ["Einrichtung", "Arbeitgeber", "Beruf"].every((x) => gruppen.filter((h) => h.trim().startsWith(x)).length === 1 && chips.includes(x)), gruppen.join("|"));
    await laden("", datei("konto.txt", "Konto 532013000, BLZ 37040044\nKundennummer 4711882"));
    await p.click('.chip:has-text("Kontonummer")');
    g.pruefe("Kontonummer: eigene Gruppe und Filter", await p.locator(".art").count() === 1 && /^Kontonummer oder BLZ\s*2$/.test((await text(".art h3")).trim()), await text(".art h3"));
    g.pruefe("Vorgangs-, Kunden- oder Rechnungsnummer im Filter", await p.locator('.chip:has-text("Vorgangs-, Kunden- oder Rechnungsnummer")').count() === 1);
    await laden("vollstaendig.docx");

    g.abschnitt("Filter und Abhaken");
    const alleArten = await p.locator(".art").count();
    await p.click('.chip:has-text("IBAN")');
    g.pruefe("Filter zeigt nur die gewählte Art", await p.locator(".art").count() === 1 && alleArten > 5 && await p.getAttribute('.chip:has-text("IBAN")', "aria-pressed") === "true");
    await p.click('#filter .chip:has-text("Alle")');
    g.pruefe("Filter aufgehoben", await p.locator(".art").count() === alleArten);
    await telefon.locator("input").check();
    g.pruefe("Abhaken: Stand, Liste und Vorschau", /^1 von 25 .*24 offen/.test(await text("#stand")) && await p.locator(".wert.erledigt").count() === 1 && await p.locator("mark.abgehakt").count() >= 1);
    g.pruefe("nichts gespeichert", await p.evaluate(async () => localStorage.length === 0 && sessionStorage.length === 0 && document.cookie === "" && (await indexedDB.databases()).length === 0));

    g.abschnitt("Sicherheit und Kontext");
    await laden("", datei("miete.txt", "Unser Mieter Ottokar Wiesengrund zahlt nicht.\nName: Konrad Ulmenhof\nRückfragen an Frau Petra Schmidt, Telefon 030 23125123"));
    const sicht = () => p.evaluate(() => [...document.querySelectorAll(".art")].map((a) => `${a.querySelector("h3").firstChild.textContent}: ${[...a.querySelectorAll(".wert")].map((x) => `${x.querySelector(".werttext").textContent} [${x.querySelector(".stufe").lastChild.textContent}]`).join(", ")}`).join(" | "));
    g.pruefe("Vorgabe allgemein: „Person“, Etikett je Treffer, sicher zuerst", !await p.isChecked("#medizinisch") && await sicht() === "Person: Konrad Ulmenhof [sicher], Petra Schmidt [wahrscheinlich], Ottokar Wiesengrund [unsicher] | Telefon: 030 23125123 [sicher]", await sicht());
    g.pruefe("Zusammenfassung nennt Unsicheres", await text("#summeUnsicher") === "Davon 1 unsicher – bitte besonders prüfen.");
    await wert("Petra Schmidt").locator("input").check();
    await p.click('#filterStufe .chip:has-text("unsicher")');
    g.pruefe("Filter nach Sicherheit", await sicht() === "Person: Ottokar Wiesengrund [unsicher]", await sicht());
    await p.click('#filter .chip:has-text("Telefon")');
    g.pruefe("beide Filter zusammen ohne Treffer: Meldung", /Kein Hinweis passt/.test(await text("#liste")));
    await p.click('#filter .chip:has-text("Alle")');
    await p.locator("#medizinisch").focus();
    await p.keyboard.press("Space");
    await p.waitForFunction(() => /^Neu geprüft/.test(document.getElementById("kontextStand").textContent) && !document.getElementById("ergebnis").inert);
    g.pruefe("Umschalten prüft neu, Sicherheitsfilter und Fokus bleiben", (await sicht()).endsWith("Ottokar Wiesengrund [unsicher]") && await p.locator(".wert").count() === 1 && await p.evaluate(() => document.activeElement.id) === "medizinisch", await sicht());
    await p.click('#filterStufe .chip:has-text("Alle")');
    g.pruefe("medizinisch: „Person (Patient, Betroffene)“, Häkchen bleibt", /Person \(Patient, Betroffene\): Konrad Ulmenhof/.test(await sicht()) && await p.locator(".wert.erledigt .werttext").textContent() === "Petra Schmidt" && /^1 von 4/.test(await text("#stand")), await sicht());
    await p.click(".schalter");
    await p.click(".schalter");
    await p.click(".schalter");
    await p.waitForFunction(() => document.querySelector(".art h3")?.firstChild.textContent === "Person" && document.getElementById("fortschritt").hidden);
    g.pruefe("mehrfach schnell umgeschaltet: letzter Stand gilt", !await p.isChecked("#medizinisch") && (await sicht()).startsWith("Person: Konrad"));
    await laden("vollstaendig.docx");
    await telefon.locator("input").check();

    g.abschnitt("Export");
    for (const [knopf, name] of [["#exportCsv", "Hinweisliste vollstaendig.csv"], ["#exportText", "Hinweisliste vollstaendig.txt"]]) {
      const [d] = await Promise.all([p.waitForEvent("download"), p.click(knopf)]);
      const t = readFileSync(await d.path(), "utf8");
      g.pruefe(`${name}`, d.suggestedFilename() === name && t.includes("Mathilde Hasenbein") && t.includes("kein Personenbezug") && t.includes("Die Liste enthält selbst personenbezogene Daten."));
    }
    g.pruefe("Hinweis am Export", /enthält selbst personenbezogene Daten/.test(await text(".export")));

    g.abschnitt("PDF");
    await laden("tabelle.pdf");
    const tab = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll(".art")].map((a) => [a.querySelector("h3").firstChild.textContent, [...a.querySelectorAll(".werttext")].map((w) => w.textContent).join()])));
    g.pruefe("Tabelle mit halbleeren Zeilen: jeder Wert unter seiner Spalte (Nr. 18 und 19)", tab.Fallnummer === "4711882,4711999,4711777,4711883" && tab.Zimmer === "12,17,14" && tab.Station === "3,4C,5" && tab.Person === "Klara Birkenfeld,Ottokar Wiesengrund,Konrad Ulmenhof", JSON.stringify(tab));
    g.pruefe("alle sicher", await p.locator(".stufe").count() === 13 && await p.locator(".stufe--sicher").count() === 13, await p.locator(".stufe").allTextContents().then((l) => l.join()));
    const lage19 = async (wert) => {
      await p.locator(".wert").filter({ has: p.getByText(wert, { exact: true }).and(p.locator(".werttext")) }).locator(".sprung").click();
      await p.waitForSelector(".pdfmarke.aktiv", { timeout: 15_000 });
      return p.evaluate(() => { const m = document.querySelector(".pdfmarke.aktiv").getBoundingClientRect(), b = document.querySelector(".blatt canvas").getBoundingClientRect(); return [((m.left - b.left) / b.width) * 595, ((b.bottom - m.bottom) / b.height) * 842, (m.width / b.width) * 595].map(Math.round); });
    };
    // Zellen stehen bei x = 60, 200, 300, 400 und Grundlinie 740 − 20 je Zeile
    const [l1, l2] = [await lage19("4711999"), await lage19("17")];
    g.pruefe("Klick markiert die richtige Zelle", Math.abs(l1[0] - 400) <= 3 && Math.abs(l1[1] - 680) <= 6 && Math.abs(l2[0] - 300) <= 3 && Math.abs(l2[1] - 660) <= 6, `${l1} ${l2}`);
    // Sehr enge Spalten: pdf.js fasst hier zum Beispiel „17 4711777“ zu einem Textstück zusammen
    for (const a of [2, 4, 6]) {
      await laden(`tabellen/tj${a}.pdf`);
      const xs = tjSpalten(TJ_ZEILEN, a), falsch = [];
      g.pruefe(`${a} pt Spaltenabstand: Station, Zimmer und Fallnummer in der Liste`, await p.evaluate(() => { const w = (x) => [...document.querySelectorAll(".art")].filter((e) => e.querySelector("h3").firstChild.textContent === x).flatMap((e) => [...e.querySelectorAll(".werttext")].map((y) => y.textContent)).join(); return `${w("Station")}|${w("Zimmer")}|${w("Fallnummer")}`; }) === "3,4C,4|12,17,11|4711882,4711999,4711777,4711555,4711883");
      for (const [wert, spalte, zeile] of [["17", 2, 4], ["4711777", 3, 4], ["12", 2, 1], ["4711883", 3, 7]]) {
        const m = await lage19(wert);
        if (Math.abs(m[0] - xs[spalte]) > 3 || Math.abs(m[1] - (750 - 14 * zeile)) > 6 || Math.abs(m[2] - wert.length * 6.6) > 5) falsch.push(`${wert}: ${m} statt ${Math.round(xs[spalte])}`);
      }
      g.pruefe(`${a} pt Spaltenabstand: Klick markiert genau die Zelle`, !falsch.length, falsch.join("; "));
    }
    // Mit Edge gedruckt: die Lage ist nur je Spalte bekannt. Linke Kanten einer Spalte gleich (rechtsbündig: rechte), Nachbarzellen getrennt
    for (const a of [2, 4, 6]) for (const art of ["", "rechts"]) {
      await laden(`tabellen/abstand${a}${art}.pdf`);
      const m = {};
      for (const w of ["12", "17", "11", "4711882", "4711777", "4711883"]) m[w] = await lage19(w);
      const gleich = (l) => Math.max(...l) - Math.min(...l) <= 2, kante = ([x, , b]) => (art ? x + b : x);
      g.pruefe(`Edge-Druck, ${a} pt${art && ", rechtsbündig"}: Klick markiert nur die Zelle`, gleich(["12", "17", "11"].map((w) => kante(m[w]))) && gleich(["4711882", "4711777", "4711883"].map((w) => m[w][0]))
        && [["12", "4711882"], ["17", "4711777"], ["11", "4711883"]].every(([l, r]) => m[l][0] + m[l][2] <= m[r][0] + 2 && m[l][2] < 20 && m[r][2] > 35 && m[r][2] < 55 && Math.abs(m[l][1] - m[r][1]) <= 1), JSON.stringify(m));
    }
    for (const a of [2, 6, 12]) {
      await laden(`tabellen/mehrzeilig${a}.pdf`);
      await wert("Yasemin Oberreit").locator(".sprung").click();
      await p.waitForSelector(".pdfmarke.aktiv");
      const m = await p.evaluate(() => { const r = (e) => { const x = e.getBoundingClientRect(); return { l: x.left, r: x.right, o: x.top, u: x.bottom }; }; return { zellen: [...document.querySelectorAll(".pdfmarke.aktiv")].map(r), alle: [...document.querySelectorAll(".pdfmarke:not(.aktiv)")].map(r) }; });
      const [o, u] = m.zellen;
      g.pruefe(`mehrzeiliger Name, ${a} pt: je Seitenzeile ein Rechteck, nur in der Namenszelle`, m.zellen.length === 2 && Math.abs(o.l - u.l) < 2 && o.o < u.o && m.alle.length === 11
        && m.zellen.every((z) => m.alle.every((x) => x.l >= z.r - 2 || x.r <= z.l + 2 || x.o >= z.u - 6 || x.u <= z.o + 6)), JSON.stringify(m.zellen));
    }

    g.abschnitt("Zweifelhafte Tabellen");
    const WARNUNG = "Diese Tabelle konnte nicht sicher gelesen werden. Angaben darin können fehlen, auch ganze Namen. Bitte selbst prüfen.";
    await laden("tabellen/wieLeerzeichen.pdf");
    const erste = p.locator("#liste > section").first();
    g.pruefe("Hinweis steht ganz oben, vor allen Funden", await erste.getAttribute("class") === "art art--zweifel" && (await erste.innerText()).includes(WARNUNG) && (await erste.innerText()).includes("Seite 1, Zeile 1 bis 8") && await p.locator("#liste > section").count() > 1, await erste.innerText());
    g.pruefe("Grund in einfachen Worten", /Spalten stehen so dicht nebeneinander/.test(await erste.innerText()) && !/Spaltenbezeichnungen/.test(await p.innerText("main")));
    g.pruefe("Zusammenfassung warnt", (await text("#summeZweifel")).startsWith("1 Tabelle konnte nicht sicher gelesen werden.") && await p.isVisible("#summeZweifel"));
    g.pruefe("„Ottokar Wiesengrund“ ist kein Fund (deshalb der Hinweis)", await wert("Wiesengrund").count() === 0);
    await p.click('#filter .chip:has-text("Telefon")');
    g.pruefe("Hinweis bleibt bei jedem Filter", await p.locator(".art--zweifel").count() === 1 && await p.locator(".art").count() === 2);
    await p.click('#filterStufe .chip:has-text("unsicher")');
    g.pruefe("auch wenn kein Fund zu den Filtern passt", await p.locator(".art--zweifel").count() === 1);
    await p.locator(".art--zweifel .sprung").click();
    await p.waitForSelector(".zweifelmarke.aktiv");
    // Die Lage des Namens kommt unabhängig vom Paket aus den Bildpunkten: dunkle Zeilen in der Namensspalte
    const flaeche = await p.evaluate(() => {
      const c = document.querySelector(".blatt canvas"), b = c.getBoundingClientRect(), m = document.querySelector(".zweifelmarke.aktiv").getBoundingClientRect(), f = c.width / b.width;
      const bild = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, dunkel = [];
      for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (bild[(y * c.width + x) * 4] < 140) dunkel.push([b.left + x / f, b.top + y / f]);
      return { anzahl: dunkel.length, aussen: dunkel.filter(([x, y]) => x < m.left - 2 || x > m.right + 2 || y < m.top - 2 || y > m.bottom + 2).length, anteil: (m.width * m.height) / (b.width * b.height), farbe: getComputedStyle(document.querySelector(".zweifelmarke")).outlineColor, treffer: getComputedStyle(document.querySelector(".pdfmarke")).borderBottomColor };
    });
    g.pruefe("Fläche umschließt die ganze Tabelle samt „Ottokar Wiesengrund“, eigene Farbe", await p.locator(".zweifelmarke").count() === 1 && flaeche.anzahl > 500 && flaeche.aussen === 0 && flaeche.anteil < 0.3 && flaeche.farbe !== flaeche.treffer, JSON.stringify(flaeche));
    g.pruefe("Fläche im Blick", await imBlick(".zweifelmarke.aktiv"));
    await p.click(".schalter");
    await p.waitForFunction(() => /^Neu geprüft/.test(document.getElementById("kontextStand").textContent) && !document.getElementById("ergebnis").inert);
    g.pruefe("Hinweis bleibt nach dem Umschalten", await p.locator(".art--zweifel li").count() === 1);
    await p.click(".schalter");
    await laden("tabellen/nurZweifel.pdf");
    g.pruefe("im Text kein Fund, nur Metadaten: Warnung oben, nie „nichts gefunden“", (await text("#summeZweifel")).startsWith("2 Tabellen konnten nicht sicher gelesen werden.") && await p.isVisible("#listenbereich") && !/nichts gefunden|keine? hinweis/i.test(await p.innerText("#ergebnis")) && await p.locator("#liste > section").count() === 2 && await p.locator("#liste > section").first().getAttribute("class") === "art art--zweifel", await p.innerText("#liste"));
    await p.locator(".art--zweifel .sprung").nth(1).click();
    await p.waitForSelector(".zweifelmarke.aktiv");
    g.pruefe("Klick auf den zweiten Hinweis springt auf Seite 2", (await text("#blattStand")).includes("Seite 2 ") && await imBlick(".zweifelmarke.aktiv"), await text("#blattStand"));
    await laden("tabellen/fortsetzung.pdf");
    const weiter = p.locator(".art--zweifel .sprung");
    g.pruefe("Tabelle geht ohne Überschriften auf Seite 2 weiter: eigener Grund, ganz oben", await weiter.count() === 1 && /Seite 2, Zeile 1 bis 7/.test(await weiter.innerText()) && /ohne Spaltenüberschriften.*von der vorigen Seite/s.test(await weiter.innerText()) && !/dicht nebeneinander/.test(await weiter.innerText()) && await p.locator("#liste > section").first().getAttribute("class") === "art art--zweifel", await p.locator("#liste > section").first().innerText());
    await weiter.click();
    await p.waitForSelector(".zweifelmarke.aktiv");
    g.pruefe("Klick springt zur Fortsetzung auf Seite 2", (await text("#blattStand")).includes("Seite 2 ") && await imBlick(".zweifelmarke.aktiv"), await text("#blattStand"));
    await laden("tabellen/mehrzeiligMittig.pdf");
    await wert("Yasemin Oberreit").locator("button").first().click();
    await p.waitForSelector(".pdfmarke.aktiv");
    g.pruefe("Name neben mittigen Nummern: ein Fund, zwei Rechtecke", await p.locator(".pdfmarke.aktiv").count() === 2 && await wert("Yasemin").count() === 1, String(await p.locator(".pdfmarke.aktiv").count()));
    await laden("tabelle.pdf");
    g.pruefe("andere Dateien ohne Warnung", await p.locator(".art--zweifel").count() === 0 && await p.isHidden("#summeZweifel"));
    await laden("", datei("pw.txt", "Das Passwort ist Nordlicht"));
    g.pruefe("unbestätigtes Passwort: unsicher, Begründung sichtbar", await p.locator(".stufe--unsicher").count() === 1 && await text(".wert .zusatz") === "Ein Wort nach „Passwort ist“ – vielleicht ein Passwort");

    g.abschnitt("PDF: Bildseiten, Formular, Bilder");
    await laden("brief.pdf");
    const hinweise = await text("#hinweise");
    g.pruefe("Bildseite gemeldet, nur sie", hinweise.includes("Seite 2 enthält offenbar nur ein Bild – Bildinhalte werden in dieser Version nicht geprüft.") && !/Seite [13] enthält/.test(hinweise), hinweise);
    g.pruefe("Häkchen der vorigen Datei sind weg", await p.locator(".erledigt").count() === 0);
    const liste = await text("#liste");
    g.pruefe("Fundstellen: Seite und Zeile, Formularfeld, Anmerkung", /Seite 1, Zeile \d/.test(liste) && /Seite 3, Formularfeld 1/.test(liste) && /Seite 3, Anmerkung 1/.test(liste));
    const pdfSprung = async (t, seite) => {
      const w = p.locator(".wert", { hasText: t }).first();
      await w.locator(".sprung").first().click();
      if (await w.locator(".stelle").count()) await w.locator(".stelle .sprung").first().click();
      await p.waitForSelector(".pdfmarke.aktiv", { timeout: 15_000 });
      g.pruefe(`Sprung zu „${t}“ auf Seite ${seite}`, (await text("#blattStand")).includes(`Seite ${seite} `) && await imBlick(".pdfmarke.aktiv"), await text("#blattStand"));
      // Unter der Marke muss Schrift liegen, daneben (links am Rand) nicht
      return p.evaluate(() => {
        const m = document.querySelector(".pdfmarke.aktiv"), c = document.querySelector(".blatt canvas"), a = m.getBoundingClientRect(), b = c.getBoundingClientRect(), f = c.width / b.width;
        const d = c.getContext("2d").getImageData((a.left - b.left) * f, (a.top - b.top) * f, a.width * f, a.height * f).data;
        let dunkel = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128) dunkel++;
        return { anteil: dunkel / (d.length / 4), breite: a.width / b.width };
      });
    };
    const m1 = await pdfSprung("DE89 3704 0044 0532 0130 00", 1);
    g.pruefe("Marke liegt auf der Schrift", m1.anteil > 0.03 && m1.breite > 0.1 && m1.breite < 0.6, JSON.stringify(m1));
    const formular = await p.evaluate(() => [...document.querySelectorAll(".wert")].find((w) => w.textContent.includes("Formularfeld"))?.querySelector(".werttext").textContent);
    await pdfSprung(formular, 3);

    await laden("bilder.pdf");
    const luecken = async () => (await p.locator(".art--ungeprueft li").allInnerTexts()).join(" | ");
    g.pruefe("Bilder je Seite, auch auf Textseiten; Punkte zählen nicht, Streifen als eines", await luecken() === "Seite 1: 2 Bilder – Inhalt wird nicht geprüft | Seite 3: 1 Bild – Inhalt wird nicht geprüft | Anhang der PDF: 1 enthaltene Datei – Inhalt wird nicht geprüft", await luecken());
    g.pruefe("Zusammenfassung nennt sie", await text("#summeLuecken") === "Nicht geprüft: 3 Bilder, 1 enthaltene Datei. Bitte selbst ansehen.", await text("#summeLuecken"));
    await p.locator(".art--ungeprueft button", { hasText: "Seite 3" }).click();
    await p.waitForSelector(".bildmarke.aktiv");
    const lage = await p.evaluate(() => { const m = document.querySelector(".bildmarke.aktiv").getBoundingClientRect(), b = document.querySelector(".blatt canvas").getBoundingClientRect(); return [(m.left - b.left) / b.width, (b.bottom - m.bottom) / b.height, m.width / b.width, m.height / b.height].map((x) => x.toFixed(2)).join(); });
    g.pruefe("Klick zeigt das Bild umrahmt auf Seite 3", (await text("#blattStand")).includes("Seite 3 ") && lage === "0.10,0.36,0.50,0.24", lage);
    await p.click('.chip:has-text("Nicht geprüft")');
    g.pruefe("Filter „Nicht geprüft“", await p.locator(".art").count() === 1 && await p.locator(".art--ungeprueft").count() === 1);
    await laden("zeichen.pdf");
    g.pruefe("falsch hinterlegte Zeichen werden gemeldet", /Seite 1: Einige Zeichen sind in der PDF falsch hinterlegt/.test(await text("#hinweise")) && (await text("#liste")).includes("030 23125123"));

    g.abschnitt("Text, CSV, Bilder");
    await laden("windows1252.txt");
    g.pruefe("Windows-1252: Umlaute in Liste und Vorschau", (await text("#liste")).includes("Brandstätter") && (await vorschauText()).includes("Größe"));
    await laden("personen.csv");
    g.pruefe("CSV: Zeile und Spalte", (await text("#liste")).includes("Zeile 2, Spalte 3 (Telefon)"));
    for (const n of ["foto.jpg", "foto.heic"]) {
      await laden(n);
      g.pruefe(`${n}: GPS, Kamera, Autor und Hinweis zum Bildinhalt`, /^(?=[^]*52,52000° N)(?=[^]*TestKamera)(?=[^]*Ilse Linse)/.test(await text("#liste")) && /nicht geprüft/.test(await text("#hinweise")));
    }

    await laden("ungeprueft.docx");
    await p.locator(".art--ungeprueft button", { hasText: "Tabelle 1, Zeile 2, Spalte 2" }).click();
    g.pruefe("Word: Klick zeigt den Platzhalter an der Stelle", (await text(".block--luecke.aktiv")) === "1 Bild – Inhalt wird nicht geprüft" && await imBlick(".block--luecke.aktiv") && await p.evaluate(() => document.querySelector(".block--luecke.aktiv").previousElementSibling.textContent.includes("Henrike Seefeld")));

    g.abschnitt("Dateiname");
    await laden("Arztbrief_Ludwig_Brandstätter_030-23125123.txt");
    await p.locator(".wert", { hasText: "030-23125123" }).last().locator(".sprung").click();
    g.pruefe("Treffer im Dateinamen: Fundstelle, Hervorhebung über der Zusammenfassung", (await text("#liste")).includes("Dateiname") && await text("#dateiname mark.aktiv") === "030-23125123");

    g.abschnitt("Nichts gefunden");
    for (const n of ["harmlos.txt", "ohne-angaben.jpg"]) {
      await laden(n);
      g.pruefe(`${n}: vorgegebener Satz, nie „keine Daten“`, await text("#summe") === NICHTS && await p.isHidden("#listenbereich") && !/keine (personenbezogenen )?daten|ist anonym/i.test(await p.innerText("main")));
    }

    g.abschnitt("Fehlerfälle");
    for (const [n, muster] of [["leer.txt", /^Die Datei ist leer\.$/], ["beschaedigt.docx", /beschädigt/], ["beschaedigt.pdf", /beschädigt/]]) {
      await laden(n);
      g.pruefe(n, muster.test(await text("#fehler")) && await p.isHidden("#ergebnis"), await text("#fehler"));
    }
    await laden("", { name: "tabelle.xlsx", mimeType: "", buffer: Buffer.from("PK\x03\x04 quatsch") });
    g.pruefe("anderes Format: mögliche Formate genannt", /\.docx/.test(await text("#fehler")) && /PDF/.test(await text("#fehler")), await text("#fehler"));
    await laden("brief.txt");
    g.pruefe("nach Fehlern geht es weiter", await p.isHidden("#fehler") && /^10 Hinweise/.test(await text("#summe")));

    g.abschnitt("Große Datei im Worker");
    await p.evaluate(() => {
      window.__pause = 0; let alt = performance.now();
      window.__uhr = setInterval(() => { const n = performance.now(); window.__pause = Math.max(window.__pause, n - alt); alt = n; }, 10);
      window.__werte = []; const b = document.getElementById("balken");
      new MutationObserver(() => window.__werte.push(b.value)).observe(b, { attributes: true });
    });
    // Über 2 MB: Prüfung in Stücken, mit laufendem Fortschritt
    await p.setInputFiles("#dateiwahl", join(FIX, "sehr-gross.txt"));
    await p.waitForFunction(() => window.__werte.some((w) => w > 0 && w < 1), null, { timeout: 30_000 });
    const waehrend = await p.evaluate(() => window.__pause);
    g.pruefe("Seite bleibt während der Prüfung bedienbar, Fortschritt läuft", waehrend < 400, `längste Pause ${Math.round(waehrend)} ms`);
    await p.click("#abbrechen");
    await p.waitForTimeout(1500);
    g.pruefe("Abbrechen: kein Ergebnis mehr", await p.isHidden("#ergebnis") && await p.isHidden("#fortschritt"));
    // Während der Prüfung umschalten: Das Ergebnis passt zum letzten Stand des Schalters
    await p.setInputFiles("#dateiwahl", join(FIX, "gross.txt"));
    await p.click(".schalter");
    await p.waitForSelector("#ergebnis:not([hidden]):not([inert])", { timeout: 30_000 });
    g.pruefe("Umschalten während der Prüfung", /^Person \(Patient/.test(await text(".art h3")), await text(".art h3"));
    await p.click(".schalter");
    await laden("gross.txt");
    g.pruefe("fertig geprüft", /^33 Hinweise/.test(await text("#summe")), await text("#summe"));
    const letzte = p.locator(".wert", { hasText: "Ottokar Wiesengrund" });
    await letzte.locator(".sprung").first().click();
    await letzte.locator(".stelle .sprung").last().click();
    g.pruefe("Sprung ans Ende (andere Vorschauseite)", (await p.locator("mark.aktiv").textContent()).includes("Wiesengrund") && await imBlick("mark.aktiv"), await text("#blattStand"));

    g.abschnitt("Ziehen und Ablegen, Tastatur");
    const ablegen = (n) => p.evaluate((anzahl) => {
      const t = new DataTransfer();
      for (let i = 0; i < anzahl; i++) t.items.add(new File(["Patient: Konrad Ulmenhof, geb. 14.03.1958"], `n${i}.txt`));
      document.body.dispatchEvent(new DragEvent("drop", { dataTransfer: t, bubbles: true, cancelable: true }));
    }, n);
    await ablegen(2);
    g.pruefe("mehrere Dateien: Hinweis", /nur eine Datei/.test(await text("#fehler")));
    await ablegen(1);
    await p.waitForSelector("#ergebnis:not([hidden])");
    g.pruefe("Ablegen startet die Prüfung", (await text("#liste")).includes("Konrad Ulmenhof"));
    // Nur mit der Tastatur: von der Zusammenfassung zum ersten Treffer, auslösen, abhaken
    const wege = [];
    for (let i = 0; i < 12; i++) {
      await p.keyboard.press("Tab");
      const a = await p.evaluate(() => { const e = document.activeElement, k = getComputedStyle(e.closest(".knopf") ?? e); return { k: e.className || e.type, rahmen: k.outlineStyle !== "none" && parseFloat(k.outlineWidth) >= 2 }; });
      wege.push(a);
      if (a.k === "sprung") break;
    }
    g.pruefe("Treffer mit Tab erreichbar, Fokus immer sichtbar", wege.at(-1).k === "sprung" && wege.every((w) => w.rahmen), JSON.stringify(wege));
    await p.keyboard.press("Enter");
    g.pruefe("Enter springt zur Stelle", await p.locator("mark.aktiv").count() === 1);
    await p.keyboard.press("Tab");
    await p.keyboard.press("Space");
    g.pruefe("Leertaste hakt ab", /^1 von /.test(await text("#stand")));
    g.pruefe("Liste ist gegliedert (Überschrift je Art, Listen, benannte Kästchen)", await p.evaluate(() => [...document.querySelectorAll(".art")].every((a) => a.querySelector("h3") && a.querySelector("ul.werte > li")) && [...document.querySelectorAll(".haken input")].every((i) => i.getAttribute("aria-label").startsWith("kein Personenbezug: "))));

    g.abschnitt("Netz und CSP");
    const spaeter = /* edge: = Download-Fenster des Browsers */ anfragen.slice(vorher).filter((u) => !/^(blob|edge):/.test(u));
    g.pruefe("nach dem Laden kein einziger Netzwerkzugriff", spaeter.length === 0 && !s.protokoll.some((x) => x.status === 0), spaeter.join());
    g.pruefe("Browser sperrt Verbindungen", await p.evaluate(() => fetch("/").then(() => false, () => true)));
    g.pruefe("keine CSP-Verstöße im Betrieb", (await p.evaluate(() => window.__csp)).filter((v) => !v.startsWith("connect-src")).length === 0, (await p.evaluate(() => window.__csp)).join());
    const eigene = meldungen.filter((m) => !/connect-src|Refused to connect|Failed to fetch|violates the following Content Security/i.test(m));
    g.pruefe("keine Fehler in der Konsole", eigene.length === 0, eigene.join(" | "));

    // Wortlisten nicht ladbar: verständliche Meldung statt „nichts gefunden“
    s.gesperrt = false;
    const p2 = await kontext.newPage();
    // Eine fehlende Liste genügt: die Berufe
    await p2.route(/assets\/berufe-wikidata/, (r) => r.abort());
    await kontext.route(/assets\/berufe-wikidata/, (r) => r.abort());
    await p2.goto(s.url);
    await p2.setInputFiles("#dateiwahl", join(FIX, "brief.txt"));
    await p2.waitForSelector("#fehler:not([hidden])", { timeout: 20_000 });
    g.pruefe("Wortlisten fehlen: Meldung, kein Ergebnis", await p2.isHidden("#ergebnis"), await p2.textContent("#fehler"));
  } catch (e) {
    g.pruefe(`Ablauf abgebrochen: ${e.message.split("\n")[0]}`, false, e.stack);
  } finally {
    await browser.close();
    await s.schliessen();
  }
  return g;
}
