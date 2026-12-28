# Bericht: Anonymitäts-Check, Auftrag 05 (28.12.2026)

Das Werkzeug läuft mit personendaten-erkennung v1.4.0, 319 von 319 Prüfungen bestanden. Sicherheitsstufen, der Schalter „Medizinische Unterlagen“ und die Prüfung in einem Aufruf sind umgesetzt. Nr. 19 ist erledigt. Nichts ist committet, am Paket wurde nichts geändert.

## Umgesetzt

**1. Paket.** `package.json`, `package-lock.json` und die installierte Fassung stehen auf v1.4.0 (Commit `471cd77`, gleich dem Tag). Der Versionstest ist angepasst. Neue Wortlisten oder Lizenzen gibt es nicht.

**2. Sicherheit.**
- Jeder Treffer im Dokument trägt ein Etikett, „unsicher“ ist deutlich gelb. In jeder Gruppe stehen sichere Werte vor unsicheren.
- Ein zweiter Filter wählt nach Stufe und lässt sich mit dem Filter nach Art verbinden. Ohne Filter ist alles zu sehen.
- Unter der Trefferzahl steht zum Beispiel „Davon 4 unsicher – bitte besonders prüfen.“
- CSV und Text enthalten die Stufe. In der CSV steht die Spalte „Sicherheit“ vor „Bewertung“.
- Kommt ein Wert mehrfach vor, zeigt die Zeile die sicherste Stufe, aufgeklappt hat jede Stelle ihre eigene.
- Versteckte Angaben (Metadaten) und „Nicht geprüft“ haben keine Stufe. Bei gewähltem Stufenfilter erscheinen sie deshalb nicht.

**3. Kontext.**
- Der Schalter steht unter dem Dateifeld und ist beim Öffnen der Seite aus. Er wird nicht gespeichert.
- Umschalten prüft neu, ohne die Datei neu zu lesen. Häkchen, Filter und Seite der Vorschau bleiben erhalten.
- Bezeichnungen: „Person“ im allgemeinen, „Person (Patient, Betroffene)“ im medizinischen Kontext. Nennt ein Text ausdrücklich eine „Patientin“, heißt die Art auch im allgemeinen Kontext „Person (Patient)“.
- **Der Kontext ändert auch, was gefunden wird:** Stationen ohne das Wort „Station“ („auf der 3a“) erkennt das Paket nur im medizinischen Kontext. Darauf weist der Text am Schalter hin.

**4. Ein Aufruf je Dokument.** Die Stückelung in 100 KB und die eigene Namens-Nachsuche sind entfernt. Weil 5 MB dichter Text über 5 s braucht, läuft Text über 2 MB als Sitzung des Pakets in Stücken von etwa 1 MB. Geteilt wird nur an Absatzenden, nie in Tabellen. Tests prüfen das mit einer Tabelle über der Schnittstelle und mit einer CSV über 2 MB.

**5. Nr. 19.** Ein einzelner Wert unter einem Tabellenkopf wird jetzt immer gemeldet, meist als unsicher. Geprüft mit erzeugten PDFs in der Oberfläche, Einzelheiten in [ERKENNUNG-RUECKMELDUNG.md](ERKENNUNG-RUECKMELDUNG.md).

## Laufzeit

Gemessen in Edge auf diesem Rechner, von der Dateiwahl bis zum Ergebnis, mit erfundenem Text (`tests/laufzeit.mjs`):

| Text | 400 KB | 2 MB | 5 MB |
|---|---|---|---|
| Fließtext mit wenigen Angaben | 0,5 s | 1,8 s | 3,6 s |
| Dicht gefüllte Briefe (279.000 Treffer bei 5 MB) | 0,6 s | 2,7 s | 10,6 s |
| CSV-Tabelle (491.000 Treffer bei 5 MB) | 1,0 s | 4,5 s | 13,6 s |

- **Dichter Text über 2 MB** dauert trotz Sitzung länger als 5 s. Die Sitzung verkürzt die Zeit nicht, zeigt aber Fortschritt und lässt sich zwischendurch abbrechen.
- **Tabellen** laufen immer in einem Aufruf. Der Balken zeigt dann keinen Anteil, und nach „Abbrechen“ rechnet der Worker noch zu Ende. Eine neue Datei wartet so lange.
- **Grenze der Sitzung:** Wird ein Name erst in einem späteren Stück erkannt, fehlt er in früheren Stücken. Das betrifft nur Text über 2 MB.
- **Bedienbarkeit:** Bei 5 MB stockt die Seite bei der Übergabe des Ergebnisses kurz, im Extremfall (CSV) 1,9 s.

