import { defineConfig, type Plugin } from "vite";
import { copyFileSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fussHtml, kopfHtml } from "./src/gemeinsam/kopf/kopf.ts";
import { LISTE_VERTRAULICH } from "./src/texte.ts";

const WURZEL = import.meta.dirname;
const lies = (p: string) => readFileSync(resolve(WURZEL, p), "utf8").trim();
const version = (paket: string) => JSON.parse(lies(`node_modules/${paket}/package.json`)).version as string;

// npm run build → dist/ (öffentlich unter https://check.dusberger.com/, Hosting auf Vercel)
export default defineConfig({
  base: "/",
  plugins: [vorladehelferErsetzen(), texteEinsetzen(), lizenztexteKopieren()],
  worker: { format: "es", plugins: () => [vorladehelferErsetzen()] },
  build: {
    target: "esnext",
    assetsInlineLimit: 0, // nichts als data:-URL einbetten (CSP, Worker als eigene Datei)
    modulePreload: false,
    chunkSizeWarningLimit: 2000,
    rolldownOptions: {
      output: {
        // Worker (.mjs) als .js ausliefern – dafür kennt jeder Webserver den MIME-Typ
        assetFileNames: (info) => (info.names[0]?.endsWith(".mjs") ? "assets/[name]-[hash].js" : "assets/[name]-[hash][extname]"),
      },
    },
  },
});

/** Ersetzt {{name}} in index.html. Unbekannte Platzhalter = Build-Fehler. */
function texteEinsetzen(): Plugin {
  const maskieren = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
  const werte: Record<string, string> = {
    kopfleiste: kopfHtml({ sprache: "de", aktuell: "anonymitaets-check" }),
    listeVertraulich: LISTE_VERTRAULICH,
    pdfjsVersion: version("pdfjs-dist"),
    fflateVersion: version("fflate"),
    textaufbereitungVersion: version("pdf-textaufbereitung"),
    lizenzPdfjs: maskieren(lies("node_modules/pdfjs-dist/LICENSE")),
    lizenzFflate: maskieren(lies("node_modules/fflate/LICENSE")),
    lizenzTextaufbereitung: maskieren(lies("node_modules/pdf-textaufbereitung/LICENSE")),
    lizenzInter: maskieren(lies("src/fonts/OFL-Inter.txt")),
    lizenzOutfit: maskieren(lies("src/fonts/OFL-Outfit.txt")),
  };
  const ersetzen = (s: string): string => s.replace(/\{\{(\w+)\}\}/g, (m, k: string) => {
    if (k in werte) return werte[k];
    throw new Error(`Unbekannter Platzhalter ${m} in index.html`);
  });
  // Gemeinsame Fußzeile aus dem Kopf-Modul; „Lizenzen“ mit der Liste aus src/lizenzliste.html (src/lizenzen.ts ergänzt
  // beim Aufklappen die Wortlisten)
  werte.fuss = fussHtml({ aktuell: "anonymitaets-check", lizenzen: ersetzen(lies("src/lizenzliste.html")) });
  return { name: "seitentexte", transformIndexHtml: { order: "pre", handler: ersetzen } };
}

/** Vites Vorladehelfer wird nicht gebraucht (modulePreload: false, kein nachgeladener Teil bringt CSS mit); wie pdf-zu-bild. */
function vorladehelferErsetzen(): Plugin {
  return {
    name: "vorladehelfer",
    apply: "build",
    enforce: "pre",
    load: (id) => (id === "\0vite/preload-helper.js" ? "export const __vitePreload = (laden) => laden();" : undefined),
  };
}

/** Lizenztexte der Wortlisten nach dist/lizenztexte/ (verlinkt aus src/lizenzen.ts). */
function lizenztexteKopieren(): Plugin {
  return {
    name: "lizenztexte",
    apply: "build",
    writeBundle(o) {
      const paket = resolve(WURZEL, "node_modules/personendaten-erkennung"), ziel = join(o.dir!, "lizenztexte");
      mkdirSync(ziel, { recursive: true });
      for (const d of readdirSync(join(paket, "lizenztexte"))) copyFileSync(join(paket, "lizenztexte", d), join(ziel, d));
      copyFileSync(join(paket, "LICENSE"), join(ziel, "personendaten-erkennung-LICENSE.txt"));
    },
  };
}
