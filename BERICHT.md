# Bericht: Anonymitäts-Check, Auftrag 11 (01.01.2027)

Das Werkzeug nutzt jetzt personendaten-erkennung v1.6.1 und pdf-textaufbereitung v1.1.0; auf allen bisherigen Testdateien bleiben Text, Lage und Funde gleich. Tabellen in PDFs, die sich nicht sicher lesen lassen, erscheinen als Warnung ganz oben in der Liste und als rote Fläche in der Vorschau. Alle 554 Prüfungen bestehen, committet ist nichts.

## Umgesetzt

- **Versionen:** Beide Pakete sind ausdrücklich mit Tag installiert, die Versionstests stehen auf den neuen Ständen.
- **Mehrzeilige Zellen:** `zellenZusammenfassen` ist eingeschaltet. Prüfung und Vorschau rufen dieselbe Funktion auf.
- **Nicht sicher gelesene Tabellen:**
  - Jede Tabelle ist ein eigener Hinweis mit Fundstelle, Warnung und Grund in einfachen Worten. Er steht vor allen Funden und bleibt bei jedem Filter sichtbar.
  - Eine rote Warnung steht zusätzlich in der Zusammenfassung. Gibt es keinen Fund, ersetzt sie den Satz „Die automatische Prüfung hat nichts gefunden“.
  - In der Vorschau ist die ganze Tabelle rot schraffiert, Funde bleiben gelb. Ein Klick auf den Hinweis springt dorthin.
  - Auch CSV- und Textexport nennen diese Tabellen zuerst.
- **Stufen:** Ein unbestätigtes Passwort („Das Passwort ist Nordlicht“) ist unsicher. Die Begründung steht jetzt bei allen unsicheren Treffern sichtbar in der Liste, vorher nur in der Kurzinfo. Unbekannte künftige Stufen gelten als unsicher, eine fehlende Begründung wird ersetzt.
- **Englisch:** Die Seite gibt es nur auf Deutsch. Die englische Fassung des Grundes liegt im Code bereit, wird aber nirgends angezeigt.

## Vergleich vorher und nachher

Verglichen sind Text, Lage jedes Worts und Funde in beiden Kontexten: alle 132 lesbaren PDF-Seiten, alle übrigen Testdateien (auch die mit 5 MB) sowie die 73 Fälle aus der Rückmeldung und die 83 Sätze aus Auftrag 10. Bei PDFs umfasst der Vergleich der Funde den Seitentext; Formularfelder, Anmerkungen und Metadaten prüfen die Tests in der Oberfläche.

| Was | Abweichung | Ursache |
|---|---|---|
| Bisherige Test-PDFs | keine, auch nicht mit `zellenZusammenfassen` | Keine davon enthielt mehrzeilige Zellen. |
| Übrige Testdateien und 73 Fälle | keine | |
| `Das Passwort ist Nordlicht` | neu: Passwort, unsicher | neue Regel in v1.6.1 (Nr. 34) |
| `Passwort vergessen?`, `Passwort erforderlich!` | falscher Fund weg | Satzzeichen am Ende zählen nicht mehr als Sonderzeichen |
| `Name: N. N.`, `Beruf: derzeit ohne` | falscher Fund weg | gelten als Platzhalter |
| `Kasse: 3 Kunden`, `Fax: 2 Blatt`, `Station 7 Haltestellen entfernt`, `Probe 20250 Milliliter` | falscher Fund weg | Zahl mit gezähltem Wort oder Einheit ist keine Nummer |

Weil die bisherigen PDFs keine mehrzeiligen Namen enthielten, habe ich Tabellen dafür ergänzt (Edge-Druck, 2, 6 und 12 pt Spaltenabstand). Ohne die Option ergeben sie „Yasemin“ und „Oberreit“ als zwei Funde, mit ihr „Yasemin Oberreit“ als einen sicheren Fund. Die Zeilennummern darunter verschieben sich um eins, weil die Tabellenzeile als eine Zeile zählt. Der Klick markiert genau zwei Rechtecke, je Seitenzeile eines.

**wieLeerzeichen.pdf:** Der Hinweis erscheint, und „Ottokar Wiesengrund“ liegt in der markierten Fläche. Der Name selbst ist kein Fund. Station, Zimmer und die meisten Fallnummern fehlen ebenfalls.

## Wortlisten und Lizenzen

Das Paket bringt zwei neue Listen mit Fachwörtern mit (Wikidata, CC0, und Wiktionary, CC BY-SA 4.0). Quelle und Lizenz erscheinen im Lizenzbereich, die Build-Prüfung kennt die Dateien. Beim Öffnen der Seite werden dadurch rund 490 KB mehr geladen (ungepackt), obwohl die Erkennung diese Listen laut Paket nicht benutzt. Die CSP ist unverändert.

## Grenzen

1. **Warnung nur bei erkennbarem Tabellenkopf:** Das Paket braucht mindestens drei übliche Spaltennamen wie Name, Station oder Fallnummer und darunter zwei Zeilen mit Zahlen. Bei anderen eng gesetzten Tabellen können Angaben weiterhin ohne Warnung fehlen.
2. **Tabelle über mehrere Seiten:** Ohne wiederholten Kopf wird der Teil auf der nächsten Seite weder erkannt noch gekennzeichnet.
3. **Mehrzeilige Namen neben senkrecht mittigen Zellen:** Vor- und Nachname erscheinen einzeln und unsicher.
4. **Zwei Spalten:** Solche Tabellen werden nicht erkannt. Volle Zeilen stimmen trotzdem, einzelne Werte bleiben unsicher.

## Prüfung

| Gruppe | Ergebnis |
|---|---|
| Kern | 332 von 332 |
| Build, CSP, Kopf-Modul | 12 von 12 |
| Seite in Edge | 102 von 102 |
| Schneller Wechsel zwischen PDFs | 8 von 8 |
| Ansicht bei 375, 768 und 1280 px | 100 von 100 |

## Offene Punkte

1. TEXTAUFBEREITUNG-RUECKMELDUNG.md an pdf-textaufbereitung geben: Nr. 3 bleibt offen, Nr. 4 ist neu.
2. In ERKENNUNG-RUECKMELDUNG.md ist nur noch Nr. 16 („Frau Holle“) offen, kaum vermeidbar. Mögliche Anregung an das Paket: die neuen Fachwortlisten nur laden, wenn ein Werkzeug sie braucht.
3. `npm audit` zeigt unverändert zwei Einträge („high“) im Testwerkzeug `@vercel/routing-utils`. Ausgeliefert wird es nicht.
4. Weiterhin nicht getestet: PDFs aus Word oder Excel, Firefox, Safari, Screenreader.
