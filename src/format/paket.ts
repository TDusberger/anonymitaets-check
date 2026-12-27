// Office-Datei (ZIP) lesen: Teile und ihre Beziehungen. Nach dem Projekt metadaten (src/formate/ooxml.ts), nur lesend.
import { unzipSync } from "fflate";
import { Lesefehler } from "../modell.ts";
import { attr } from "../metadaten/xml.ts";

export interface Beziehung { id: string; typ: string; ziel: string; extern: boolean; teil: string }

/** Schutz vor Dateien, die beim Entpacken riesig werden. */
const GRENZE = 300_000_000;

const verzeichnis = (teil: string) => teil.slice(0, Math.max(0, teil.lastIndexOf("/")));

export class Paket {
  private teile: Record<string, Uint8Array>;
  /** Alle Dateien im Archiv mit Größe, auch nicht entpackte (Bilder, eingebettete Dateien). */
  private groessen = new Map<string, number>();
  constructor(b: Uint8Array) {
    let summe = 0;
    try {
      this.teile = unzipSync(b, {
        filter: (f) => {
          this.groessen.set(f.name, f.originalSize);
          if (!/\.(xml|rels)$/i.test(f.name)) return false;
          summe += f.originalSize;
          if (summe > GRENZE) throw new Lesefehler("Das Dokument ist entpackt zu groß für die Prüfung im Browser.");
          return true;
        },
      });
    } catch (e) {
      if (e instanceof Lesefehler) throw e;
      throw new Lesefehler("Die Datei ist beschädigt oder kein Word-Dokument.");
    }
  }
  hat(n: string): boolean { return this.groessen.has(n); }
  namen(): string[] { return [...this.groessen.keys()]; }
  groesse(n: string): number { return this.groessen.get(n) ?? 0; }
  text(n: string): string | undefined {
    const d = this.teile[n];
    return d && new TextDecoder(d[0] === 0xff && d[1] === 0xfe ? "utf-16le" : "utf-8").decode(d);
  }
  beziehungen(teil: string): Beziehung[] {
    const dir = verzeichnis(teil);
    const xml = this.text(`${dir ? dir + "/" : ""}_rels/${teil.slice(dir ? dir.length + 1 : 0)}.rels`);
    return [...(xml?.matchAll(/<(?:\w+:)?Relationship\b[^>]*>/g) ?? [])].map(([tag]) => {
      const ziel = attr(tag, "Target") ?? "", extern = attr(tag, "TargetMode") === "External";
      return { id: attr(tag, "Id") ?? "", typ: attr(tag, "Type") ?? "", ziel, extern, teil: extern ? "" : aufloesen(dir, ziel) };
    });
  }
}

function aufloesen(dir: string, ziel: string): string {
  let z = ziel.split("#")[0];
  try { z = decodeURIComponent(z); } catch { /* unverändert */ }
  if (z.startsWith("/")) return z.slice(1);
  const teile = dir.split("/").filter(Boolean);
  for (const s of z.split("/")) {
    if (s === "..") teile.pop();
    else if (s && s !== ".") teile.push(s);
  }
  return teile.join("/");
}
