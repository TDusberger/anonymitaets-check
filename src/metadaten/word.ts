// Kopie aus dem Projekt metadaten (src/formate/ooxml.ts), auf Word und auf das Lesen gekürzt. Änderungen dort nachziehen.
import type { Meta } from "../modell.ts";
import type { Paket } from "../format/paket.ts";
import { datumLesbar, kurz } from "./bytes.ts";
import { attr, nurText, wurzelZerlegen } from "./xml.ts";

type FeldRegel = { titel: string; datum?: boolean };
const CORE: Record<string, FeldRegel> = {
  creator: { titel: "Autor" }, lastModifiedBy: { titel: "Zuletzt bearbeitet von" }, title: { titel: "Titel" },
  subject: { titel: "Betreff" }, keywords: { titel: "Stichwörter" }, description: { titel: "Kommentar in den Eigenschaften" },
  category: { titel: "Kategorie" }, contentStatus: { titel: "Status" }, identifier: { titel: "Kennung" },
  created: { titel: "Erstellt am", datum: true }, modified: { titel: "Zuletzt geändert am", datum: true },
  lastPrinted: { titel: "Zuletzt gedruckt am", datum: true },
};
const APP: Record<string, string> = {
  Company: "Firma", Manager: "Vorgesetzter (Manager)", Template: "Vorlage", HyperlinkBase: "Basisadresse für Links",
};

/** Ohne Bezug zu einer Person, wird nicht gemeldet. */
const BELANGLOS = new Set(["language", "version", "revision"]);

/** Dokumenteigenschaften, Namen in Kommentaren und Änderungen, Pfad der Vorlage, Vorschaubild. */
export function wordAngaben(p: Paket, haupt: string): Meta[] {
  const out: Meta[] = [];
  const kern = (endung: string) => p.beziehungen("").find((r) => !r.extern && r.typ.endsWith("/" + endung) && p.hat(r.teil))?.teil;
  const kinder = (teil: string | undefined) => (teil && wurzelZerlegen(p.text(teil) ?? "")?.kinder) || [];

  for (const k of kinder(kern("metadata/core-properties"))) {
    if (BELANGLOS.has(k.lokal)) continue;
    const r = CORE[k.lokal] ?? { titel: `Eigenschaft „${k.lokal}“` };
    const w = nurText(k.inhalt);
    if (w) out.push({ titel: r.titel, wert: r.datum ? datumLesbar(w) : kurz(w) });
  }
  const software: string[] = [];
  for (const k of kinder(kern("extended-properties"))) {
    const w = nurText(k.inhalt);
    if (!w) continue;
    if (k.lokal === "Application" || k.lokal === "AppVersion") software.push(w);
    else if (APP[k.lokal] && !/^normal(\.dot[mx]?)?$/i.test(w)) out.push({ titel: APP[k.lokal], wert: kurz(w) });
  }
  if (software.length) out.push({ titel: "Software", wert: software.join(" ") });
  const custom = kern("custom-properties");
  for (const m of (custom && p.text(custom))?.matchAll(/<(?:\w+:)?property\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?property>/g) ?? []) {
    const w = kurz(nurText(m[2]));
    if (w) out.push({ titel: `Eigene Eigenschaft „${kurz(attr(m[1], "name") ?? "?", 50)}“`, wert: w });
  }

  const namen = new Set<string>();
  for (const n of p.namen()) {
    if (!n.startsWith(haupt.slice(0, haupt.lastIndexOf("/") + 1)) || !n.endsWith(".xml")) continue;
    for (const m of p.text(n)!.matchAll(/\s(?:w|w15):author\s*=\s*(?:"[^"]*"|'[^']*')/g)) {
      const w = attr(m[0], m[0].trim().split(/\s*=/)[0]);
      if (w) namen.add(w);
    }
  }
  for (const n of namen) out.push({ titel: "Name in Kommentaren oder Änderungen", wert: kurz(n) });

  const settings = p.beziehungen(haupt).find((x) => x.typ.endsWith("/settings") && !x.extern)?.teil;
  const vorlage = settings && p.beziehungen(settings).find((x) => x.typ.endsWith("/attachedTemplate"));
  if (vorlage) out.push({ titel: "Verknüpfte Dokumentvorlage (Pfad)", wert: kurz(vorlage.ziel), hinweis: "Kann den Benutzernamen enthalten." });
  const bild = kern("metadata/thumbnail");
  if (bild) out.push({ titel: "Vorschaubild", wert: `${Math.max(1, Math.round(p.groesse(bild) / 1024))} KB`, hinweis: "Zeigt meist die erste Seite, auch eine frühere Fassung." });
  return out;
}
