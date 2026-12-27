// Schmale Fassung von ../metadaten/src/modell.ts: nur, was zum Anzeigen gebraucht wird.
import type { Meta } from "../modell.ts";

/** Eine einzelne Angabe aus einem Sammelblock (XMP, IPTC). */
export interface Angabe { name: string; wert: string }

export const GERAET_WARNUNG = "Ordnet das Foto eindeutig einem Gerät zu.";

/** Ergänzt Angaben aus einem Block (XMP, IPTC); steht derselbe Wert schon da, entfällt die Wiederholung. */
export function ergaenzen(liste: Meta[], angaben: Angabe[], quelle: string): void {
  for (const a of angaben) if (!liste.some((m) => m.wert === a.wert)) liste.push({ titel: `${a.name} (${quelle})`, wert: a.wert });
}
