# Bericht: Anonymitäts-Check, Auftrag 07 (30.12.2026)

Das Werkzeug läuft mit personendaten-erkennung v1.5.0, 383 von 383 Prüfungen bestanden (15 neue). Auf den vorhandenen Testdateien ändert sich kein einziger Fund. Auf zusätzlichen Texten findet v1.5.0 deutlich mehr, meldet aber auch Neues falsch, zum Teil mit der Stufe „sicher“. Diese Fälle stehen als Nr. 21 bis 28 in der Rückmeldung. Nichts ist committet, am Paket wurde nichts geändert.

## Umgesetzt

**1. Version.** v1.5.0 ist ausdrücklich installiert. `package.json`, `package-lock.json` und die installierte Fassung stimmen überein, der Versionstest ist angepasst.

**2. Typen.** v1.5.0 bringt keine neuen Typen. Einrichtung, Arbeitgeber und Beruf gab es schon, mit Bezeichnung, Gruppe, Filter und Export. Neu sind nur Regeln, die mehr davon finden. Neue Tests prüfen die drei Arten in Liste, Filter und Export. Der Test „jeder Typ hat eine Bezeichnung“ besteht.

**3. Berufeliste** (Wikidata, CC0, 7.086 Wörter).
- **Größe:** eigene Datei mit 65,7 KB, gepackt rund 25 KB (gzip) oder 23 KB (Brotli).
- **Auslieferung:** vom eigenen Server, geladen beim Start wie die anderen Listen. Die CSP ist unverändert, nach dem Laden gibt es keinen Netzzugriff.
- **Lizenzbereich:** Quelle, Stand und Lizenz erscheinen dort, der Eintrag kommt automatisch aus dem Paket. Ein Test prüft ihn.
- **Fehlt die Liste,** zeigt die Seite eine Fehlermeldung statt eines unvollständigen Ergebnisses.
- **Build-Prüfung:** Sie vergleicht jetzt die ausgelieferten Wortlisten mit denen, die das Paket nachlädt. Eine künftige neue Liste fällt damit sofort auf.

## Vergleich mit v1.4.2

Beide Fassungen liefen über dieselben Texte, jeweils in beiden Kontexten. Die Ergebnisse beider Kontexte unterscheiden sich nur in Patient und Person. Gezählt sind neue oder geänderte Funde je Kontext.

| Texte | Neu oder geändert | sicher | wahrscheinlich | unsicher |
|---|---|---|---|---|
| Alle Testdateien (auch 5 MB; bei PDFs die ersten 20 Seiten) | 0 | – | – | – |
| 25 Sätze zu den neuen Regeln | 18 | 7 | 10 | 1 |
| 86 Sätze, die zu falschen Treffern verleiten sollen | 21 | 10 | 11 | 0 |
| 33 Projektdokumente (Markdown, 439 KB, nur gelesen) | 20 | 6 | 14 | 0 |

- **Gut:** Einrichtungen, Vereine, Initialen („Patientin G.H.“), Durchwahlen und Stationen wie „G 3 B“ werden jetzt gefunden. Namen und Nummern sind öfter vollständig, zum Beispiel „LB 2207-118“ statt „2207-118“.
- **Falsche Treffer:** Von den 21 Funden in den 86 Sätzen sind 18 falsch. Die Sätze sind dafür gebaut, das ist also keine Fehlerquote für echte Dokumente. In den Projektdokumenten waren 3 von 20 falsch: zweimal „Reiter“ als Beruf, einmal „Meldungen im Schutzbereich“ als Ort.
- **Problem Sicherheitsstufe:** Die Hälfte der falschen Treffer trägt „sicher“, etwa „Einrichtung: neue Möbel für das Büro“. Wer nur unsichere Funde nachprüft, übersieht das.
- **Nicht angekommen:** „BKK Talaue.“ am Satzende bleibt abgeschnitten, „arbeitet als Schornsteinfeger“ und „arbeitet als Hufschmied“ fehlen, Namen nach „Vielen Dank,“ werden zum Teil nicht oder nur halb erkannt.

## Laufzeit

Mittlerer Wert, bei 400 KB aus zwei und bei 2 MB aus vier Läufen, gemessen in Node. Die Zahl der Treffer ist in beiden Fassungen gleich.

| Text | 400 KB: v1.4.2 | v1.5.0 | 2 MB: v1.4.2 | v1.5.0 |
|---|---|---|---|---|
| Fließtext | 0,6 s | 0,7 s | 5,6 s | 6,1 s |
| dicht gefüllte Briefe | 0,5 s | 0,6 s | 6,6 s | 6,9 s |
| CSV-Tabelle | 0,9 s | 1,0 s | 4,9 s | 5,7 s |

- v1.5.0 ist höchstens wenig langsamer. Der Unterschied ist kleiner als die Schwankung zwischen den Läufen (bei der Tabelle 4,5 bis 10,5 s).
- Die 2-MB-Werte sind höher als in Auftrag 05 (1,8 bis 4,5 s). Das liegt nicht am Paket: v1.4.0 brauchte heute ebenso lange (5,0 bis 7,9 s). Der Rechner war nebenher beschäftigt.

## Prüfung

| Gruppe | Ergebnis |
|---|---|
| Kern | 200 von 200 |
| Build, CSP, Kopf-Modul | 10 von 10 |
| Seite in Edge | 74 von 74 |
| Schneller Wechsel zwischen PDFs | 8 von 8 |
| Ansicht bei 375, 768 und 1280 px | 91 von 91 |

## Offene Punkte

1. Nr. 21 bis 28 an das Paket-Projekt geben. Am wichtigsten sind Nr. 21 und 22, weil dort falsche Treffer als „sicher“ gelten.
2. PDF-Tabellen mit sehr engen Spalten (unter etwa 6 pt Abstand): Stationen, Zimmer und Fallnummern fehlen weiterhin ganz. Offen ist, ob `zellenTrennen` aus pdf-zu-bild übernommen wird.
3. `npm audit` zeigt zwei Einträge („high“) im Testwerkzeug, das nicht ausgeliefert wird.
4. Weiterhin nicht getestet: PDFs aus Word oder Excel, Firefox, Safari, Screenreader.