## Testergebnisse

| Gruppe | Ergebnis |
|---|---|
| Kern: Treffer, Stufen, Kontext, Stücke, Fälle der Rückmeldung in beiden Kontexten, Export | 149 von 149 |
| Build, CSP, Icons, Kopf-Modul, Fassung des Pakets | 10 von 10 |
| Seite in Edge: Bedienung, Filter, Umschalten, Worker, keine Netzwerkzugriffe | 70 von 70 |
| Ansicht bei 375, 768 und 1280 px, Kontrast AA | 90 von 90 |

Damit die Fußzeile in der Startansicht bei 1280 × 800 sichtbar bleibt, ist das Dateifeld in niedrigen Fenstern (bis 860 px) etwas flacher und der Dauerhinweis etwas kleiner gesetzt.

Weiterhin nicht getestet: von Microsoft Word selbst gespeicherte Dateien, echte iPhone-Fotos, Firefox, Safari, Screenreader.

## Offene Punkte

1. **Leere Zellen in PDF-Tabellen** (eigener Auftrag). Sind mehrere Zellen gefüllt und eine leer, verrutschen die Spalten. Die Werte erscheinen dann mit falscher Art und trotzdem als „sicher“, zum Beispiel eine Fallnummer als Zimmer.
2. **Falsche Fehlermeldung beim Wechsel zwischen PDFs.** *(Behoben, siehe Nachtrag am Ende.)* Wer nach einer PDF die nächste wählt, bekommt manchmal „Die Datei konnte nicht gelesen werden. Vielleicht ist sie beschädigt.“ Der vorige Bericht hielt das ab 400 ms Abstand für ausgeschlossen. Das stimmt nicht: Es trat jetzt bei 2 von 18 PDFs mit 600 ms Abstand auf. Ursache ist weiterhin, dass `schliessen()` in `src/main.ts` das Schließen der vorigen PDF nicht abwartet. Der Fehler ist älter als dieser Auftrag und nicht behoben. Auch die Tests können dadurch vereinzelt scheitern.
3. **`npm audit`** meldet zwei Einträge („high“) im Testwerkzeug, das nicht ausgeliefert wird.

## Nachtrag: Wechsel zwischen PDFs (28.12.2026)

Der offene Punkt 2 ist behoben. 327 von 327 Prüfungen bestanden, nichts ist committet.

**Ursache.** Alle PDFs teilen sich einen pdf.js-Worker. Die nächste PDF wurde geöffnet, während die vorige noch geschlossen wurde. pdf.js lehnt das ab. Beim Prüfen fiel ein zweiter Fall auf: War die vorige PDF selbst noch beim Öffnen, riss ihr Schließen die neue mit, und die Seite blieb ohne Ergebnis hängen.

**Lösung.**
- `pdfOeffnen()` in `src/format/pdf.ts` lässt immer nur eine PDF zu. Die nächste wartet, bis die vorige ganz geschlossen ist. pdf.js bricht dabei laufende Zeichen- und Textaufgaben ab und wartet auf ihr Ende.
- `schliessen()` in `src/main.ts` löst das Schließen sofort aus, auch mitten im Öffnen. Jede Datei hat dafür ihr eigenes Abbruchsignal. Meldungen einer alten Datei werden verworfen.
- Antwortet der Worker beim Schließen 5 s lang nicht, wird er durch einen neuen ersetzt, damit die Seite nicht hängen bleibt. Dieser Notfall ist nicht getestet.

**Test.** Die neue Gruppe `tests/wechsel.test.mjs` öffnet je 30 PDFs mit 0, 100 und 600 ms Abstand nach dem Ergebnis. Dazu kommen 0, 20, 100 und 600 ms Abstand, ohne auf das Ergebnis zu warten. Es gab nie eine Fehlermeldung und immer das richtige Ergebnis. Gegenprobe: Mit der alten Fassung scheitern 5 der 8 Prüfungen.

**pdf-zu-bild** (nur gelesen, ausprobiert an einer Kopie außerhalb des Projekts): Dort wartet das Öffnen bereits auf das Schließen der vorigen PDF, höchstens 3 s. In 150 Wechseln trat kein Fehler auf. Im Code bleiben zwei Lücken, die ich nicht auslösen konnte:
- Wird eine PDF gewählt, während die vorige noch geöffnet wird, teilen sich beide den Worker, und das Schließen der alten kann die neue treffen.
- `pdfLaden()` in `src/main.ts` prüft bei einem Fehler nicht, ob er zur aktuellen Datei gehört. Die Meldung einer alten PDF könnte bei der neuen erscheinen.
