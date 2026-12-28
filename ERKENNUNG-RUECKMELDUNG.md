# Rückmeldung an personendaten-erkennung

Aufgefallen im Anonymitäts-Check. Alle Beispiele sind erfunden. `⇥` steht für einen Tabulator, `⏎` für einen Zeilenumbruch.

**Stand v1.4.0 (28.12.2026):** Von 19 Fällen sind 18 erledigt. Nr. 16 bleibt wie erwartet. Die drei Wünsche für v1.4.0 (Sicherheitsstufe, Kontext, Stücke und Laufzeit) sind umgesetzt.

## Offen

| Nr. | Text | Erwartet | Tatsächlich mit v1.4.0 |
|---|---|---|---|
| 16 | `Frau Holle ist ein Märchen.` | kaum vermeidbar, nur zur Kenntnis | PATIENT „Holle“, im allgemeinen Kontext PERSON, Stufe wahrscheinlich |

**Zur Kenntnis, liegt nicht am Paket:** Sind in einer PDF-Tabelle mehrere Zellen gefüllt und eine ist leer, verrutschen die Spalten, weil die leere Zelle im Text fehlt. Aus `Ottokar Wiesengrund⇥17⇥4711999` (Station leer) wird STATION „17“ und ZIMMER „4711999“, beide mit der Stufe **sicher**. Das Werkzeug soll die leeren Zellen künftig selbst einsetzen (eigener Auftrag). Zusätzlich könnte das Paket solche Zeilen auf unsicher setzen, wenn sie weniger Spalten haben als der Kopf.

## Erledigt mit v1.4.0

| Nr. | Text | Fehler mit v1.3.1 | Ergebnis mit v1.4.0 |
|---|---|---|---|
| 19 | Tabelle aus einer PDF, leere Zellen fehlen im Text: `Name⇥Station⇥Zimmer⇥Fallnummer⏎Klara Birkenfeld⇥3⇥12⇥4711882⏎4711999⏎Konrad Ulmenhof⇥5⇥14⇥4711883` | „4711999“ fehlte ganz | VORGANGSNUMMER „4711999“, unsicher. Die Zeilen darüber und darunter stimmen. |

Zu Nr. 19: Geprüft mit erzeugten PDFs in der Oberfläche, in der dritten Zeile stand jeweils nur ein Wert. Jeder Wert wird gemeldet:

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
