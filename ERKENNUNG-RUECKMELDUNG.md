# Rückmeldung an personendaten-erkennung

Aufgefallen im Anonymitäts-Check. Alle Beispiele sind erfunden. `⇥` steht für einen Tabulator, `⏎` für einen Zeilenumbruch.

**Stand v1.3.1 (28.12.2026):** Von 19 Fällen sind 17 erledigt. Offen ist Nr. 19 (neu), Nr. 16 bleibt wie erwartet.

## Offen

| Nr. | Text | Erwartet | Tatsächlich mit v1.3.1 |
|---|---|---|---|
| 19 | Tabelle aus einer PDF, leere Zellen fehlen im Text: `Name⇥Station⇥Zimmer⇥Fallnummer⏎Klara Birkenfeld⇥3⇥12⇥4711882⏎4711999⏎Konrad Ulmenhof⇥5⇥14⇥4711883` | Ein Fund für „4711999“, zumindest als allgemeine Nummer | **„4711999“ fehlt ganz.** Die Zeilen darüber und darunter stimmen. |
| 16 | `Frau Holle ist ein Märchen.` | kaum vermeidbar, nur zur Kenntnis | PATIENT „Holle“ (unverändert) |

Zu Nr. 19: Geprüft mit erzeugten PDFs in der Oberfläche. In der dritten Zeile stand jeweils nur ein Wert:

| Wert in der halbleeren Zeile | Ergebnis |
|---|---|
| Station „4C“, Zimmer „17“, Fallnummer „4711999“, Personalnummer „77123“, Kontonummer „532013999“ | fehlt |
| Telefon „030 23125999“ | fehlt |
| Name mit unbekanntem Vornamen („Ottokar Wiesengrund“) | fehlt |
| Geburtsdatum „02.11.1971“ | erscheint als DATUM |
| Name „Petra Schmidt“, „Mathilde Hasenbein“, „Hasenbein, Mathilde“ | erscheint als PERSON statt PATIENT |
| Nachname allein, der auch Ort ist („Seefeld“) | erscheint als ORT |
| Versichertennummer, E-Mail | richtig erkannt |

- **Mehrere gefüllte Zellen:** Fehlt nur ein Teil der Zellen, verrutschen in PDFs die Spalten. Aus `Ottokar Wiesengrund⇥17⇥4711999` (Station leer) wird STATION „17“ und ZIMMER „4711999“. Die Werte erscheinen, aber mit falschem Typ.
- **Ursache:** Der Text aus der PDF enthält nicht, welche Zelle leer war. Bekannt ist nur die Lage auf der Seite, und die kennt das Werkzeug, nicht das Paket.
- **Vorschlag für das Paket:** Einen Wert mit Ziffern in einer solchen Zeile trotzdem melden, wenn er zu einer Spalte des Kopfs passt, sonst als allgemeine Nummer.
- **Vorschlag für die Werkzeuge:** Beim Zusammensetzen des Seitentextes (`pdftext.ts`, gleich in pdf-zu-bild) die Lage der Spaltenköpfe nutzen und für leere Zellen Tabulatoren einsetzen. Dann greift die Korrektur aus v1.3.1 auch hier.

## Wünsche für v1.4.0

- **Sicherheitsstufe:** Ein Fund hat `typ`, `regel` und `begruendung`, aber keine Stufe (etwa sicher oder unsicher). Der Anonymitäts-Check zeigt deshalb keine an, die Begründung erscheint als Kurzinfo am Treffer.
- **Kontext (Personen außerhalb der Medizin):** Personen mit „Herr“ oder „Frau“ gelten als PATIENT, auch in Miet- oder Schulsachen. Das Werkzeug nennt die Art deshalb „Person (Patient, Betroffene)“.
- **Stücke und Laufzeit:** Die Laufzeit wächst weiterhin stärker als die Textlänge. Dicht mit Personendaten gefüllter Text brauchte mit v1.3.0 0,4 s (50 KB), 0,7 s (100 KB), 1,5 s (200 KB) und 7,4 s (400 KB), praktisch wie mit v1.2.0. Der Anonymitäts-Check teilt daher in Stücke von 100 KB. Weil sich das Paket Personen nur innerhalb eines Aufrufs merkt, sucht er bekannte Namen in den übrigen Stücken selbst nach. Eine Schnittstelle für Stücke würde beides ersetzen.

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
