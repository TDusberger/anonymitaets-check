# Bericht: Anonymitäts-Check, Auftrag 10 (31.12.2026)

Das Werkzeug nutzt jetzt pdf-textaufbereitung v1.0.0 und personendaten-erkennung v1.5.4. Von allen Test-PDFs ändert sich nur eine, und zwar zum Besseren. Nr. 29 bis 32 sind erledigt. Alle 499 Prüfungen bestehen. Nichts ist committet, an den Paketen und am Anonymisierer wurde nichts geändert.

## Umgesetzt

- **Versionen:** Beide Pakete sind ausdrücklich mit Tag installiert. Der Versionstest vergleicht für beide `package.json`, Sperrdatei und installierte Fassung.
- **Eigene Aufbereitung entfernt:** `pdftext.ts`, `spalten.ts`, `zellen.ts` und `unterschneidung.ts` sind gelöscht. `src/format/pdf.ts` ruft `textebeneBauen(elemente, { breite, paare })` auf, `spaltenOhneKopf` ist nicht gesetzt. Prüfung und Vorschau bekommen dieselben Angaben.
- **Tests:** Der Vergleich mit dem Anonymisierer entfällt. Die Tests zu Tabellen und Fließtext laufen jetzt gegen das Paket.
- **Lizenz:** pdf-textaufbereitung (MIT) steht im Lizenzbereich der Seite und in der README. Die Build-Prüfung verlangt den Eintrag.
- **Rückmeldungen:** Für die Textaufbereitung gibt es TEXTAUFBEREITUNG-RUECKMELDUNG.md.

## Vergleich vor und nach dem Umbau

Verglichen habe ich Text und Lage jedes Worts auf allen 132 lesbaren Seiten, einmal nur mit den Zeichenbreiten der Seite und einmal mit Ersatzbreiten für fehlende Zeichen. Die absichtlich beschädigte PDF wird weiterhin abgelehnt.

| Datei | Abweichung | Ursache |
|---|---|---|
| `abstand2rechts.pdf` (2 pt, Station und Zimmer rechtsbündig) | Text: Die Tabelle wird jetzt erkannt. Station, Zimmer und Fallnummer erscheinen mit richtiger Art und „sicher“, vorher fehlten sie. Lage: einzelne Zellen statt zusammengefasster Stücke. | Eine Lücke, die schmaler als ein Leerzeichen ist, verhindert das Trennen im Paket nicht mehr. |

Die anderen 131 Seiten sind zeichengleich, und jedes Wort hat dieselbe Lage.

**Klick in der Oberfläche:** Bei 2, 4 und 6 pt markiert er nur die richtige Zelle. Geprüft ist das an Tabellen aus dem Testskript und erstmals auch an mit Edge gedruckten, links- und rechtsbündig. Bei den Edge-Tabellen prüft der Test gleiche Spaltenkanten und getrennte Nachbarzellen, weil die genaue Lage dort nicht vorgegeben ist.

**Laufzeit:** Das Trennen enger Spalten dauert bei 5.000 Textstücken rund 0,5 s statt 3,5 s.

## personendaten-erkennung v1.5.4

- **Nr. 29:** „Einrichtung: Sonnenhang“ wird wieder gemeldet, als unsicher.
- **Nr. 30 bis 32:** Alle Beispiele ergeben keinen Fund mehr. Ausnahme ist „Tisch“ in einer Spalte „Name“: unsicher statt sicher, so vom Paket gewollt.
- **„Name: Brecht“:** wird als unsicher gemeldet, auch in einer Spalte „Nachname“.
- **Testdateien:** Gegenüber v1.5.2 ändert sich in beiden Kontexten kein Fund. Nicht verglichen ist nur `sehr-gross.txt` (5 MB).

Weil das Paket meine früheren Sätze kannte, habe ich 83 neue geprüft: 44 mit echten Angaben und 39 als Fallen gebaute.

- **Echte Angaben:** Fünf Einrichtungen kommen neu dazu. In fünf Sätzen sind seltene Nachnamen jetzt unsicher statt sicher. Zwei mehrdeutige Sätze verlieren die Nummer: „Station 3 Tage vor Entlassung verlegt“ und „Zimmer 7 Meter Klaus“.
- **Fallen:** Falsche Treffer gehen deutlich zurück. Acht Sätze ergeben noch falsche Treffer mit „sicher“, zum Beispiel „Passwort vergessen?“ und „Fax: 2 Blatt“ (neue Nr. 33). „Einrichtung: Schreibtisch“ und „Träger: Eichenholz“ werden neu als unsicher gemeldet.
- **Übersehen:** „Das Passwort ist Nordlicht“ wird nicht gefunden (neue Nr. 34). Das war schon mit v1.5.2 so.

## Grenzen

1. **Enge Spalten, Sonderfälle:** Station, Zimmer und Fallnummer fehlen weiterhin ohne Hinweis, wenn der Abstand genau einem Leerzeichen entspricht (etwa 3 pt bei Schriftgröße 11) oder rechtsbündige Nummern in jeder vollen Zeile an der Nachbarzelle hängen.
2. **Zwei Spalten:** Solche Tabellen werden nicht erkannt. Volle Zeilen stimmen trotzdem, einzelne Werte bleiben unsicher.
3. **Tabelle über mehrere Seiten:** Ohne wiederholten Kopf wird der Teil auf der nächsten Seite nicht erkannt.

## Prüfung

| Gruppe | Ergebnis |
|---|---|
| Kern | 302 von 302 |
| Build, CSP, Kopf-Modul | 12 von 12 |
| Seite in Edge | 86 von 86 |
| Schneller Wechsel zwischen PDFs | 8 von 8 |
| Ansicht bei 375, 768 und 1280 px | 91 von 91 |

## Offene Punkte

1. Nr. 33 und 34 an personendaten-erkennung geben.
2. TEXTAUFBEREITUNG-RUECKMELDUNG.md an pdf-textaufbereitung geben. Sie enthält keinen Fehler, nur drei Grenzen und einen Wunsch.
3. `npm audit` zeigt zwei Einträge („high“) im Testwerkzeug `@vercel/routing-utils`. Ausgeliefert wird es nicht, die ausgelieferten Bibliotheken haben keine Einträge.
4. Weiterhin nicht getestet: PDFs aus Word oder Excel, Firefox, Safari, Screenreader.
