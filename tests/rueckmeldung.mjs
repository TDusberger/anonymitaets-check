// Die 17 Fälle aus ERKENNUNG-RUECKMELDUNG.md mit dem Ergebnis von personendaten-erkennung ab 1.3.0 (Kontext Medizin). Alle Angaben sind erfunden.
// Aufbau: [Nr., Text, erwartete Treffer als „TYP Wert“ in der Reihenfolge des Textes]
export const FAELLE = [
  [1, "Name\tPersonalnummer\tFallnummer\nKlara Birkenfeld\t77123\t4711882", ["PATIENT Klara Birkenfeld", "PERSONALNUMMER 77123", "FALLNUMMER 4711882"]],
  [2, "Unser Mieter Ottokar Wiesengrund zahlt nicht.", ["PERSON Ottokar Wiesengrund"]],
  [3, "klara.birkenfeld(at)example.org", ["EMAIL klara.birkenfeld(at)example.org"]],
  [3, "klara.birkenfeld [at] example [dot] org", ["EMAIL klara.birkenfeld [at] example [dot] org"]],
  [4, "Straße des 17. Juni 135, 10623 Berlin", ["ADRESSE Straße des 17. Juni 135", "PLZ 10623", "ORT Berlin"]],
  [5, "Postfach 1234, 10115 Berlin", ["ADRESSE Postfach 1234", "PLZ 10115", "ORT Berlin"]],
  [6, "Konto 532013000, BLZ 37040044", ["KONTONUMMER 532013000", "KONTONUMMER 37040044"]],
  [7, "https://www.linkedin.com/in/klara-birkenfeld", ["BENUTZERNAME klara-birkenfeld"]],
  [7, "@klara_birke auf Instagram", ["BENUTZERNAME klara_birke"]],
  [8, "Matrikelnummer 3141592", ["VORGANGSNUMMER 3141592"]],
  [8, "Mitgliedsnummer: 99812", ["VORGANGSNUMMER 99812"]],
  [9, "Mit freundlichen Grüßen\nKlara Birkenfeld", ["PERSON Klara Birkenfeld"]],
  [9, "Klara Birkenfeld", ["PERSON Klara Birkenfeld"]],
  [10, "Name;Vorname;Tel\nBirkenfeld;Klara;030 23125123", ["PATIENT Birkenfeld", "PATIENT Klara", "TELEFON 030 23125123"]],
  [11, "Name\tStation\tZimmer\tTelefon\nKlara Birkenfeld\t\t12\t030 23125123", ["PATIENT Klara Birkenfeld", "ZIMMER 12", "TELEFON 030 23125123"]],
  [12, "Am Alten Markt 3, 14467 Potsdam", ["ADRESSE Am Alten Markt 3", "PLZ 14467", "ORT Potsdam"]],
  [13, "Kundennummer 4711882", ["VORGANGSNUMMER 4711882"]],
  [14, "Bestellung 2024-0815 über 14 Stühle", ["VORGANGSNUMMER 2024-0815"]],
  [15, "Version 1.2.3.4 der Software", []],
  [16, "Frau Holle ist ein Märchen.", ["PATIENT Holle"]], // kaum vermeidbar
  [17, "Name\tFoto\nHenrike Seefeld\t–", ["PATIENT Henrike Seefeld"]],
];
/** Dieselben Treffer im allgemeinen Kontext: Personen sind keine Patienten. */
export const allgemein = (soll) => soll.map((x) => x.replace(/^PATIENT /, "PERSON "));
export const istTabelle = (text) => /[\t;]/.test(text);
