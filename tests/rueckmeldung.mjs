// Fälle aus ERKENNUNG-RUECKMELDUNG.md (Nr. 18 und 19 stehen in kern.test.mjs) und Korrekturen am Paket (Nr. „v1.4.2“), Ergebnis mit personendaten-erkennung ab 1.4.2 (Kontext Medizin). Alle Angaben sind erfunden.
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
  [20, "Name\tFallnummer\nHenrike Seefeld\t4711555", ["PATIENT Henrike Seefeld", "FALLNUMMER 4711555"]],
  [20, "Name;Fallnummer\nHenrike Seefeld;4711555", ["PATIENT Henrike Seefeld", "FALLNUMMER 4711555"]],
  [20, "Name\tStation\tZimmer\tFallnummer\nHenrike Seefeld\t\t\t4711555", ["PATIENT Henrike Seefeld", "FALLNUMMER 4711555"]],
  ["v1.4.2", "Name\tAlter\tFallnummer\nHenrike Seefeld\t93\t4711555\nKlara Birkenfeld\t47\t4711556", ["PATIENT Henrike Seefeld", "ALTER 93", "FALLNUMMER 4711555", "PATIENT Klara Birkenfeld", "FALLNUMMER 4711556"]],
  ["v1.4.2", "Name\tHaltbarkeit\tFallnummer\nHenrike Seefeld\tgut\t4711555", ["PATIENT Henrike Seefeld", "FALLNUMMER 4711555"]],
  ["v1.4.2", "Kostenträger:\nName\tIK\tFallnummer\nHenrike Seefeld\t109519005\t4711555", ["PATIENT Henrike Seefeld", "KRANKENKASSE 109519005", "FALLNUMMER 4711555"]],
];
/** Dieselben Treffer im allgemeinen Kontext: Personen sind keine Patienten. */
export const allgemein = (soll) => soll.map((x) => x.replace(/^PATIENT /, "PERSON "));
export const istTabelle = (text) => /[\t;]/.test(text);
