# Rückmeldung an personendaten-erkennung

Aufgefallen im Anonymitäts-Check. Alle Beispiele sind erfunden. `⇥` steht für einen Tabulator, `⏎` für einen Zeilenumbruch.

**Stand v1.5.2 (30.12.2026):** Nr. 1 bis 28 sind bis auf Nr. 16 erledigt. Neu sind Nr. 29 bis 32. Am wichtigsten sind Nr. 29 (ein Fund geht seit v1.5.2 verloren) und Nr. 30 (falsche Passwörter mit der Stufe sicher).

## Offen

Alle Beispiele liefen durch das Werkzeug, als .txt und .docx, in beiden Kontexten. Das Ergebnis war jeweils gleich, abgesehen von PATIENT und PERSON.

| Nr. | Text | Erwartet | Tatsächlich mit v1.5.2 |
|---|---|---|---|
| 29 | `Einrichtung: Sonnenhang`, ebenso Morgenrot, Abendsonne, Regenbogen, Wiesengrund; `Träger: Sonnenhang`; `Name⇥Einrichtung⏎Klara Birkenfeld⇥Sonnenhang` | EINRICHTUNG, wenigstens unsicher | **nichts**. Mit v1.5.0 noch gefunden (sicher). „Lindental“ und „St. Agnes“ werden weiter gefunden, wahrscheinlich. |
| 30 | `Bitte Passwörter regelmäßig ändern.`, `Bitte das Passwort ändern. Wir ändern auch den Plan.`, `Das Passwort lässt sich zurücksetzen. Die Tür lässt sich öffnen.`, `Die Datei passwort.md öffnen`, `Passwort: mindestens acht Zeichen` | nichts | PASSWORT „wörter“, „ändern“ (zweimal), „lässt“ (zweimal), „wort.md“, „mindestens“, alle **sicher**. Der falsche Wert wird danach im ganzen Dokument verfolgt. |
| 31 | `Arbeitgeber: unbekannt`, `Arbeitgeber: siehe Vertrag`, `Name: Pflichtfeld`, `Telefon: 8 bis 12 Uhr`, `Fax: 3 Seiten`, `Kasse: 20 Euro`, `Beruf: Schichtarbeit`, `Name⇥Größe⇥Farbe⏎Tisch⇥80⇥rot` | nichts, zumindest nicht sicher | ARBEITGEBER, PATIENT/PERSON, TELEFON, KRANKENKASSE und BERUF mit diesem Wert, alle **sicher** |
| 32 | `Zimmer 20 Quadratmeter`, `Zimmer 3 Tage gebucht`, `Station 5 Minuten entfernt`, `Konto 12000 Euro überzogen`, `Probe 20250 Gramm`, `Einsendung 20251231 bis Jahresende` | nichts | ZIMMER, STATION, KONTONUMMER und AUFTRAGSNUMMER mit der Zahl, alle **sicher**; bei „Gramm“ zusätzlich ORT |
| 16 | `Frau Holle ist ein Märchen.` | kaum vermeidbar, nur zur Kenntnis | PATIENT „Holle“, im allgemeinen Kontext PERSON, wahrscheinlich |

Nr. 30 bis 32 sind älter als v1.5.2. Zur Kenntnis aus technischen Texten: `Der Hash sr:users enthält die Namen.` ergibt PFLEGE „users“ (allgemein PERSON), sicher, weil „sr“ als „Schwester“ gilt.

**Vorschläge:**
- **Nr. 29:** ein einzelnes großgeschriebenes Wort nach „Einrichtung:“ als unsicher melden statt gar nicht, außer es ist ein Sachwort.
- **Nr. 30:** „Pass“ nur als ganzes Wort (auch vor Umlauten) und ohne Doppelpunkt oder Gleichheitszeichen kein gewöhnliches Wort als Wert. Ein gewöhnliches Wort nie im Dokument weiterverfolgen.
- **Nr. 31 und 32:** Der Grundsatz aus v1.5.2 („sicher nur mit passendem Wert“, keine Zahl mit Einheit danach) auch für diese Etiketten.
- **Begründung:** Bei `einrichtung-etikett:teilweise` lautet sie genauso wie bei sicher. Ein Zusatz wie „Name nicht bestätigt“ würde in der Kurzinfo des Werkzeugs sofort erscheinen.

## Erledigt mit v1.5.1 und v1.5.2

Im Werkzeug geprüft und feste Tests (`tests/rueckmeldung.mjs`).

