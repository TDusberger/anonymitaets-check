// Schneller Wechsel zwischen PDFs: nie eine Fehlermeldung, immer das Ergebnis der richtigen Datei.
// Jeder Abstand läuft in einer eigenen Seite, alle nebeneinander.
import { join } from "node:path";
import { browserStarten, FIX, gruppe } from "./hilfen.mjs";
import { serverStarten } from "./vercel-server.mjs";

const DATEIEN = Array.from({ length: 30 }, (_, i) => join(FIX, "wechsel", `${i}.pdf`));

export async function ausfuehren() {
  const g = gruppe("Schneller Wechsel zwischen PDFs");
  const s = await serverStarten(), browser = await browserStarten();
  const mitSeite = async (was, ablauf) => {
    const p = await (await browser.newContext()).newPage(), konsole = [];
    p.on("console", (m) => { if (m.type() === "error") konsole.push(m.text()); });
    p.on("pageerror", (e) => konsole.push(String(e)));
    try {
      await p.goto(s.url);
      await p.waitForSelector("html[data-bereit]", { state: "attached", timeout: 30_000 });
      // Auch Meldungen festhalten, die nur kurz zu sehen sind
      await p.evaluate(() => { const f = document.getElementById("fehler"); window.__fehler = []; new MutationObserver(() => { if (!f.hidden) window.__fehler.push(f.textContent); }).observe(f, { attributes: true, childList: true }); });
      const fertig = () => p.waitForFunction(() => document.getElementById("fortschritt").hidden && !(document.getElementById("ergebnis").hidden && document.getElementById("fehler").hidden), null, { timeout: 30_000 });
      const falsch = async (i) => {
        const x = await p.evaluate(() => ({ datei: document.getElementById("dateiname").textContent, werte: [...document.querySelectorAll(".werttext")].map((e) => e.textContent).join() }));
        return x.datei.startsWith(`${i}.pdf`) && x.werte.includes(`47110${String(i).padStart(2, "0")}`) ? "" : `${i}: ${x.datei} ${x.werte}`;
      };
      const maengel = [...await ablauf(p, fertig, falsch), ...konsole];
      g.pruefe(was, !maengel.length, maengel.slice(0, 3).join("; "));
    } catch (e) {
      g.pruefe(was, false, e.message.split("\n")[0]);
    } finally {
      await p.context().close();
    }
  };
  const meldungen = (p) => p.evaluate(() => window.__fehler);
  try {
    await Promise.all([
      ...[0, 100, 600].map((pause) => mitSeite(`30 PDFs, ${pause} ms nach dem Ergebnis die nächste: immer das richtige, nie eine Fehlermeldung`, async (p, fertig, falsch) => {
        const m = [];
        for (const [i, d] of DATEIEN.entries()) {
          await p.setInputFiles("#dateiwahl", d);
          await fertig();
          m.push(await falsch(i));
          if (pause) await p.waitForTimeout(pause);
        }
        return [...m.filter(Boolean), ...await meldungen(p)];
      })),
      // Ohne zu warten: Die vorige PDF wird noch geöffnet, gelesen oder gezeichnet
      ...[0, 20, 100, 600].map((pause) => mitSeite(`30 PDFs alle ${pause} ms, ohne auf das Ergebnis zu warten: Ergebnis der letzten, nie eine Fehlermeldung`, async (p, fertig, falsch) => {
        for (const d of DATEIEN) { await p.setInputFiles("#dateiwahl", d); if (pause) await p.waitForTimeout(pause); }
        await fertig();
        await p.waitForSelector(".blatt canvas");
        return [await falsch(29), ...await meldungen(p)].filter(Boolean);
      })),
      mitSeite("nach einer beschädigten PDF geht die nächste", async (p, fertig, falsch) => {
        await p.setInputFiles("#dateiwahl", join(FIX, "beschaedigt.pdf"));
        await fertig();
        const m = await meldungen(p);
        await p.setInputFiles("#dateiwahl", DATEIEN[7]);
        await fertig();
        return [/beschädigt/.test(m[0]) ? "" : "keine Meldung zur beschädigten PDF", await falsch(7)].filter(Boolean);
      }),
    ]);
  } finally {
    await browser.close();
    await s.schliessen();
  }
  return g;
}
