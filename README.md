# Dart Counter

Dart-Zähler als installierbare Web-App. Läuft auf iPhone, iPad, Android und Desktop, auch ohne Internet. Alle Daten bleiben auf dem Gerät.

**App:** https://mathiasweb-create.github.io/dart-counter/

## Spiele

X01 (301 bis 901, Single/Double/Master In und Out, Legs und Sätze), Cricket, Cut-Throat Cricket, Around the Clock, Shanghai, Killer, Halve-It, High Score, Bob’s 27, Count-Up und Training (Doppel, Feld, Checkout, Scoring).

## Entwicklung

```
npm install
npm run dev        # Entwicklungsserver
npm test           # Regeltests
npm run build      # Typprüfung und Build nach dist/
npm run preview    # Build lokal ansehen
npm run test:e2e   # Bedientests gegen den laufenden Preview-Server (braucht Playwright)
```

Jeder Push auf `main` testet, baut und veröffentlicht über GitHub Pages.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `src/core` | Spiellogik ohne Oberfläche: Engine, Checkout-Rechner, ein Modul je Spielmodus |
| `src/data` | IndexedDB, Zustand, Sicherung |
| `src/screens`, `src/ui` | Ansichten und Bausteine (Preact) |
| `src/styles.css` | Designsystem: Farben, Abstände, Schriftgrößen als Variablen |
| `src/sw.js` | Service Worker für den Offline-Betrieb |

Ein Spiel wird als Liste seiner Aufnahmen gespeichert, der Spielstand daraus neu berechnet. Rückgängig, Korrektur und Fortsetzen brauchen deshalb keine Sonderlogik in den Modi.

**Neuer Spielmodus:** Modul in `src/core/modes` anlegen, das `Mode` aus `types.ts` erfüllt, und in `modes/index.ts` eintragen. Einrichtung, Eingabe, Verlauf und Statistik entstehen aus der Definition.

## Regelvarianten

- **Halve-It:** ungerade Punktzahlen werden beim Halbieren aufgerundet.
- **Around the Clock:** Beim Springen muss das letzte Feld immer selbst getroffen werden.
- **High Score / Count-Up:** High Score entscheidet Gleichstand durch Stechen, Count-Up endet unentschieden.
- **Checkout-Quote:** Treffer geteilt durch Darts auf ein Abschlussfeld. Bei Rest 50 zählt nur ein erkennbarer Bull-Versuch.

Schrift: Archivo (SIL Open Font License, siehe `src/fonts/OFL.txt`). Icons: Lucide (ISC).
- **Leistungsentwicklung:** Ein Punkt je beendetem Spiel, sortiert nach Spielbeginn. 60+/100+/140+/180 als Anteil aller Aufnahmen (höhere zählen mit), Siegquote fortlaufend, Darts pro Leg nur innerhalb einer Variante. Spiele ohne erfasste Werte werden ausgelassen, nicht geschätzt.
