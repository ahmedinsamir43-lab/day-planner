# Kompass

Zielorientierte Tagesplanung, local-first. Du legst Missionen fest (langfristige Ziele), zerlegst sie in Aufgaben, planst den Tag und erfasst deine Zeit. Die zentrale Kennzahl sind **Missionsstunden**: erfasste Zeit auf Aufgaben, die zu einer Mission gehören.

Alle Daten liegen in IndexedDB auf deinem Gerät. Es gibt kein Konto und keinen Server.

## Entwickeln

```bash
npm install
npm run dev        # http://localhost:3000/app/
npm test           # Logik- und Datenbank-Tests (Vitest)
npm run lint
npm run build      # statischer Export nach out/
```

## Aufbau

- `src/lib/types.ts` – Datenmodell (Mission, Aufgabe, Zeiteintrag, Kalenderblock, Einstellungen)
- `src/lib/db.ts` – Dexie-Datenbank
- `src/lib/logic.ts` – reine, getestete Regeln (Sortierung, Übertrag, Missionsstunden, Zeitleiste)
- `src/lib/repo.ts` – alle Schreibzugriffe, inklusive Timer-Regeln
- `src/views/` – die Ansichten, `src/components/` – Bausteine
- `src/messages/` – Texte auf Deutsch und Englisch
