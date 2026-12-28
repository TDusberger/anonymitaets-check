# Rückmeldung an personendaten-erkennung

Aufgefallen im Anonymitäts-Check. Alle Beispiele sind erfunden. `⇥` steht für einen Tabulator, `⏎` für einen Zeilenumbruch.

**Stand v1.3.0 (28.12.2026):** Von den 17 Fällen aus v1.2.0 sind 16 erledigt, Nr. 16 bleibt wie erwartet. Neu ist Nr. 18.

## Offen

| Nr. | Text | Erwartet | Tatsächlich mit v1.3.0 |
|---|---|---|---|
| 18 | `Name⇥Station⇥Fallnummer⏎Klara Birkenfeld⇥3⇥4711882⏎⇥4⇥⏎Konrad Ulmenhof⇥5⇥4711883` (in der dritten Zeile ist nur eine Zelle gefüllt) | STATION „4“, dann PATIENT „Konrad Ulmenhof“, STATION „5“, FALLNUMMER „4711883“ | Ab der dritten Zeile nur noch PERSON „Konrad Ulmenhof“. **Alle weiteren Nummern der Tabelle fehlen.** |
| 16 | `Frau Holle ist ein Märchen.` | kaum vermeidbar, nur zur Kenntnis | PATIENT „Holle“ (unverändert) |

Zu Nr. 18:
- **Ursache:** `findeTabellenfelder` in `stufe1/tabelle.js` wertet eine Tabellenzeile nur bei `kopf && f.length >= 2` aus und verwirft sonst den Tabellenkopf. `felder()` liefert nur gefüllte Zellen, daher zählt eine Zeile mit einer gefüllten Zelle als Ende der Tabelle.
- **Vorschlag:** Bei Tabulator-Tabellen die Zeile auswerten, sobald sie einen Tabulator enthält.
- **Umfang:** Mit Semikolon als Trennzeichen stimmt das Ergebnis, betroffen sind nur Tabulatoren. Der Anonymitäts-Check gibt Word- und CSV-Tabellen mit Tabulatoren weiter. Bis zur Korrektur setzt er dort „–“ in leere Zellen, damit stimmt das Ergebnis. In reinen Textdateien mit Tabulatoren besteht der Fehler weiter.

## Wünsche für v1.4.0

- **Sicherheitsstufe:** Ein Fund hat `typ`, `regel` und `begruendung`, aber keine Stufe (etwa sicher oder unsicher). Der Anonymitäts-Check zeigt deshalb keine an, die Begründung erscheint als Kurzinfo am Treffer.
- **Kontext (Personen außerhalb der Medizin):** Personen mit „Herr“ oder „Frau“ gelten als PATIENT, auch in Miet- oder Schulsachen. Das Werkzeug nennt die Art deshalb „Person (Patient, Betroffene)“.
- **Stücke und Laufzeit:** Die Laufzeit wächst weiterhin stärker als die Textlänge. Dicht mit Personendaten gefüllter Text brauchte mit v1.3.0 0,4 s (50 KB), 0,7 s (100 KB), 1,5 s (200 KB) und 7,4 s (400 KB), praktisch wie mit v1.2.0. Der Anonymitäts-Check teilt daher in Stücke von 100 KB. Weil sich das Paket Personen nur innerhalb eines Aufrufs merkt, sucht er bekannte Namen in den übrigen Stücken selbst nach. Eine Schnittstelle für Stücke würde beides ersetzen.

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
| 11 | `Name⇥Station⇥Zimmer⇥Telefon⏎Klara Birkenfeld⇥⇥12⇥030 23125123` (Station leer) | STATION „12“ | PATIENT „Klara Birkenfeld“, ZIMMER „12“, TELEFON. Stimmt auch ohne den Platzhalter „–“, den das Werkzeug nur noch wegen Nr. 18 setzt. |
| 12 | `Am Alten Markt 3, 14467 Potsdam` | „Am“ fehlte | ADRESSE „Am Alten Markt 3“, PLZ, ORT |
| 13 | `Kundennummer 4711882` | AUFTRAGSNUMMER | VORGANGSNUMMER „4711882“ |
| 14 | `Bestellung 2024-0815 über 14 Stühle` | PATIENTENNUMMER | VORGANGSNUMMER „2024-0815“ |
| 15 | `Version 1.2.3.4 der Software` | IP_ADRESSE | nichts |
| 17 | `Name⇥Foto⏎Henrike Seefeld⇥–` | Überschrift als Person, Nachname als ORT | PATIENT „Henrike Seefeld“ |
