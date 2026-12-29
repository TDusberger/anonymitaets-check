# Rückmeldung an personendaten-erkennung

Aufgefallen im Anonymitäts-Check. Alle Beispiele sind erfunden. `⇥` steht für einen Tabulator, `⏎` für einen Zeilenumbruch.

**Stand v1.4.2 (29.12.2026):** Von 20 Fällen sind 19 erledigt, zuletzt Nr. 20. Nr. 16 bleibt wie erwartet. Neue Fälle gibt es nicht.

## Offen

| Nr. | Text | Erwartet | Tatsächlich mit v1.4.2 |
|---|---|---|---|
| 16 | `Frau Holle ist ein Märchen.` | kaum vermeidbar, nur zur Kenntnis | PATIENT „Holle“, im allgemeinen Kontext PERSON, Stufe wahrscheinlich |

## Nr. 19 an der Ursache behoben

Der Text aus einer PDF enthielt keine leeren Zellen, deshalb verrutschten die Spalten. Der Anonymitäts-Check erkennt die Spalten jetzt an ihrer Lage auf der Seite und setzt vor jede Zelle einen Tabulator je Spalte, auch vor leere Zellen. Die Spaltenerkennung ist aus dem Anonymisierer übernommen (Commit c8769e6).

| Zeile unter `Name⇥Station⇥Zimmer⇥Fallnummer⇥Telefon` | Vorher | Jetzt |
|---|---|---|
| nur Fallnummer „4711999“ | VORGANGSNUMMER, unsicher | FALLNUMMER, sicher |
| nur Station „4C“ | STATION, unsicher | STATION, sicher |
| „Ottokar Wiesengrund“, Station leer, Zimmer „17“, Fallnummer „4711777“ | STATION „17“, ZIMMER „4711777“, beide sicher | ZIMMER „17“, FALLNUMMER „4711777“, beide sicher |

**Offene Grenzen, sie liegen nicht am Paket:**
- **Zwei Spalten:** Tabellen mit nur zwei Spalten werden nicht erkannt. Volle Zeilen stimmen mit v1.4.2 trotzdem. Bei halbleeren Zeilen gilt weiter das Ergebnis von v1.4.0: Ein einzelner Wert wird gemeldet, aber als unsicher.
- **Sehr enge Spalten** (Abstand unter etwa 6 pt bei Schriftgröße 11): pdf.js fasst die Spaltenköpfe zu einem Textstück zusammen. Stationen, Zimmer und Fallnummern **fehlen dann ganz**, auch in voll gefüllten Zeilen.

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
