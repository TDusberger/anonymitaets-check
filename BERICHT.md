# Bericht: Anonymitäts-Check, Auftrag 12 (01.01.2027)

Das Werkzeug nutzt jetzt personendaten-erkennung v1.6.2 und pdf-textaufbereitung v1.1.1, beide sind ab jetzt eingefroren; alle 559 Prüfungen bestehen, committet ist nichts. Beim Vergleich mit dem alten Stand ändern sich nur zwei Test-PDFs, beide zum Besseren, und die Seite lädt rund 490 KB weniger. Es gehen aber nachweislich Personendaten unbemerkt durch, vor allem in PDF-Tabellen, die auf der nächsten Seite unter einer Kopfzeile wie „Seite 2 von 2“ weitergehen.

## Unbemerkt durchgegangen

In diesen Fällen erscheint eine Angabe weder als Fund, auch nicht als unsicherer, noch in einer gekennzeichneten Tabelle. Alle Beispiele sind erfunden. Die PDF-Fälle habe ich in der Oberfläche in Edge bestätigt, in beiden Kontexten.

| Nr. | Fall | Was fehlt | Paket |
|---|---|---|---|
| A | PDF-Tabelle geht auf der nächsten Seite ohne Spaltenüberschriften weiter, darüber steht eine Kopfzeile wie „Stationsliste – Seite 2 von 2“. Auch bei weiten Spalten (30 pt). | Alle vier Fallnummern und der Name „Ottokar Wiesengrund“. Nur die drei Namen mit bekanntem Vornamen werden gemeldet. | Textaufbereitung Nr. 5 |
| B | Tabelle mit Spalte „Bewohner“, „Klient“, „Mitarbeiter“, „Kunde“ oder „Teilnehmer“ statt „Name“. In .txt und CSV mit allen fünf Überschriften geprüft, in PDF mit „Bewohner“. | „Ottokar Wiesengrund“, also Namen, deren Vorname nicht in der Wortliste steht. Unter „Name“ und „Patient“ werden sie sicher erkannt. | Erkennung Nr. 35 |
| C | PDF-Tabelle mit nur zwei Spalten (Name, Fallnummer) und 12 pt Abstand | In der Zeile mit dem längsten Namen fehlen Name und Fallnummer. Bei 30 pt fehlt nichts. | Textaufbereitung Nr. 6 |

Ebenfalls ohne Fund und ohne Kennzeichen, nur am gelesenen Seitentext geprüft: eine Fortsetzung mit nur zwei Zeilen, eine Fortsetzung mit 3 pt Spaltenabstand, eine Tabelle ohne Überschriften mitten auf der Seite und eine Tabelle mit 3 pt Abstand und unbekannten Überschriften.

**Einschätzung:** A und B sind am wichtigsten, weil Kopfzeilen auf Folgeseiten und solche Spaltennamen üblich sind. Im Werkzeug habe ich nichts überbrückt. Beide Pakete müssten dafür noch einmal geöffnet werden, das ist Ihre Entscheidung.

## Umgesetzt

- **Versionen:** Beide Pakete sind ausdrücklich mit Tag installiert, die Versionstests angehoben.
- **Fortsetzung ohne Überschriften:** Das neue Kennzeichen des Pakets erscheint wie die übrigen unsicher gelesenen Tabellen: ganz oben in der Liste, in Zusammenfassung, Export und Vorschau. Es hat einen eigenen Grund in einfachen Worten. Das Werkzeug wählt den Text jetzt nach dem festen Kurznamen des Pakets, nicht mehr nach dem deutschen Satz.
- **Fachwortlisten:** `ladeFachlexikon()` ist nicht eingebaut. Die Listen aus Wikidata (Fachwörter) und Wiktionary sind aus Auslieferung und Lizenzbereich entfernt. Die Build-Prüfung schlägt an, falls sie wieder ausgeliefert werden. Die Berufe- und Arzneimittellisten aus Wikidata bleiben, sie werden gebraucht.
- **CSP:** unverändert.

| Größe | vorher | nachher | Ersparnis |
|---|---|---|---|
| dist/ gesamt | 4.641.679 Byte, 29 Dateien | 4.150.223 Byte, 27 Dateien | 491 KB |
| Erkennung mit Wortlisten, ungepackt | 2.627.019 Byte | 2.134.206 Byte | 493 KB |
| Erkennung mit Wortlisten, gzip | 1.064.867 Byte | 855.683 Byte | 209 KB |

## Vergleich vorher und nachher

Verglichen sind Text, Lage jedes Worts und Funde in beiden Kontexten: alle lesbaren Seiten der Test-PDFs, alle übrigen Testdateien (auch die mit 5 MB), die 73 Fälle und die 83 Sätze.

| Was | Abweichung | Ursache |
|---|---|---|
| `mehrzeiligMittig.pdf` | „Yasemin“ und „Oberreit“, beide unsicher, sind jetzt ein sicherer Fund „Yasemin Oberreit“. Die Zeilennummern darunter verschieben sich um zwei. | neue Regel für Namen neben senkrecht mittigen Zellen |
| `ohneKopf.pdf` | Text und Funde gleich, die Tabelle ist jetzt gekennzeichnet | neues Kennzeichen für Fortsetzungen |
| alle übrigen PDFs, Testdateien, 73 Fälle, 83 Sätze | keine | |

Neu im Testbestand ist `fortsetzung.pdf`, eine Tabelle über zwei Seiten.

## Stand der Rückmeldungen

- **Textaufbereitung Nr. 3** (Fortsetzung ohne Kopf): gekennzeichnet, wenn die Tabelle in der ersten Zeile der Seite beginnt und mindestens drei Spalten und drei Zeilen mit Zahlen hat. Die Angaben selbst fehlen weiter in der Liste. Der Rest ist Nr. 5.
- **Textaufbereitung Nr. 4** (mittige Zellen): erledigt. Grenze laut Paket: Namen über drei oder mehr Zeilen.
- **Neu:** Textaufbereitung Nr. 5 und 6, Erkennung Nr. 35. Nr. 16 („Frau Holle“) bleibt als Grenze.

## Prüfung

| Gruppe | Ergebnis |
|---|---|
| Kern | 332 von 332 |
| Build, CSP, Kopf-Modul | 12 von 12 |
| Seite in Edge | 106 von 106 |
| Schneller Wechsel zwischen PDFs | 8 von 8 |
| Ansicht bei 375, 768 und 1280 px | 101 von 101 |

## Offene Punkte

1. Entscheidung zu „Unbemerkt durchgegangen“.
2. Nicht getestet: PDFs aus Word oder Excel, Firefox, Safari, Screenreader.
