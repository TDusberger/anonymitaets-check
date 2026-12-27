# Rückmeldung an personendaten-erkennung (v1.2.0)

Aufgefallen beim Bau des Anonymitäts-Checks. Alle Beispiele sind erfunden. Jedes lief direkt durch `erkenneStufe1()` nach `ladeWoerterbuecher()`, ohne Code des Werkzeugs dazwischen. `⇥` steht für einen Tabulator, `⏎` für einen Zeilenumbruch.

## Übersehen

| Nr. | Text | Erwartet | Tatsächlich |
|---|---|---|---|
| 1 | `Name⇥Personalnummer⇥Fallnummer⏎Klara Birkenfeld⇥77123⇥4711882` | PATIENT „Klara Birkenfeld“, PERSONALNUMMER „77123“, FALLNUMMER „4711882“ | PATIENT „Personalnummer“, PERSON „Klara“, ORT „Birkenfeld“. **Beide Nummern fehlen, die Spaltenüberschrift gilt als Person.** |
| 2 | `Unser Mieter Ottokar Wiesengrund zahlt nicht.` | PERSON „Ottokar Wiesengrund“ | nichts (mit „Konrad Ulmenhof zahlt nicht.“ klappt es) |
| 3 | `klara.birkenfeld(at)example.org` und `klara.birkenfeld [at] example [dot] org` | EMAIL | nichts |
| 4 | `Straße des 17. Juni 135, 10623 Berlin` | ADRESSE „Straße des 17. Juni 135“ | DATUM „17. Juni“, dazu PLZ und ORT |
| 5 | `Postfach 1234, 10115 Berlin` | ADRESSE „Postfach 1234“ | nur PLZ und ORT |
| 6 | `Konto 532013000, BLZ 37040044` | Kontonummer (es gibt dafür keinen Typ, denkbar wäre IBAN) | nichts |
| 7 | `https://www.linkedin.com/in/klara-birkenfeld`, `@klara_birke auf Instagram` | BENUTZERNAME oder PERSON | nichts |
| 8 | `Matrikelnummer 3141592`, `Mitgliedsnummer: 99812` | VORGANGSNUMMER oder ein eigener Typ | nichts |

## Falsch zugeordnet oder zerlegt

| Nr. | Text | Erwartet | Tatsächlich |
|---|---|---|---|
| 9 | `Mit freundlichen Grüßen⏎Klara Birkenfeld` (auch „Klara Birkenfeld“ allein in einer Zeile) | PERSON „Klara Birkenfeld“ | PERSON „Klara“, ORT „Birkenfeld“. Der Nachname ist zugleich ein Ortsname. |
| 10 | `Name;Vorname;Tel⏎Birkenfeld;Klara;030 23125123` | PERSON „Birkenfeld“, PERSON „Klara“ | ORT „Birkenfeld“, PERSON „Klara“ |
| 11 | `Name⇥Station⇥Zimmer⇥Telefon⏎Klara Birkenfeld⇥⇥12⇥030 23125123` (Station leer) | ZIMMER „12“ | STATION „12“: Leere Zellen werden übersprungen, die folgenden Werte rutschen eine Spalte nach links. Mit „–“ in der leeren Zelle stimmt es; so umgeht es der Anonymitäts-Check. |
| 12 | `Am Alten Markt 3, 14467 Potsdam` | ADRESSE „Am Alten Markt 3“ | ADRESSE „Alten Markt 3“ (beim Schwärzen bliebe „Am“ stehen) |
| 13 | `Kundennummer 4711882` | Kundennummer oder eine allgemeine Nummer | AUFTRAGSNUMMER |

## Falsch gemeldet

| Nr. | Text | Erwartet | Tatsächlich |
|---|---|---|---|
| 14 | `Bestellung 2024-0815 über 14 Stühle` | nichts oder AUFTRAGSNUMMER | PATIENTENNUMMER „2024-0815“ |
| 15 | `Version 1.2.3.4 der Software` | nichts | IP_ADRESSE „1.2.3.4“ |
| 16 | `Frau Holle ist ein Märchen.` | kaum vermeidbar, nur zur Kenntnis | PATIENT „Holle“ |
| 17 | `Name⇥Foto⏎Henrike Seefeld⇥–` | PERSON „Henrike Seefeld“ | PATIENT „Foto“, PERSON „Henrike“, ORT „Seefeld“. Wie bei Nr. 1 gilt eine Spaltenüberschrift neben „Name“ als Person. |

## Wünsche

- **Sicherheitsstufe:** Ein Fund hat `typ`, `regel` und `begruendung`, aber keine Stufe (etwa sicher oder unsicher). Der Anonymitäts-Check zeigt deshalb keine an, die Begründung erscheint als Kurzinfo am Treffer.
- **Personen außerhalb der Medizin:** Personen mit „Herr“ oder „Frau“ gelten als PATIENT, auch in Miet- oder Schulsachen. Das Werkzeug nennt die Art deshalb „Person (Patient, Betroffene)“.
- **Laufzeit bei langen Texten:** Sie wächst stärker als die Textlänge. Dicht mit Personendaten gefüllter Text brauchte 0,4 s (49 KB), 1,2 s (97 KB), 3,8 s (194 KB) und 9,6 s (388 KB). Der Anonymitäts-Check teilt daher in Stücke von 100 KB. Weil sich das Paket Personen nur innerhalb eines Aufrufs merkt, sucht er bekannte Namen in den übrigen Stücken selbst nach. Eine Schnittstelle für Stücke würde das ersetzen.
