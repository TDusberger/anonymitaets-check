# Bericht: Anonymitäts-Check, Auftrag 04 (28.12.2026)

Das Werkzeug läuft mit personendaten-erkennung v1.3.1, 284 von 284 Prüfungen bestanden. Die Lücke bei leeren Tabellenzellen (Nr. 18) ist in CSV, Word, .txt und .md geschlossen. In PDF-Tabellen fehlen Werte aus halbleeren Zeilen weiterhin (Nr. 19). Nichts ist committet, am Paket wurde nichts geändert.

## Umgesetzt

**1. Paket.** `package.json`, `package-lock.json` und die installierte Fassung stehen auf v1.3.1 (Commit `04f76c1`, gleich dem Tag). Ein neuer Test vergleicht alle drei. Wird künftig nur `package.json` geändert, schlägt er an. Neue Wortlisten oder Lizenzen bringt v1.3.1 nicht mit.

**2. Platzhalter entfernt.** Das „–“ für leere Zellen ist in CSV und Word weg. Nr. 18 ist ein fester Test für CSV, Word, .txt und .md, jeweils mit Fundstelle.

**3. Grenze bei PDF.** Die Zeilen nach einer halbleeren Zeile stimmen jetzt, das prüft ein neuer Test mit einer Tabellen-PDF. Der Wert in der halbleeren Zeile selbst fehlt dagegen oft ganz:

| Einziger Wert der Zeile | Im Check |
|---|---|
| Station, Zimmer, Fall-, Personal-, Konto- oder Telefonnummer | **fehlt** |
| Name mit unbekanntem Vornamen | **fehlt** |
| Geburtsdatum | erscheint als „Datum“ |
| Name mit bekanntem Vornamen | erscheint als „Person (andere)“ |
| Nachname, der auch Ort ist | erscheint als „Ort“ |
| Versichertennummer, E-Mail | richtig |

Sind mehrere Zellen gefüllt und eine leer, verrutschen in PDFs die Spalten: Die Werte erscheinen, teils mit falscher Art. Beides steht als Nr. 19 in [ERKENNUNG-RUECKMELDUNG.md](ERKENNUNG-RUECKMELDUNG.md), mit Vorschlägen für das Paket und für die Werkzeuge. Geprüft wurde mit selbst erzeugten PDFs.

**4. Rückmeldung.** Nr. 18 ist als erledigt markiert, Nr. 19 ist neu. Offen sind außerdem Nr. 16 („Frau Holle“, kaum vermeidbar) und die Wünsche für v1.4.0.

## Testergebnisse

| Gruppe | Ergebnis |
|---|---|
| Kern: Treffer, Fundstellen, Typen, Fälle der Rückmeldung, Export | 128 von 128 |
| Build, CSP, Icons, Kopf-Modul, Fassung des Pakets | 10 von 10 |
| Seite in Edge: Bedienung, PDF-Tabelle, Worker, keine Netzwerkzugriffe | 62 von 62 |
| Ansicht bei 375, 768 und 1280 px, Kontrast AA | 84 von 84 |

Weiterhin nicht getestet: von Microsoft Word selbst gespeicherte Dateien, echte iPhone-Fotos, Firefox, Safari, Screenreader.

## Nebenbei gefunden, nicht behoben

**Falsche Fehlermeldung bei schnellem Wechsel zwischen PDFs.** Wer unmittelbar nach dem Ergebnis die nächste PDF wählt, bekommt manchmal „Die Datei konnte nicht gelesen werden. Vielleicht ist sie beschädigt.“ Beim zweiten Versuch klappt es. Im Test trat das bei 20 bis 150 ms Abstand je einmal in acht Wechseln auf, bei 400 ms nicht.
- **Ursache:** pdf.js schließt die vorige Datei noch, während die nächste schon geöffnet wird („PDFWorker.create - the worker is being destroyed“). `schliessen()` in `src/main.ts` wartet das Schließen nicht ab.
- **Alter:** Der Fehler hängt nicht mit v1.3.1 zusammen, der betroffene Code ist unverändert. Der neue PDF-Test wartet deshalb eine halbe Sekunde.

## Offene Punkte

1. Nr. 19: entscheiden, ob das Paket oder das Zusammensetzen des PDF-Textes (`pdftext.ts`, Kopie aus pdf-zu-bild) angepasst wird.
2. Fehlermeldung bei schnellem PDF-Wechsel beheben.
3. `npm audit` meldet wie bisher zwei Einträge („high“) zu `path-to-regexp`. Das Paket steckt nur im Testwerkzeug und wird nicht ausgeliefert.
