# Rückmeldung an pdf-textaufbereitung

Aufgefallen im Anonymitäts-Check. Alle Beispiele sind erfunden. `⇥` steht für einen Tabulator, `⏎` für einen Zeilenumbruch. Die Testdateien erzeugt `npm run testdateien` im Anonymitäts-Check unter `tests/.tmp/testdateien/tabellen/`.

**Stand v1.1.1 (01.01.2027):** Nr. 4 ist erledigt, Nr. 3 gekennzeichnet, Nr. 5 und 6 sind neu. Das Paket ist für dieses Werkzeug eingefroren. Die Einträge sind eine Sammlung ohne Erwartung auf Umsetzung und werden nach einem Pilot mit echten Dokumenten gesichtet.

## Offen: Angaben gehen unbemerkt durch

Kein Fund und kein Kennzeichen. Nr. 5 mit Kopfzeile und Nr. 6 sind in der Oberfläche in Edge bestätigt, der Rest am gelesenen Seitentext.

| Nr. | Fall | Tatsächlich mit v1.1.1 |
|---|---|---|
| 5 | Fortsetzung einer Tabelle ohne Kopf, über der Tabelle steht eine Kopfzeile der Seite („Stationsliste – Seite 2 von 2“). In der README als Grenze beschrieben. Spaltenabstand 12 und 30 pt. | `Klara Birkenfeld⇥3 12 4711882⏎Ottokar Wiesengrund⇥17 4711777⏎…`, kein Kennzeichen. Alle Fallnummern und „Ottokar Wiesengrund“ fehlen in den Funden. |
| 5 | dasselbe ohne Kopfzeile, aber mit nur zwei Tabellenzeilen oder mit 3 pt Spaltenabstand; ebenso eine Tabelle ohne Kopf mitten auf der Seite | kein Kennzeichen |
| 5 | Kopf mit unbekannten Bezeichnungen (`Bewohner`, `Flur`, `Bett`, `Aktenzeichen`) und 3 pt Spaltenabstand | Spalten nicht getrennt, kein Kennzeichen |
| 6 | Zwei Spalten (`Name`, `Fallnummer`), 12 pt Abstand, ein Name fast so breit wie die Spalte | `Ottokar Wiesengrund 4711777` mit Leerzeichen statt Tabulator, die Zeilen mit kürzeren Namen haben einen. Name und Nummer fehlen in den Funden. Bei 30 pt Abstand stimmt alles. |

## Erledigt mit v1.1.1

| Nr. | Fall | Testdatei | Ergebnis |
|---|---|---|---|
| 4 | Mehrzeiliger Name, die übrigen Zellen stehen senkrecht mittig | `mehrzeiligMittig.pdf` | `Yasemin Oberreit⇥4⇥17⇥4711105`, ein sicherer Fund, zwei Rechtecke beim Klick. Grenze laut README: Zellen über drei oder mehr Zeilen. |
| – | Wunsch nach einem festen Kurznamen zum Grund | | `art` wird genutzt |

## Gekennzeichnet

Die Tabellen werden weiterhin nicht getrennt, stehen aber in `zweifelhafteTabellen`. Der Anonymitäts-Check zeigt dazu eine Warnung ganz oben in der Liste und markiert die Tabelle in der Vorschau.

| Nr. | Fall | Testdatei |
|---|---|---|
| 1 | Spaltenabstand so breit wie ein Leerzeichen (3 pt bei Schriftgröße 11) | `wieLeerzeichen.pdf` |
| 2 | Rechtsbündige Nummern, die pdf.js in jeder vollen Zeile mit der Nachbarzelle zusammenfasst | `telefonRechts.pdf` |
| 3 | Fortsetzung einer Tabelle ohne Kopf, sie beginnt in der ersten Zeile der Seite (seit v1.1.1; die übrigen Fälle stehen unter Nr. 5) | `ohneKopf.pdf`, `fortsetzung.pdf` |

Auf den übrigen Test-PDFs, darunter Fließtext, Briefkopf, Formular und zweispaltige Seiten, gibt es keine falsche Kennzeichnung.

## Bestätigt mit v1.1.0

- Ohne Option sind Text, Lage jedes Worts und Funde auf allen bisherigen Test-PDFs gleich wie mit v1.0.0.
- `zellenZusammenfassen` ändert nur Tabellen mit mehrzeiligen Zellen. Aus `Yasemin⇥4⇥17⇥4711105⏎Oberreit` wird `Yasemin Oberreit⇥4⇥17⇥4711105`, geprüft mit 2, 6 und 12 pt Spaltenabstand. `stelleZuRechtecken` liefert je Seitenzeile ein Rechteck.
