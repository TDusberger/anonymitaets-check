# Bericht: Anonymitäts-Check, Auftrag 02 (27.12.2026)

Alle vier Punkte sind umgesetzt, 228 von 228 Prüfungen bestanden. Nichts ist committet, an den anderen Projekten und am Paket wurde nichts geändert.

## Umgesetzt

**1. Icons.** `favicon.svg`, `favicon.ico` und `apple-touch-icon.png` (Lupe mit Person) sind nach LIESMICH.md übernommen, samt HTML-Kopf, Cache-Regel, Pflichtliste der Build-Prüfung und Tests.

**2. Nicht geprüfte Inhalte.** Sie bilden die eigene Gruppe „Nicht geprüft“ am Ende der Liste, zum Beispiel „Seite 3: 2 Bilder – Inhalt wird nicht geprüft“.
- **PDF:** Bilder auf jeder Seite, auch neben Text, dazu Bilder in Stempeln und angehängte Dateien.
- **Word:** Bilder, SmartArt, Diagramme, eingefügte Teildokumente und eingebettete Objekte, auch in Tabellen, Kopfzeilen und Kommentaren. Gelöschte, aber noch enthaltene Bilder sind eigens benannt.
- **Zusammenfassung:** Direkt unter der Trefferzahl steht etwa „Nicht geprüft: 3 Bilder, 1 Diagramm. Bitte selbst ansehen.“ Das gilt auch bei null Treffern.
- **Vorschau:** Ein Klick umrahmt die Bilder auf der PDF-Seite. In Word steht an der Stelle ein Platzhalter.
- Die Gruppe ist filterbar und in beiden Exporten enthalten.

So wird in PDFs gezählt: Bilder unter 8 Punkt (rund 3 mm) gelten als Aufzählungszeichen oder Linien und fehlen. Ein in Streifen zerlegtes Bild zählt als eines.

**3. Dateiname.** Er wird mitgeprüft, Fundstelle „Dateiname“. Unterstriche zählen dabei als Leerzeichen. Namen, die im Dokument vorkommen, werden auch im Dateinamen erkannt. Ein Klick hebt die Stelle im Dateinamen über der Zusammenfassung hervor. Das gilt auch für Bilddateien.

**4. Dauerhinweis.** Der ausführliche Hinweis oben bleibt. Zusätzlich läuft am unteren Fensterrand der Listenspalte die Zeile „Automatische Prüfung: Sie kann Angaben übersehen.“ mit und bleibt am Listenende stehen. Oben hätte sie sich mit der einblendenden Kopfleiste überlagert. Sie verdeckt weder die Vorschau noch das Element mit dem Tastaturfokus.

## Fehler aus Version 1 behoben

Angehängte Dateien in PDFs wurden nie gemeldet, obwohl der erste Bericht das behauptete. Der neue Test hat es aufgedeckt.

## Testergebnisse

| Gruppe | Ergebnis |
|---|---|
| Kern: Treffer, Fundstellen, nicht Geprüftes, Dateiname, Export | 89 von 89 |
| Build, CSP, Icons, Prüfsumme des Kopf-Moduls | 9 von 9 |
| Seite in Edge: Bedienung, Worker, keine Netzwerkzugriffe | 58 von 58 |
| Ansicht bei 375, 768 und 1280 px, Kontrast AA | 72 von 72 |

- **Gegenprobe von Hand:** Erfundene Dokumente mit vier Bildern aus python-docx und LibreOffice (.docx und PDF) ergaben jeweils die richtige Zahl, in Word auch die richtigen Fundstellen.
- **Tempo:** Eine PDF mit 40 gescannten Seiten (85 MB) war in 0,7 Sekunden fertig.
- **Weiterhin nicht getestet:** Dateien, die Microsoft Word selbst gespeichert hat (SmartArt und Diagramme sind nur mit nachgebauten Dateien geprüft), echte iPhone-Fotos, Firefox, Safari, Screenreader.

## Grenzen

- Bilder, SmartArt, Diagramme und eingebettete Dateien werden gezählt, nicht gelesen.
- Als Linien gezeichnete Unterschriften, Schriftzüge und Grafiken in PDFs sind keine Bilder und fehlen in der Zählung.
- Bilder, die einander genau berühren und gleich breit oder hoch sind, zählen in PDFs als eines.
- In Word steht unter „Ohne feste Stelle“, was keiner Fundstelle zuzuordnen ist, etwa die Excel-Daten eines Diagramms.
- Die Erkennung übersieht Angaben und meldet falsch, siehe [ERKENNUNG-RUECKMELDUNG.md](ERKENNUNG-RUECKMELDUNG.md) (neu: Nr. 17). Am schwersten wiegt weiterhin Nr. 1, die Tabelle mit übersehener Personal- und Fallnummer.
- PDFs mit falsch hinterlegten Umlauten werden gemeldet, Namen darin können abgeschnitten sein.

## Bibliotheken

Keine neuen. Ausgeliefert werden pdfjs-dist 6.5.438 (Apache-2.0), fflate 0.8.4 (MIT), personendaten-erkennung 1.2.0 (MIT, Wortlisten mit eigenen Lizenzen) sowie Inter und Outfit (SIL OFL 1.1). `dist/` umfasst 26 Dateien mit 3897 KB.

## Doppelte Logik

| Datei hier | Herkunft |
|---|---|
| `src/metadaten/` ohne `heic.ts`, rund 840 Zeilen | metadaten, auf das Lesen gekürzt |
| `src/format/pdftext.ts`, Glyphenbreiten in `src/format/pdf.ts` | pdf-zu-bild |
| `scripts/interne-begriffe.mjs`, `src/workerMuster.ts`, `tests/vercel-server.mjs`, Kontrastprüfung | pdf-zu-bild |
| `src/gemeinsam/kopf/` | dusberger-com, Kopie mit Prüfsumme |

Korrekturen an den Vorlagen müssen hier von Hand nachgezogen werden.

## Offene Punkte

1. **Kopf-Modul:** In dusberger-com liegt eine neuere, noch nicht committete Fassung mit gemeinsamer Fußzeile und Seitenrahmen. Sie ist hier nicht übernommen, das gehört zu kopf-verteilen. Der Vergleich mit dusberger-com ist im Test deshalb nur noch eine Auskunft; die Prüfsumme der eigenen Kopie bleibt Pflicht.
2. **GitHub-Repository anlegen:** Der Link „Quellcode (MIT)“ führt bis dahin ins Leere.
3. Eintrag in `apps.ts`, wie besprochen separat.
4. Prüfen, ob Impressum und Datenschutzerklärung auf dusberger.com auch check.dusberger.com abdecken.
5. `npm audit` meldet zwei Lücken („high“) in `path-to-regexp`. Das Paket steckt nur im Testwerkzeug und wird nicht ausgeliefert.
