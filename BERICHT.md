# Bericht: Anonymitäts-Check, Auftrag 03 (28.12.2026)

Das Werkzeug läuft mit personendaten-erkennung v1.3.0, 272 von 272 Prüfungen bestanden. Nichts ist committet, am Paket wurde nichts geändert.

**Überholt durch den Nachtrag am Ende:** die Punkte 2 bis 4 zu Bezeichnungen und Platzhalter, die Testzahlen sowie die offenen Punkte 1 und 2.

## Umgesetzt

**1. Paket.** `package.json` und `package-lock.json` stehen auf v1.3.0 (Commit `b2ef407`). Ein bloßes `npm install` nach der Änderung in `package.json` ließ v1.2.0 installiert, ohne Fehlermeldung. Nötig war `npm install github:TDusberger/personendaten-erkennung#v1.3.0`. Das gilt vermutlich auch für die anderen Werkzeuge mit diesem Paket.

**2. Kontonummer.** Der neue Typ heißt „Kontonummer“ und steht nach der IBAN, mit eigener Gruppe, Filter und Export. Ein neuer Test vergleicht die Typliste des Pakets mit den Bezeichnungen: Jeder Typ braucht eine, keine darf überzählig oder doppelt sein. Alle Typen haben eine.

**3. Workaround für leere Zellen.** Der Platzhalter „–“ ist in CSV und Word entfernt, Fall 11 stimmt weiterhin. Das Paket zählt leere Zellen aber nicht in jedem Fall richtig: Ist in einer Tabellenzeile **nur eine Zelle gefüllt**, vergisst es die Spaltenköpfe. In allen folgenden Zeilen fehlen dann zum Beispiel Fall- und Zimmernummern. Mit dem Platzhalter trat das nicht auf. Der Fall steht mit Ursache und Vorschlag als Nr. 18 in der Rückmeldung.
- Möglichkeit A: Platzhalter wieder einsetzen, bis das Paket den Fall behebt (zwei Stellen, in `src/format/text.ts` und `src/format/word.ts`).
- Möglichkeit B: so lassen und auf die Korrektur im Paket warten.
- Empfehlung: A, weil ein Prüfwerkzeug möglichst wenig übersehen soll.

**4. Vorgangsnummer.** Die Art heißt jetzt „Vorgangs-/Kundennummer“. Darunter fallen auch Rechnungs-, Bestell-, Matrikel- und Mitgliedsnummern.

**5. Rückmeldung.** Alle 17 Fälle liefen durch das Werkzeug, als Text, Word und bei Tabellen als CSV sowie in der Oberfläche. 16 sind erledigt. Nr. 16 („Frau Holle“) bleibt, das war als kaum vermeidbar eingestuft. Die Fälle sind jetzt feste Tests. Die drei Wünsche sind für v1.4.0 offen.

**6. Stückelung und Namens-Nachsuche.** Beide sind weiter nötig und unverändert.
- Die Laufzeit wächst wie bisher überproportional: 100 KB 0,7 s, 200 KB 1,5 s, 400 KB 7,4 s.
- Ein Nachname ohne Zusammenhang wird nur erkannt, wenn die Person im selben Aufruf vorkommt.

**7. Lizenzen.** v1.3.0 bringt keine neuen Wortlisten mit. Wortlisten, `LIZENZEN.md` und Lizenztexte sind mit v1.2.0 identisch, die Anzeige unter „Lizenzen“ bleibt vollständig.

## Testergebnisse

| Gruppe | Ergebnis |
|---|---|
| Kern: Treffer, Fundstellen, Typen, 17 Fälle, Export | 118 von 118 |
| Build, CSP, Icons, Prüfsumme des Kopf-Moduls | 9 von 9 |
| Seite in Edge: Bedienung, 17 Fälle, Worker, keine Netzwerkzugriffe | 61 von 61 |
| Ansicht bei 375, 768 und 1280 px, Kontrast AA | 84 von 84 |

Nr. 18 ist nicht Teil der Tests, weil der Fall offen ist. Weiterhin nicht getestet: von Microsoft Word selbst gespeicherte Dateien, echte iPhone-Fotos, Firefox, Safari, Screenreader.

## Offene Punkte

1. Entscheidung zum Platzhalter (Punkt 3).
2. Postfächer meldet das Paket als `ADRESSE`, die Oberfläche nennt diese Art „Straße“. „Straße, Postfach“ wäre genauer. Nicht geändert, weil nicht beauftragt.
3. `npm audit` meldet wie bisher zwei Einträge („high“) zu `path-to-regexp`. Das Paket steckt nur im Testwerkzeug und wird nicht ausgeliefert.

## Nachtrag (28.12.2026)

- **Platzhalter wieder eingesetzt (Möglichkeit A):** Leere Zellen in CSV- und Word-Tabellen bekommen wieder „–“, mit dem Kommentar „bis personendaten-erkennung Nr. 18 behebt“ an beiden Stellen. Nr. 18 ist jetzt ein Test für beide Formate. Eine Gegenprobe ohne Platzhalter lässt ihn scheitern.
- **Verbleibende Lücke:** In reinen Textdateien (.txt, .md) mit Tabulatoren wirkt der Platzhalter nicht, dort besteht Nr. 18 bis zur Korrektur im Paket weiter.
- **Bezeichnungen:** „Kontonummer oder BLZ“ und „Vorgangs-, Kunden- oder Rechnungsnummer“ wie in pdf-zu-bild, dazu „Straße, Postfach“. pdf-zu-bild nennt `ADRESSE` noch „Straße“.
- **Tests:** 274 von 274 bestanden (Kern 120, Build 9, Seite 61, Ansicht 84). Die langen Bezeichnungen passen bei 375 px ohne Überlauf.
