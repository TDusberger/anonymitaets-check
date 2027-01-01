// Quellen der Wortlisten für „Lizenzen“: nur Listen, die das Werkzeug ausliefert. Das medizinische Fachlexikon lädt
// personendaten-erkennung seit 1.6.2 nur mit ladeFachlexikon(); die Erkennung braucht es nicht, das Werkzeug ruft es nicht auf.
// scripts/check-build.mjs prüft, dass diese Listen nicht in dist/ liegen.
import { QUELLEN } from "personendaten-erkennung/quellen";

export const NICHT_GELADEN = ["fachwoerter-wikidata", "fachwoerter-wiktionary"];
export const QUELLEN_GELADEN = QUELLEN.filter((q) => !q.dateien.every((d) => NICHT_GELADEN.includes(d.replace(/\.ts$/, ""))));
