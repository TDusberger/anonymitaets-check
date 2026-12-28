// Texte der Seite: Bezeichnungen der Arten, Zusammenfassung, Hinweise.
import type { ErsetzTyp, Sicherheit } from "personendaten-erkennung";
import { hatText, type Art, type Kontext, type Luecke, type Pruefung, type Sorte } from "./modell.ts";

/** Adresse des Repositories (gleich dem Feld „quellcode“ in apps.ts des Kopf-Moduls); erlaubter externer Link in scripts/check-build.mjs. */
export const QUELLCODE = "https://github.com/TDusberger/anonymitaets-check";

/** Anzeigenamen der Typen aus personendaten-erkennung (medizinische Unterlagen). Bringt das Paket einen neuen Typ, scheitert tsc hier. Reihenfolge = Anzeige. */
export const ARTEN: Record<Art, string> = {
  PATIENT: "Person (Patient, Betroffene)", ANGEHOERIGER: "Person (Angehörige)", ARZT: "Person (ärztlicher Dienst)", PFLEGE: "Person (Pflege)",
  PERSONAL: "Person (weiteres Personal)", PERSON: "Person (andere)", GEBURTSDATUM: "Geburtsdatum", ALTER: "Alter ab 90",
  ADRESSE: "Straße, Postfach", PLZ: "Postleitzahl", ORT: "Ort", TELEFON: "Telefon", EMAIL: "E-Mail",
  KVNR: "Versichertennummer", RVNR: "Rentenversicherungsnummer", STEUER_ID: "Steuer-ID", AUSWEISNUMMER: "Ausweisnummer",
  FALLNUMMER: "Fallnummer", PATIENTENNUMMER: "Patientennummer", AUFTRAGSNUMMER: "Auftragsnummer", VORGANGSNUMMER: "Vorgangs-, Kunden- oder Rechnungsnummer",
  PERSONALNUMMER: "Personalnummer", ARZTNUMMER: "Arztnummer", KENNZEICHEN: "Kfz-Kennzeichen", IBAN: "IBAN", KONTONUMMER: "Kontonummer oder BLZ", KREDITKARTE: "Kreditkarte",
  BENUTZERNAME: "Benutzername", PASSWORT: "Passwort", SCHLUESSEL: "Zugangsschlüssel", IP_ADRESSE: "IP-Adresse", RECHNERNAME: "Rechnername",
  PERSONENMERKMAL: "Persönliches Merkmal", BERUF: "Beruf", ARBEITGEBER: "Arbeitgeber", KRANKENKASSE: "Krankenkasse", EINRICHTUNG: "Einrichtung",
  STATION: "Station", ZIMMER: "Zimmer", DATUM: "Datum", METADATEN: "Versteckte Angaben (Metadaten)",
} satisfies Record<ErsetzTyp | "METADATEN", string>;

/** Außerhalb der Medizin ist PERSON der Normalfall und steht vorn; PATIENT gibt es dort nur bei „Patientin …“. */
const ARTEN_ALLGEMEIN: Record<Art, string> = { ...ARTEN, PERSON: "Person", PATIENT: "Person (Patient)" };

export const arten = (k: Kontext) => (k === "medizin" ? ARTEN : ARTEN_ALLGEMEIN);
export const reihenfolge = (k: Kontext): Art[] => {
  const alle = Object.keys(ARTEN) as Art[];
  return k === "medizin" ? alle : ["PERSON", ...alle.filter((a) => a !== "PERSON")];
};

/** Stufen in der Reihenfolge der Anzeige, mit Erklärung. */
export const STUFEN: Record<Sicherheit, string> = {
  sicher: "eindeutiges Muster, zum Beispiel mit Prüfziffer, Beschriftung oder Spaltenkopf",
  wahrscheinlich: "Wortliste und Zusammenhang, zum Beispiel Vorname und Nachname",
  unsicher: "nur aus dem Zusammenhang vermutet, bitte besonders prüfen",
};
const STUFENFOLGE = Object.keys(STUFEN);
/** Sortierwert: sicher vor unsicher, ohne Stufe (versteckte Angaben) zuerst. */
export const stufenRang = (s?: Sicherheit) => (s ? STUFENFOLGE.indexOf(s) : -1);

export const NICHTS = "Die automatische Prüfung hat nichts gefunden. Sie kann Angaben übersehen – bitte trotzdem selbst durchsehen.";
const NICHTS_IM_TEXT = "Im Text selbst hat die automatische Prüfung nichts gefunden. Sie kann Angaben übersehen – bitte trotzdem selbst durchsehen.";

export const UNGEPRUEFT = "Nicht geprüft";
const SORTEN: Record<Sorte, [einzahl: string, mehrzahl: string]> = {
  bild: ["Bild", "Bilder"], geloeschtesBild: ["gelöschtes Bild (noch enthalten)", "gelöschte Bilder (noch enthalten)"],
  smartart: ["SmartArt-Grafik", "SmartArt-Grafiken"], diagramm: ["Diagramm", "Diagramme"], teildokument: ["eingefügtes Teildokument", "eingefügte Teildokumente"],
  objekt: ["eingebettetes Objekt", "eingebettete Objekte"], datei: ["enthaltene Datei", "enthaltene Dateien"],
};
export const lueckenZahl = (l: Luecke[]) => l.reduce((s, x) => s + Object.values(x.anzahl).reduce((a, b) => a + b, 0), 0);
/** „2 Bilder, 1 Diagramm“ über alle übergebenen Stellen. */
export const lueckenText = (l: Luecke[]) => (Object.keys(SORTEN) as Sorte[]).flatMap((s) => {
  const n = l.reduce((a, x) => a + (x.anzahl[s] ?? 0), 0);
  return n ? [`${n} ${SORTEN[s][n === 1 ? 0 : 1]}`] : [];
}).join(", ");
export const inhaltUngeprueft = (l: Luecke) => `${lueckenText([l])} – Inhalt wird nicht geprüft`;

/** Zusammenfassung über der Liste. Sagt nie, die Datei sei frei von Personendaten. */
export function zusammenfassung(p: Pick<Pruefung, "treffer" | "bloecke" | "ungeprueft">): { titel: string; unsicher: string; zusatz: string; luecken: string } {
  const luecken = p.ungeprueft.length ? `${UNGEPRUEFT}: ${lueckenText(p.ungeprueft)}. Bitte selbst ansehen.` : "";
  const n = p.treffer.length, k = new Set(p.treffer.map((t) => t.art)).size;
  if (!n) return { titel: NICHTS, unsicher: "", zusatz: "", luecken };
  const imText = p.treffer.some((t) => t.block >= 0 && p.bloecke[t.block].bereich !== "dateiname");
  const u = p.treffer.filter((t) => t.sicherheit === "unsicher").length;
  return {
    unsicher: u ? `Davon ${u} unsicher – bitte besonders prüfen.` : "",
    titel: `${n} ${n === 1 ? "Hinweis" : "Hinweise"} in ${k} ${k === 1 ? "Art" : "Arten"} gefunden`,
    zusatz: !imText && hatText(p) ? NICHTS_IM_TEXT : "", luecken,
  };
}

export const LISTE_VERTRAULICH = "Die Liste enthält selbst personenbezogene Daten. Bitte so sorgfältig aufbewahren und löschen wie die Datei.";
export const KEIN_BEZUG = "kein Personenbezug";
export const LADEFEHLER = "Die Wortlisten konnten nicht geladen werden. Bitte die Internetverbindung prüfen und die Seite neu laden.";