| Nr. | Text | Fehler mit v1.5.0 | Ergebnis mit v1.5.2 |
|---|---|---|---|
| 21 | `Einrichtung: neue Möbel für das Büro`, `Einrichtung: siehe Anleitung`, `Träger: Stahlträger HEB 200` | EINRICHTUNG, sicher | nichts |
| 22 | `App. 12 Tabletten täglich`, `Die Apparat 3000 Serie wird eingestellt.`, `Probe 12345 Stück entnommen`, `DVR 123 Kanäle` | Nummern, sicher | nichts |
| 23 | `Der Hotel Preis ist hoch.`, `Bäckerei Produkte im Angebot`, `Die Tagespflege Kosten steigen.`, `Die Bewohner kommen ins Haus Montag früh.` | EINRICHTUNG, wahrscheinlich | nichts |
| 24 | `Fahrer bei Glatteis verunglückt` | ARBEITGEBER „Glatteis“ | nichts |
| 25 | `Die Anzeige ist Reiter und Liste zugleich.`, `Sozialanamnese: Rollator, Treppenlifter` | BERUF | nichts |
| 26 | `Versichert bei der BKK Talaue.` | KRANKENKASSE „BKK“ | KRANKENKASSE „BKK Talaue“, sicher |
| 27 | `Er arbeitet als Schornsteinfeger.`, `Er arbeitet als Hufschmied.` | nichts | BERUF, wahrscheinlich |
| 28 | `Vielen Dank, Henrike Seefeld`, `Danke, Ottokar Wiesengrund, Wohnbereich 2` | Name geteilt oder übersehen | PERSON „Henrike Seefeld“, wahrscheinlich; PERSON „Ottokar Wiesengrund“, unsicher |

Ebenfalls behoben: Die Überschrift „Charge“ neben „Name“ ist keine Person mehr, „Techniker“ allein keine Krankenkasse.

## Nr. 19 an der Ursache behoben

Der Text aus einer PDF enthielt keine leeren Zellen, deshalb verrutschten die Spalten. Der Anonymitäts-Check erkennt die Spalten jetzt an ihrer Lage auf der Seite und setzt vor jede Zelle einen Tabulator je Spalte, auch vor leere Zellen. Die Spaltenerkennung ist aus dem Anonymisierer übernommen (Commit c8769e6).

| Zeile unter `Name⇥Station⇥Zimmer⇥Fallnummer⇥Telefon` | Vorher | Jetzt |
|---|---|---|
| nur Fallnummer „4711999“ | VORGANGSNUMMER, unsicher | FALLNUMMER, sicher |
| nur Station „4C“ | STATION, unsicher | STATION, sicher |
| „Ottokar Wiesengrund“, Station leer, Zimmer „17“, Fallnummer „4711777“ | STATION „17“, ZIMMER „4711777“, beide sicher | ZIMMER „17“, FALLNUMMER „4711777“, beide sicher |

**Offene Grenzen, sie liegen nicht am Paket:**
- **Zwei Spalten:** Tabellen mit nur zwei Spalten werden nicht erkannt. Volle Zeilen stimmen mit v1.4.2 trotzdem. Bei halbleeren Zeilen gilt weiter das Ergebnis von v1.4.0: Ein einzelner Wert wird gemeldet, aber als unsicher.
- **Sehr enge Spalten** sind seit Auftrag 09 gelöst: Tabellen mit 2, 4 und 6 pt Spaltenabstand (Schriftgröße 11) ergeben denselben Text und dieselben Funde wie mit 12 pt. Es bleiben Sonderfälle, in denen Stationen, Zimmer und Fallnummern weiterhin fehlen: ein Abstand genau so breit wie ein Leerzeichen (etwa 3 pt), rechtsbündige Spalten bei 2 pt und rechtsbündige Nummern, die in jeder vollen Zeile an der Nachbarzelle hängen. Am Paket ist dafür nichts zu tun.

## Erledigt mit v1.4.1 und v1.4.2

| Nr. | Text | Fehler mit v1.4.0 | Ergebnis mit v1.4.2 |
|---|---|---|---|
| 20 | `Name⇥Fallnummer⏎Henrike Seefeld⇥4711555` (auch mit leeren Zellen dazwischen, auch als CSV) | PATIENTENNUMMER „4711555“, wahrscheinlich | FALLNUMMER „4711555“, sicher. Geprüft in .txt, CSV, Word und PDF, in beiden Kontexten. |

Die übrigen Korrekturen aus v1.4.2 kommen im Werkzeug ebenfalls an und sind feste Tests: CSV mit zwei Spalten in Anführungszeichen, Spalte „Alter“, unbekannte Überschriften, „Kostenträger:“ über einem Tabellenkopf mit IK.

## Erledigt mit v1.4.0

| Nr. | Text | Fehler mit v1.3.1 | Ergebnis mit v1.4.0 |
|---|---|---|---|
| 19 | Tabelle aus einer PDF, leere Zellen fehlen im Text: `Name⇥Station⇥Zimmer⇥Fallnummer⏎Klara Birkenfeld⇥3⇥12⇥4711882⏎4711999⏎Konrad Ulmenhof⇥5⇥14⇥4711883` | „4711999“ fehlte ganz | VORGANGSNUMMER „4711999“, unsicher. Die Zeilen darüber und darunter stimmen. In PDFs inzwischen FALLNUMMER, sicher (siehe oben). |

Zu Nr. 19: Stand vor der Spaltenerkennung, so gilt er noch für Text ohne Tabulatoren. Geprüft mit erzeugten PDFs in der Oberfläche, in der dritten Zeile stand jeweils nur ein Wert. Jeder Wert wird gemeldet:

