// Alle Tests: `npm test` (baut vorher über `pretest`). Die Gruppen sind unabhängig und laufen nebeneinander in
// eigenen Prozessen. Eine Gruppe allein: node tests/alle.mjs kern
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PROJEKT } from "./hilfen.mjs";
import { testdateienErzeugen } from "./testdateien.mjs";

const GRUPPEN = ["kern", "bauen", "seite", "wechsel", "ansicht"];
const ERGEBNIS = "@@ERGEBNIS@@";
const [einzeln, kind] = process.argv.slice(2);
if (!existsSync(join(PROJEKT, "dist", "index.html"))) { console.error("✗ dist fehlt – bitte zuerst „npm run build“."); process.exit(1); }
if (!kind) await testdateienErzeugen();

if (einzeln) {
  if (!GRUPPEN.includes(einzeln)) throw new Error(`Unbekannte Gruppe „${einzeln}“ (${GRUPPEN.join(", ")})`);
  const { titel, ok, nok, fehlschlaege } = await (await import(`./${einzeln}.test.mjs`)).ausfuehren();
  console.log(kind ? ERGEBNIS + JSON.stringify({ titel, ok, nok, fehlschlaege }) : `${nok ? "✗" : "✓"} ${titel}: ${ok} bestanden, ${nok} fehlgeschlagen`);
  process.stdout.write("", () => process.exit(nok ? 1 : 0));
} else {
  const beginn = Date.now();
  const ergebnisse = await Promise.all(GRUPPEN.map((name) => new Promise((fertig) => {
    const p = spawn(process.execPath, [fileURLToPath(import.meta.url), name, "kind"], { stdio: ["ignore", "pipe", "pipe"] });
    let aus = "";
    for (const s of [p.stdout, p.stderr]) s.setEncoding("utf8").on("data", (t) => (aus += t));
    p.on("close", (code) => {
      const [text, json] = aus.split(ERGEBNIS);
      console.log(text.trimEnd());
      fertig(json ? JSON.parse(json.split("\n")[0]) : { titel: name, ok: 0, nok: 1, fehlschlaege: [`Gruppe abgebrochen (Exit-Code ${code})`] });
    });
  })));
  console.log("\n================ Zusammenfassung ================");
  for (const g of ergebnisse) { console.log(`${g.nok ? "✗" : "✓"} ${g.titel}: ${g.ok} bestanden, ${g.nok} fehlgeschlagen`); for (const f of g.fehlschlaege) console.log(`     – ${f}`); }
  const nok = ergebnisse.reduce((s, g) => s + g.nok, 0);
  console.log(`Gesamt: ${ergebnisse.reduce((s, g) => s + g.ok, 0)} bestanden, ${nok} fehlgeschlagen (${Math.round((Date.now() - beginn) / 1000)} s)`);
  process.exit(nok ? 1 : 0);
}
