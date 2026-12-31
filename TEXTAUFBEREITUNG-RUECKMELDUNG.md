# Rückmeldung an pdf-textaufbereitung

Aufgefallen im Anonymitäts-Check. Alle Beispiele sind erfunden. `⇥` steht für einen Tabulator, `⏎` für einen Zeilenumbruch. Die Testdateien erzeugt `npm run testdateien` im Anonymitäts-Check unter `tests/.tmp/testdateien/tabellen/`.

**Stand v1.0.0 (31.12.2026):** Kein Fehler gefunden. Offen sind drei Grenzen, die das Werkzeug schon vorher hatte.

## Offen

In den Fällen 1 und 2 wird die Tabelle nicht erkannt. Station, Zimmer und Fallnummer fehlen dann in der Liste der Hinweise, auch aus voll gefüllten Zeilen.

| Nr. | Fall | Testdatei | Erwartet | Tatsächlich mit v1.0.0 |
|---|---|---|---|---|
| 1 | Spaltenabstand so breit wie ein Leerzeichen (3 pt bei Schriftgröße 11) | `wieLeerzeichen.pdf` | ein Tabulator je Spalte | keine Tabelle, wie in der README unter „Grenzen“ beschrieben |
| 2 | Rechtsbündige Nummern, die pdf.js in jeder vollen Zeile mit der Nachbarzelle zusammenfasst | `telefonRechts.pdf` | ein Tabulator je Spalte | keine Tabelle. Dieser Fall fehlt in der README. |
| 3 | Fortsetzung einer Tabelle auf der nächsten Seite ohne wiederholten Kopf | keine | Spalten wie auf der Seite davor | nicht als Tabelle erkannt, jede Seite wird für sich aufbereitet |

**Wunsch zu Nr. 1 und 2:** ein Kennzeichen im Ergebnis, wenn ein Block nach einer Tabelle aussieht, sich aber nicht trennen lässt. Das Werkzeug könnte dann darauf hinweisen, statt die Angaben still auszulassen.

## Bestätigt mit v1.0.0

- Rechtsbündige Spalten mit 2 pt Abstand (`abstand2rechts.pdf`) werden jetzt erkannt. Das war im Check bisher eine Grenze.
- Alle übrigen Test-PDFs des Checks ergeben denselben Text und dieselben Rechtecke wie die bisherige eigene Fassung.
- Das Trennen enger Spalten ist deutlich schneller: 5.000 Textstücke in 0,5 s statt rund 3,5 s.