| Wert in der halbleeren Zeile | Ergebnis |
|---|---|
| Station „4C“ | STATION, unsicher |
| Zimmer „17“, Fallnummer „4711999“ | VORGANGSNUMMER, unsicher |
| Personalnummer „77123“, Kontonummer „532013999“ (nur als Text geprüft) | VORGANGSNUMMER, unsicher |
| Namen „Ottokar Wiesengrund“, „Petra Schmidt“, „Seefeld“ | PATIENT, im allgemeinen Kontext PERSON, unsicher |
| Telefon „030 23125999“ | TELEFON, je nach übrigen Spalten sicher oder unsicher |
| Geburtsdatum „02.11.1971“ | GEBURTSDATUM, sicher |

## Erledigt mit v1.3.1

| Nr. | Text | Fehler mit v1.3.0 | Ergebnis mit v1.3.1 |
|---|---|---|---|
| 18 | `Name⇥Station⇥Fallnummer⏎Klara Birkenfeld⇥3⇥4711882⏎⇥4⇥⏎Konrad Ulmenhof⇥5⇥4711883` (in der dritten Zeile ist nur eine Zelle gefüllt) | Tabelle endete an der dritten Zeile, alle weiteren Nummern fehlten | Alle Werte richtig, auch STATION „4“ und FALLNUMMER „4711883“. Fester Test für CSV, Word, .txt und .md, ohne Platzhalter „–“. |

## Erledigt mit v1.3.0

Jeder Fall lief durch das Werkzeug: als Textdatei, als Word-Dokument und bei Tabellen zusätzlich als CSV, dazu als Textdatei in der Oberfläche in Edge. Das Ergebnis war in allen Formaten gleich. Die Fälle sind jetzt feste Tests (`tests/rueckmeldung.mjs`).

| Nr. | Text | Fehler mit v1.2.0 | Ergebnis mit v1.3.0 |
|---|---|---|---|
| 1 | `Name⇥Personalnummer⇥Fallnummer⏎Klara Birkenfeld⇥77123⇥4711882` | beide Nummern fehlten, Überschrift als Person | PATIENT „Klara Birkenfeld“, PERSONALNUMMER „77123“, FALLNUMMER „4711882“ |
| 2 | `Unser Mieter Ottokar Wiesengrund zahlt nicht.` | nichts | PERSON „Ottokar Wiesengrund“ |
| 3 | `klara.birkenfeld(at)example.org` und `klara.birkenfeld [at] example [dot] org` | nichts | EMAIL, jeweils vollständig |
| 4 | `Straße des 17. Juni 135, 10623 Berlin` | DATUM „17. Juni“ | ADRESSE „Straße des 17. Juni 135“, PLZ, ORT |
| 5 | `Postfach 1234, 10115 Berlin` | Postfach fehlte | ADRESSE „Postfach 1234“, PLZ, ORT |
| 6 | `Konto 532013000, BLZ 37040044` | nichts | KONTONUMMER „532013000“, KONTONUMMER „37040044“ |
| 7 | `https://www.linkedin.com/in/klara-birkenfeld`, `@klara_birke auf Instagram` | nichts | BENUTZERNAME „klara-birkenfeld“, BENUTZERNAME „klara_birke“ |
| 8 | `Matrikelnummer 3141592`, `Mitgliedsnummer: 99812` | nichts | VORGANGSNUMMER „3141592“, VORGANGSNUMMER „99812“ |
| 9 | `Mit freundlichen Grüßen⏎Klara Birkenfeld` (auch der Name allein in einer Zeile) | Nachname als ORT | PERSON „Klara Birkenfeld“ |
| 10 | `Name;Vorname;Tel⏎Birkenfeld;Klara;030 23125123` | Nachname als ORT (nur als Textdatei) | PATIENT „Birkenfeld“, PATIENT „Klara“, TELEFON |
| 11 | `Name⇥Station⇥Zimmer⇥Telefon⏎Klara Birkenfeld⇥⇥12⇥030 23125123` (Station leer) | STATION „12“ | PATIENT „Klara Birkenfeld“, ZIMMER „12“, TELEFON. Der Platzhalter „–“ des Werkzeugs ist entfernt. |
| 12 | `Am Alten Markt 3, 14467 Potsdam` | „Am“ fehlte | ADRESSE „Am Alten Markt 3“, PLZ, ORT |
| 13 | `Kundennummer 4711882` | AUFTRAGSNUMMER | VORGANGSNUMMER „4711882“ |
| 14 | `Bestellung 2024-0815 über 14 Stühle` | PATIENTENNUMMER | VORGANGSNUMMER „2024-0815“ |
| 15 | `Version 1.2.3.4 der Software` | IP_ADRESSE | nichts |
| 17 | `Name⇥Foto⏎Henrike Seefeld⇥–` | Überschrift als Person, Nachname als ORT | PATIENT „Henrike Seefeld“ |
