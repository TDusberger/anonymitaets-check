// Aussehen bei 375, 768 und 1280 px mit vielen Treffern: Überlauf, Kontrast, Zielgrößen, Kopf- und Fußzeile.
// Bildschirmfotos liegen danach unter tests/.tmp/ansicht.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { QUELLEN } from "personendaten-erkennung/quellen";
import { QUELLEN_GELADEN } from "../src/wortlisten.ts";
import { browserStarten, FIX, gruppe, kontrastMaengel, TMP } from "./hilfen.mjs";
import { serverStarten } from "./vercel-server.mjs";

export async function ausfuehren() {
  const g = gruppe("Ansicht: 375, 768 und 1280 px, Kontrast");
  const s = await serverStarten(), browser = await browserStarten(), ordner = join(TMP, "ansicht");
  mkdirSync(ordner, { recursive: true });
  try {
    await Promise.all([375, 768, 1280].map(async (breite) => {
      // Dunkles System: Die Seite muss trotzdem hell bleiben
      const p = await browser.newPage({ viewport: { width: breite, height: breite === 375 ? 812 : 900 }, colorScheme: "dark" });
      await p.goto(s.url);
      await p.waitForSelector("html[data-bereit]", { state: "attached", timeout: 30_000 });
      const pruefen = async (was) => {
        const breiter = await p.evaluate(() => [...document.querySelectorAll("body *")].filter((e) => !e.closest(".vorschau__inhalt, .unsichtbar, .lizenztext, dialog") && e.checkVisibility() && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.className || e.tagName).slice(0, 5));
        g.pruefe(`${breite} px, ${was}: kein seitlicher Überlauf`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth) && !breiter.length, breiter.join());
        const k = await p.evaluate(kontrastMaengel);
        g.pruefe(`${breite} px, ${was}: Kontrast AA`, k.maengel.length === 0 && k.anzahl > 10, `${k.anzahl} Texte, kleinster ${k.minimum.toFixed?.(2) ?? k.minimum}:1 ${JSON.stringify(k.maengel.slice(0, 3))}`);
        await p.screenshot({ path: join(ordner, `${breite}-${was}.png`), fullPage: breite === 375 && was !== "viele" });
      };
      await pruefen("start");
      // Gemeinsamer Seitenrahmen und Fußzeile aus dem Kopf-Modul (Auftrag 13/14 dusberger-com)
      const r = await p.evaluate(() => {
        const f = document.querySelectorAll("footer"), fuss = document.querySelector("footer.dk-fuss"), fr = fuss?.getBoundingClientRect();
        const h1 = document.querySelector("main h1.dk-seitentitel")?.getBoundingClientRect(), m = document.querySelector("main.dk-inhalt").getBoundingClientRect();
        const links = [...(fuss?.querySelectorAll(".dk-fuss__link") ?? [])].map((a) => a.textContent.trim());
        return { anzahl: f.length, fussUnten: fr && Math.round(fr.bottom + scrollY), fussHoehe: fr && Math.round(fr.height), seite: document.documentElement.scrollHeight, vh: innerHeight,
          main: Math.round(m.width), h1: h1 && [Math.round(h1.left), Math.round(h1.top)], titel: h1 && getComputedStyle(document.querySelector("main h1")).fontSize, links,
          quellcode: fuss?.querySelector("a[href='https://github.com/TDusberger/anonymitaets-check']")?.textContent };
      });
      g.pruefe(`${breite} px: genau eine Fußzeile, die gemeinsame (dk-fuss), Links Impressum, Datenschutz, Quellcode (MIT), Lizenzen`,
        r.anzahl === 1 && r.quellcode === "Quellcode (MIT)" && r.links.join("|") === "Impressum|Datenschutz|Quellcode (MIT)|Lizenzen", JSON.stringify(r.links));
      g.pruefe(`${breite} px: Fußzeile unten am Fenster bzw. am Seitenende (nicht fixiert)`, Math.abs(r.fussUnten - Math.max(r.vh, r.seite)) <= 1, JSON.stringify(r));
      if (breite === 1280) g.pruefe("1280 px: Inhaltsbreite 960 px, Titel 40 px an derselben Stelle wie in den anderen Werkzeugen (184/100), Fußzeile höchstens 60 px",
        r.main === 960 && r.titel === "40px" && r.h1?.[0] === 184 && r.h1?.[1] === 100 && r.fussHoehe <= 60, JSON.stringify(r));
      if (breite === 375) g.pruefe("375 px: Seitenrand 16 px", r.h1?.[0] === 16, JSON.stringify(r.h1));
      g.pruefe(`${breite} px: heller Grund auch bei dunklem System`, await p.evaluate(() => getComputedStyle(document.body).backgroundColor) === "rgb(242, 243, 242)");
      for (const [was, datei] of [["viele", "viele.docx"], ["stufen", "stufen.txt"], ["voll", "vollstaendig.docx"], ["pdf", "brief.pdf"], ["zweifel", "tabellen/wieLeerzeichen.pdf"], ["ungeprueft", "bilder.pdf"], ["teile", "ungeprueft.docx"], ["bild", "foto.jpg"], ["fehler", "leer.txt"]]) {
        await p.setInputFiles("#dateiwahl", join(FIX, datei));
        await p.waitForFunction(() => document.getElementById("fortschritt").hidden, null, { timeout: 60_000 });
        if (was === "pdf") await p.waitForSelector(".blatt canvas");
        if (was === "viele") {
          await p.locator(".sprung[aria-expanded]").first().click();
          await p.locator(".haken input").nth(1).check();
          const klein = await p.$$eval("main button, .haken", (l) => l.filter((e) => e.checkVisibility()).map((e) => [e.textContent.slice(0, 20), e.getBoundingClientRect()]).filter(([, r]) => r.width < 24 || r.height < 24).map(([t]) => t));
          g.pruefe(`${breite} px: Bedienelemente mindestens 24 px`, klein.length === 0, klein.join());
        }
        if (was === "viele") {
          await p.evaluate(() => { const r = document.getElementById("listenbereich").getBoundingClientRect(); scrollBy({ top: r.top + r.height / 2, behavior: "instant" }); });
          await p.waitForTimeout(400);
          await p.screenshot({ path: join(ordner, `${breite}-mitte.png`) });
          const m = await p.locator(".mitlaufend").boundingBox(), h = breite === 375 ? 812 : 900;
          g.pruefe(`${breite} px: Hinweis mitten in der Liste sichtbar, höchstens 60 px hoch`, m.y > h / 2 && m.y + m.height <= h + 1 && m.height <= 60, JSON.stringify(m));
          await p.locator(".art .sprung").nth(60).focus();
          const verdeckt = await p.evaluate(() => document.activeElement.getBoundingClientRect().bottom > document.querySelector(".mitlaufend").getBoundingClientRect().top + 1);
          g.pruefe(`${breite} px: Hinweis verdeckt den Fokus nicht`, !verdeckt);
          await p.evaluate(() => document.getElementById("ergebnis").scrollIntoView({ behavior: "instant" }));
        }
        if (was === "zweifel") {
          await p.locator(".art--zweifel .sprung").click();
          await p.waitForSelector(".zweifelmarke.aktiv");
          const r = await p.locator(".zweifelmarke").boundingBox(), h = breite === 375 ? 812 : 900;
          g.pruefe(`${breite} px: Klick zeigt die zweifelhafte Tabelle im Fenster`, r.y > 0 && r.y + r.height <= h, JSON.stringify(r));
          await p.screenshot({ path: join(ordner, `${breite}-zweifel-fenster.png`) });
        }
        if (was === "voll" || was === "pdf") {
          await p.locator(".wert button.sprung:not([aria-expanded])").first().click();
          await p.waitForSelector(".aktiv");
          const r = await p.locator(".aktiv").first().boundingBox();
          g.pruefe(`${breite} px, ${was}: Klick zeigt die Stelle im Fenster`, !!r && r.y > 0 && r.y + r.height <= (breite === 375 ? 812 : 900), JSON.stringify(r));
        }
        await pruefen(was);
      }
      if (breite < 900) {
        await p.setInputFiles("#dateiwahl", join(FIX, "brief.txt"));
        await p.waitForSelector("#ergebnis:not([hidden])");
        await p.locator(".wert button.sprung:not([aria-expanded])").first().click();
        await p.click("#zurListe");
        g.pruefe(`${breite} px: „Zur Liste“ führt zurück`, await p.evaluate(() => { const r = document.getElementById("listenbereich").getBoundingClientRect(); return document.activeElement.id === "listenTitel" && r.top >= 0 && r.top < 200; }));
      }
      if (breite === 1280) {
        g.pruefe("Kopfleiste und Menü-Schalter", await p.isVisible(".dk-kopf .dk-marke"));
        await p.click("#lizenzen > summary");
        await p.waitForTimeout(500);
        const f = await p.textContent(".dk-fuss");
        g.pruefe("Fußzeile: Lizenzen (mit Wortlisten aus personendaten-erkennung), Quellcode, Impressum, Datenschutz",
          ["pdf.js", "fflate", "Inter", "Outfit", "personendaten-erkennung", "Quellcode (MIT)", "Impressum", "Datenschutz"].every((x) => f.includes(x)));
        const beruf = p.locator("#lizenzen li", { hasText: "Berufsbezeichnungen" });
        g.pruefe("Lizenzen: Berufeliste mit Quelle Wikidata und CC0", /Wikidata.*Creative Commons Zero 1\.0/s.test(await beruf.textContent()) && await beruf.locator('a[href="https://creativecommons.org/publicdomain/zero/1.0/deed.de"]').count() === 1);
        g.pruefe("Lizenzen: nur ausgelieferte Wortlisten, kein Fachlexikon", await p.locator("#lizenzen li").count() === 6 + QUELLEN_GELADEN.length && QUELLEN_GELADEN.length === QUELLEN.length - 2 && !/Wiktionary|Medizinisch-biologische/.test(f) && /OpenThesaurus/.test(f));
        await pruefen("lizenzen");
      }
      await p.close();
    }));
    // Auftrag 15 (dusberger-com): Ablage wie metadaten/pdf-zu-bild, nach der Wahl flach; Fußzeile bei Full HD sichtbar
    for (const [breite, hoehe] of [[1920, 940], [1280, 800]]) {
      const p = await browser.newPage({ viewport: { width: breite, height: hoehe } });
      await p.goto(s.url);
      await p.evaluate(() => document.fonts.ready);
      const a = await p.evaluate(() => {
        const ab = document.getElementById("ablage"), cs = getComputedStyle(ab), r = ab.getBoundingClientRect();
        return { fussUnten: Math.round(document.querySelector("footer.dk-fuss").getBoundingClientRect().bottom + scrollY), vh: innerHeight,
          rahmen: `${cs.borderTopWidth} ${cs.borderTopStyle}`, hoehe: Math.round(r.height), breite: Math.round(r.width), inhalt: Math.round(document.querySelector("main .dk-seitenkopf").getBoundingClientRect().width),
          symbol: !!ab.querySelector(".ablage__icon svg"), titel: ab.querySelector(".ablage__titel")?.textContent, knopf: document.getElementById("dateiLabel").textContent.trim(),
          chips: [...document.querySelectorAll(".formate .etikett")].map((e) => e.textContent), lokal: document.querySelector(".lokal")?.textContent.trim() };
      });
      g.pruefe(`${breite} × ${hoehe}: Fußzeile der Startansicht ohne Scrollen vollständig sichtbar`, a.fussUnten <= a.vh, JSON.stringify(a));
      if (breite === 1920) {
        g.pruefe("Ablage wie metadaten/pdf-zu-bild: gestrichelter Rahmen, Symbol, „Datei hierher ziehen oder auswählen“, Knopf, Formate-Chips, „Ihre Dateien verlassen den Rechner nicht.“",
          a.rahmen === "2px dashed" && a.symbol && a.titel === "Datei hierher ziehen oder auswählen" && a.knopf === "Datei auswählen" && a.chips.join() === "Text,PDF,Word,Bilder"
          && a.lokal === "Ihre Dateien verlassen den Rechner nicht." && a.breite === a.inhalt && a.hoehe >= 200, JSON.stringify(a));
        await p.waitForSelector("html[data-bereit]", { state: "attached", timeout: 30_000 });
        await p.setInputFiles("#dateiwahl", join(FIX, "brief.txt"));
        await p.waitForSelector("#ergebnis:not([hidden])");
        const k = await p.evaluate(() => ({ hoehe: Math.round(document.getElementById("ablage").getBoundingClientRect().height), info: document.getElementById("dateiinfo").textContent,
          weg: [".formate", ".lokal", "#formate"].every((x) => !document.querySelector(x).checkVisibility()) }));
        g.pruefe("Nach der Wahl: Ablage als schmale Zeile mit Dateiname, Chips und Hinweis ausgeblendet", k.hoehe <= 90 && k.info === "brief.txt" && k.weg, JSON.stringify(k));
      }
      await p.close();
    }
  } catch (e) {
    g.pruefe(`Ablauf abgebrochen: ${e.message.split("\n")[0]}`, false, e.stack);
  } finally {
    await browser.close();
    await s.schliessen();
  }
  return g;
}
