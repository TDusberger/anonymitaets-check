// Web Worker: Dateien lesen (außer PDF) und Personendaten erkennen, damit die Seite bedienbar bleibt.
import { ladeWoerterbuecher } from "personendaten-erkennung";
import type { Format } from "./format/erkennen.ts";
import { Lesefehler, type Inhalt, type Kontext, type Pruefung } from "./modell.ts";
import { lesen, pruefen } from "./pruefen.ts";

export type Auftrag =
  | { art: "datei"; nr: number; format: Exclude<Format, "pdf">; name: string; kontext: Kontext; bytes: Uint8Array }
  | { art: "inhalt"; nr: number; name: string; kontext: Kontext; inhalt: Inhalt }
  | { art: "abbrechen"; nr: number };
export type Antwort =
  | { art: "bereit" }
  | { art: "ladefehler" }
  | { art: "fortschritt"; nr: number; anteil?: number }
  | { art: "fertig"; nr: number; pruefung: Pruefung }
  | { art: "fehler"; nr: number; text: string };

const senden = (a: Antwort) => postMessage(a);
let aktuell = 0;

// Wortlisten gleich beim Öffnen der Seite laden: Danach braucht die Prüfung kein Netz mehr
ladeWoerterbuecher().then(() => senden({ art: "bereit" }), () => senden({ art: "ladefehler" }));

addEventListener("message", async ({ data }: MessageEvent<Auftrag>) => {
  const { nr } = data;
  aktuell = nr;
  if (data.art === "abbrechen") return;
  try {
    const inhalt = data.art === "inhalt" ? data.inhalt : lesen(data.format, data.name, data.bytes);
    const pruefung = await pruefen(inhalt, data.name, data.kontext, (anteil) => senden({ art: "fortschritt", nr, anteil }), () => aktuell === nr);
    if (pruefung) senden({ art: "fertig", nr, pruefung });
  } catch (e) {
    if (!(e instanceof Lesefehler)) console.error(e);
    senden({ art: "fehler", nr, text: e instanceof Lesefehler ? e.message : "Die Datei konnte nicht geprüft werden. Vielleicht ist sie beschädigt." });
  }
});
