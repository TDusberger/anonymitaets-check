# Anonymitäts-Check

Werkzeug für **https://check.dusberger.com/**: Es prüft eine Datei auf Hinweise auf personenbezogene Daten, bevor Sie sie weitergeben. Die Datei wird nicht verändert, geschwärzt oder bereinigt. Weitere Werkzeuge finden Sie auf [www.dusberger.com](https://www.dusberger.com).

Alles läuft im Browser: kein Upload, kein Server-Code, kein Tracking, keine gespeicherten Daten. Sobald die Seite geladen ist, braucht sie keine Internetverbindung mehr.

> **Hinweise, keine Garantie.** Die Prüfung kann Angaben übersehen und harmlose Stellen melden. Zusammenhänge erkennt sie nicht, etwa wer mit „der Patient aus Zimmer 3“ gemeint ist. Lesen Sie die Datei immer selbst durch.

## Bedienung

1. Datei auswählen oder in das Feld ziehen, bis 100 MB.
2. Bei Arztbriefen, Befunden und ähnlichen Texten **Medizinische Unterlagen** einschalten, vor oder nach der Wahl der Datei. Personen gelten dann als Patienten, und mehr Stationen werden erkannt.
3. Oben steht, wie viele Hinweise in wie vielen Arten gefunden wurden und wie viele davon unsicher sind. Darunter steht, was nicht geprüft werden konnte, zum Beispiel Bilder. Ein roter Hinweis erscheint, wenn eine Tabelle in einer PDF nicht sicher gelesen werden konnte: Dort können Angaben fehlen, auch ganze Namen. Er steht auch ganz oben in der Liste, ein Klick zeigt die Tabelle in der Vorschau.
4. Die Liste ist nach Art gegliedert und lässt sich nach Art und Sicherheit filtern. Jeder Treffer im Text ist als sicher, wahrscheinlich oder unsicher gekennzeichnet; auch Unsicheres kann zutreffen, die Begründung steht dort dabei. Gleiche Werte sind zusammengefasst („3×“) und aufklappbar. Ein Klick auf einen Treffer zeigt die Stelle in der Vorschau.
5. Mit **kein Personenbezug** haken Sie Treffer ab. Das gilt nur, solange die Datei geöffnet ist.
6. Die Liste lässt sich als CSV oder Text speichern. **Sie enthält selbst personenbezogene Daten.**

## Was geprüft wird

Bei jeder Datei wird auch der Dateiname geprüft. Bilder und andere nicht prüfbare Inhalte in PDF und Word zählt das Werkzeug und nennt sie in der Liste unter „Nicht geprüft“ mit Fundstelle.

| Format | Geprüft | Nicht geprüft |
|---|---|---|
| Text (.txt, .csv, .md) | gesamter Text; UTF-8, UTF-16 oder Windows-1252 | – |
| PDF | Textebene, Formularfelder, Anmerkungen, E-Mail- und Telefonlinks, Metadaten | Bilder und Scans, angehängte Dateien |
| Word (.docx) | Text, Tabellen, Textfelder, Kopf- und Fußzeilen, Fuß- und Endnoten, Kommentare, gelöschter Text aus der Änderungsverfolgung, ausgeblendeter Text, Bildbeschreibungen, Links, Metadaten | Bilder, SmartArt, Diagramme, eingefügte Teildokumente, eingebettete Dateien |
| Bilder (.jpg, .png, .heic) | Metadaten: Aufnahmeort, Kamera, Autor, Datum | Bildinhalt |

Metadaten stehen in der Liste als „Versteckte Angaben“. Entfernen können Sie sie mit [metadaten.dusberger.com](https://metadaten.dusberger.com/) (nicht bei HEIC).

## Entwicklung

Voraussetzung: Node.js 24. Die Tests brauchen außerdem Microsoft Edge.

```bash
npm install
npm run dev          # Entwicklungsserver
npm run build        # Typprüfung, Build und Prüfung von dist/
npm test             # Build und alle Tests; eine Gruppe allein: node tests/alle.mjs kern
node tests/laufzeit.mjs  # misst die Laufzeit mit 400 KB, 2 MB und 5 MB
npm run testdateien  # erzeugt die Testdateien in tests/.tmp/testdateien
```

Alle Testdateien erzeugt ein Skript, ihre Inhalte sind erfunden.

- [src/main.ts](src/main.ts): Ablauf der Seite. [src/liste.ts](src/liste.ts) und [src/vorschau.ts](src/vorschau.ts) zeigen das Ergebnis.
- [src/worker.ts](src/worker.ts): liest Text, Word und Bilder und sucht Personendaten, getrennt von der Oberfläche. PDFs liest pdf.js mit seinem eigenen Worker.
- [src/format/](src/format/) und [src/metadaten/](src/metadaten/): je Format das Lesen von Text und Metadaten.
- [src/gemeinsam/kopf/](src/gemeinsam/kopf/): gemeinsame Kopfleiste, Seitenrahmen und Fußzeile (fussHtml), eine Kopie. Nicht hier ändern; die Prüfsumme wird bei jedem Build geprüft.
- [vercel.json](vercel.json): Sicherheits-Header. Die Content Security Policy verbietet mit `connect-src 'none'` jede Verbindung aus dem Code.

## Datenschutz und Impressum

Dateien und Ergebnisse verlassen das Gerät nicht. Es gelten [Impressum](https://www.dusberger.com/impressum/) und [Datenschutzerklärung](https://www.dusberger.com/datenschutz/) von dusberger.com.

## Lizenz

[MIT](LICENSE). Bibliotheken, Schriften und Wortlisten haben eigene Lizenzen, sie stehen auf der Seite unter **Lizenzen**: pdf.js (Apache-2.0), fflate (MIT), [pdf-textaufbereitung](https://github.com/TDusberger/pdf-textaufbereitung) (MIT), Inter und Outfit (SIL OFL 1.1), [personendaten-erkennung](https://github.com/TDusberger/personendaten-erkennung) (MIT, Wortlisten abweichend).
