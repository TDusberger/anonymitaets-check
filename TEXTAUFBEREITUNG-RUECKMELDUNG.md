# Rückmeldung an pdf-textaufbereitung

Aufgefallen im Anonymitäts-Check. Alle Beispiele sind erfunden. `⇥` steht für einen Tabulator, `⏎` für einen Zeilenumbruch. Die Testdateien erzeugt `npm run testdateien` im Anonymitäts-Check unter `tests/.tmp/testdateien/tabellen/`.

**Stand v1.1.0 (01.01.2027):** Kein Fehler gefunden. Der Wunsch nach einem Kennzeichen ist erfüllt. Nr. 3 bleibt offen, Nr. 4 ist neu.

## Offen

| Nr. | Fall | Testdatei | Erwartet | Tatsächlich mit v1.1.0 |
|---|---|---|---|---|
| 3 | Fortsetzung einer Tabelle auf der nächsten Seite ohne wiederholten Kopf | `ohneKopf.pdf` (eine solche Seite für sich) | Spalten wie auf der Seite davor, sonst wenigstens ein Kennzeichen | nicht als Tabelle erkannt und nicht als zweifelhaft gemeldet, weil der Kopf fehlt. In der README als Grenze beschrieben. |
| 4 | Mehrzeiliger Name, die übrigen Zellen stehen senkrecht mittig (Vorgabe in HTML-Tabellen) | `mehrzeiligMittig.pdf` | `Yasemin Oberreit⇥4⇥17⇥4711105` | `Yasemin⏎⇥4⇥17⇥4711105⏎Oberreit`. Die Nummern liegen auf halber Höhe zwischen den beiden Namenszeilen. Beide Namensteile werden gemeldet, aber einzeln und unsicher. Der Fall fehlt in der README. |

## Gekennzeichnet mit v1.1.0

Die Tabellen werden weiterhin nicht getrennt, stehen aber in `zweifelhafteTabellen`. Der Anonymitäts-Check zeigt dazu eine Warnung ganz oben in der Liste und markiert die Tabelle in der Vorschau.

| Nr. | Fall | Testdatei |
|---|---|---|
| 1 | Spaltenabstand so breit wie ein Leerzeichen (3 pt bei Schriftgröße 11) | `wieLeerzeichen.pdf` |
| 2 | Rechtsbündige Nummern, die pdf.js in jeder vollen Zeile mit der Nachbarzelle zusammenfasst | `telefonRechts.pdf` |

Auf den übrigen Test-PDFs, darunter Fließtext, Briefkopf, Formular und zweispaltige Seiten, gibt es keine falsche Kennzeichnung.

## Bestätigt mit v1.1.0

- Ohne Option sind Text, Lage jedes Worts und Funde auf allen bisherigen Test-PDFs gleich wie mit v1.0.0.
- `zellenZusammenfassen` ändert nur Tabellen mit mehrzeiligen Zellen. Aus `Yasemin⇥4⇥17⇥4711105⏎Oberreit` wird `Yasemin Oberreit⇥4⇥17⇥4711105`, geprüft mit 2, 6 und 12 pt Spaltenabstand. `stelleZuRechtecken` liefert je Seitenzeile ein Rechteck.

**Kleiner Wunsch:** zu `grund` einen festen Kurznamen liefern. Der Check übersetzt den Grund bisher anhand des deutschen Satzes; ändert sich dieser, erscheint nur noch ein allgemeiner Text.
