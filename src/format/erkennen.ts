// Format am Dateiinhalt bestimmen, nicht nur an der Endung.
import { beginntMit } from "../metadaten/bytes.ts";
import { Lesefehler } from "../modell.ts";

export type Format = "text" | "pdf" | "word" | "jpeg" | "png" | "heic";

export const FORMATE = "Geprüft werden Text (.txt, .csv, .md), PDF, Word (.docx) und Bilder (.jpg, .png, .heic).";
const NICHT = "Dieses Format wird nicht geprüft.";

/** kopf: die ersten rund 1.000 Bytes. */
export function formatErkennen(name: string, kopf: Uint8Array): Format {
  if (!kopf.length) throw new Lesefehler("Die Datei ist leer.");
  const endung = /\.([^.]+)$/.exec(name.toLowerCase())?.[1] ?? "";
  if (kopf[0] === 0xff && kopf[1] === 0xd8 && kopf[2] === 0xff) return "jpeg";
  if (kopf[0] === 0x89 && beginntMit(kopf, "PNG", 1)) return "png";
  if (beginntMit(kopf, "ftyp", 4) && /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(new TextDecoder("latin1").decode(kopf.subarray(8, 12)))) return "heic";
  if (new TextDecoder("latin1").decode(kopf).includes("%PDF-")) return "pdf";
  if (beginntMit(kopf, "PK\x03\x04") && endung === "docx") return "word";
  if (["txt", "csv", "md"].includes(endung)) return "text";
  // Richtige Endung, aber anderer Inhalt
  if (["pdf", "docx", "jpg", "jpeg", "png", "heic", "heif"].includes(endung)) {
    if (endung === "docx" && kopf[0] === 0xd0 && kopf[1] === 0xcf) throw new Lesefehler("Das Word-Dokument ist mit einem Kennwort geschützt. Bitte zuerst den Schutz in Word entfernen.");
    throw new Lesefehler(`Die Datei ist beschädigt oder keine echte .${endung}-Datei.`);
  }
  if (endung === "doc") throw new Lesefehler(`Ältere Word-Dateien (.doc) bitte zuerst in Word als .docx speichern. ${FORMATE}`);
  throw new Lesefehler(`${NICHT} ${FORMATE}`);
}
