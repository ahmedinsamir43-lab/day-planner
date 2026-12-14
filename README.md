# dayplanner

Ein Tagesplaner für den Browser: Aufgaben sammeln, auf Tage verteilen und der Reihe nach erledigen. Als einfache Liste zum Abhaken oder als Zeitblöcke im Kalender. Ohne Konto, alle Daten bleiben auf dem Gerät.

> **Beta.** dayplanner ist in der Erprobung: Funktionen können sich noch ändern. Live unter [samir-ahmedin.de/dayplanner](https://samir-ahmedin.de/dayplanner/).

![Tagesansicht im Timeboxing-Modus](docs/screenshots/day-timeboxing.png)

## Was die App kann

- **Tagesansicht mit zwei Arbeitsweisen.** *Liste*: Aufgaben in fester Reihenfolge, daneben Termine und der Eingang. *Timeboxing*: Aufgaben auf den Zeitplan ziehen oder mit „Tag einplanen“ automatisch auf die freien Zeiten verteilen. Umschalten per Schalter oder mit `T`.
- **Arbeit und Privat, einzeln ausblendbar.** Zwei Schalter in der Seitenleiste: jeder Bereich lässt sich für sich aus- und einblenden. Ausgeblendetes verschwindet nicht, sondern tritt blass zurück: Aufgaben stehen unter der Liste, Blöcke bleiben im Zeitplan und blockieren ihre Zeit; unter dem Zeiger sind sie wieder voll lesbar. In der Schnelleingabe legt `@privat` oder `@arbeit` den Bereich fest, nachträglich lässt er sich im Aufgaben- und im Block-Dialog ändern.
- **Übertragen aus Outlook & Co.** Einen Screenshot, kopierten Text oder eine `.ics`-Datei irgendwo einfügen (`Strg/⌘+V`), hineinziehen oder über „Übertragen“ wählen: Daraus werden mehrere Einträge mit Tag, Beginn und Ende, die sich prüfen, ändern und in einem Zug als Termine oder Aufgaben übernehmen lassen. Kalenderdateien werden exakt gelesen, tägliche und wöchentliche Serien für die nächsten acht Wochen aufgefächert. Was schon im Kalender steht, wird erkannt und abgewählt.
- **Rubriken.** Eigene Listen für Rezepte, Bücher, Filme oder was auch immer, mit eigenen Spalten (Text, Auswahl, Häkchen, Sterne, Zahl, Datum), als Tabelle oder Karten. Jeder Eintrag kann einen Link, Dateien (PDF, Bilder) und eine Notiz tragen und lässt sich mit einem Klick für heute einplanen.
- **Anpassbare Tagesansicht.** Über „Tagesansicht anpassen“ legst du fest, welche Bausteine der Tag zeigt (Aufgaben, Termine, Eingang, Zeitplan, einzelne Rubriken), in welcher Spalte und Reihenfolge. Liste und Timeboxing merken sich je eine eigene Anordnung.
- **Erledigtes bleibt sichtbar.** Erledigte Aufgaben und ihre Zeitblöcke werden in ihrer Farbe schraffiert statt ausgeblendet. Ebenso alles, was hinter der Jetzt-Linie liegt: Vergangene Blöcke und Termine sind im Zeitplan, bei „Termine“ und im Wochenkalender schraffiert; die Linie selbst leuchtet.
- **Dauer mit einem Klick.** Die Dauer einer Aufgabe wird direkt an der Karte aus festen Stufen gewählt (15 Minuten bis 3 Stunden), ohne Uhrzeiten einzutippen. Hat die Aufgabe schon einen Zeitblock, nimmt er die neue Länge an; umgekehrt merkt sich die Aufgabe die Länge, wenn ihr Block im Raster gezogen wird. Im Block-Dialog ergibt sich das Ende aus Beginn und Dauer.
- **Farben für Aufgaben.** Jede Aufgabe kann eine eigene Farbe bekommen; ohne eigene Farbe trägt sie die ihres Projekts. Die Farbe zeigt sich an der Karte, im Zeitplan und im Kalender und lässt sich auch im Block-Dialog wählen. Blöcke ohne Aufgabe und Termine bekommen dort eine eigene Farbe. Zur Wahl stehen 16 gedeckte Farben.
- **Aufgaben in den Kalender ziehen.** Im Wochenkalender liegen die offenen Aufgaben der Woche und der Eingang in einer Leiste neben dem Raster. Eine Aufgabe auf Tag und Uhrzeit ziehen gibt ihr einen Zeitblock: so lang wie ihre Schätzung, im Viertelstundenraster, und ist die Zeit belegt, rückt sie in die nächste Lücke. Die Vorschau zeigt schon beim Ziehen, wo sie landet. Die Uhr an der Aufgabe vergibt die nächste freie Zeit ohne Ziehen; in der Tagesansicht reicht es, eine Aufgabe auf „Termine“ fallen zu lassen. In der Leiste lassen sich Aufgaben auch anlegen, abhaken und mit dem Stift bearbeiten.
- **Google Kalender.** Der Hauptkalender wird in beide Richtungen abgeglichen: Google-Termine erscheinen im Zeitplan, eigene Blöcke und Termine ab heute werden in Google eingetragen; Verschieben, Umbenennen und Löschen folgt auf der jeweils anderen Seite. Jeder Termin kann hier eine eigene Farbe bekommen, auf Wunsch für alle Termine mit demselben Titel, auch künftige; die Farbe übersteht jeden Abgleich.
- **Wochenplan, Kalender, Fokus, Rückblick.** Aufgaben auf sieben Tage verteilen, Blöcke im Wochenraster aufziehen und verschieben, eine Aufgabe im Vollbild bearbeiten, am Ende der Woche sehen, was erledigt ist und wohin die Zeit ging.
- **Zeiterfassung.** Ein Timer pro Aufgabe, immer nur einer gleichzeitig. Er übersteht ein Neuladen; Abhaken stoppt ihn.
- **Tastatur zuerst.** `N` neue Aufgabe, `F` Fokus, `T` Liste/Timeboxing, `Strg/⌘+K` Befehlspalette, `↑/↓` markieren, `Leertaste` Timer, `Strg/⌘+Enter` abschließen, `?` Übersicht.
- **Offline und installierbar.** Nach dem ersten Besuch läuft die App ohne Netz und lässt sich auf Desktop und Handy wie eine App installieren.
- **Deutsch und Englisch, hell und dunkel.**

| Liste | Rückblick |
| --- | --- |
| ![Tagesansicht als Liste](docs/screenshots/day-list.png) | ![Wochenrückblick](docs/screenshots/review.png) |

| Übertragen | Kalender |
| --- | --- |
| ![Termine aus einem Screenshot übertragen](docs/screenshots/import.png) | ![Wochenkalender](docs/screenshots/calendar.png) |

| Rubrik | Tagesansicht anpassen |
| --- | --- |
| ![Rubrik Rezepte als Tabelle](docs/screenshots/collection.png) | ![Tagesansicht anpassen](docs/screenshots/customize.png) |

![Landingpage](docs/screenshots/landing.png)

## Loslegen

Voraussetzung: Node.js 20 oder neuer.

```bash
npm install
```

```bash
npm run dev
```

Danach läuft die App unter `http://localhost:3000`: die Landingpage unter `/`, der Planer unter `/app/`. In der leeren App gibt es den Knopf **Beispieldaten laden**, um sich umzusehen.

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver |
| `npm run build` | Statischer Export nach `out/`, inklusive Service Worker |
| `npm start` | Liefert `out/` lokal aus |
| `npm test` | Unit-Tests (Vitest) |
| `npm run test:e2e` | End-to-End-Tests (Playwright), baut vorher selbst |
| `npm run lint`, `npm run typecheck` | ESLint und TypeScript |

Für die End-to-End-Tests einmalig den Browser installieren:

```bash
npx playwright install chromium
```

## Google Kalender einrichten

Die App spricht direkt aus dem Browser mit Google. Dafür braucht sie eine eigene OAuth-Client-ID; ein Server oder ein Geheimnis ist nicht nötig.

1. In der [Google Cloud Console](https://console.cloud.google.com/) ein Projekt anlegen und die **Google Calendar API** aktivieren.
2. Den OAuth-Zustimmungsbildschirm einrichten (Typ „Extern“, sich selbst als Testnutzer eintragen).
3. Unter **APIs & Dienste → Anmeldedaten** eine **OAuth-Client-ID** vom Typ **Webanwendung** erstellen.
4. Als **Autorisierte JavaScript-Quelle** die Adresse eintragen, unter der die App läuft, zum Beispiel `http://localhost:3000`.
5. In der App **Einstellungen → Google Kalender** öffnen, die Client-ID einfügen und **Synchronisieren** wählen.

Geholt werden die Termine des Hauptkalenders von 14 Tagen zurück bis 60 Tage voraus. Ganztägige und abgesagte Termine werden ausgelassen. Der Abgleich läuft in beide Richtungen: Änderungen in Google kommen beim nächsten Synchronisieren an, und eigene Blöcke und Termine ab heute werden mit Titel und Zeit in den Hauptkalender geschrieben, dort geändert und beim Löschen auch dort gelöscht. Dafür fragt Google nach Zugriff auf die Termine des Kalenders (`calendar.events`). Nach einem Klick auf „Synchronisieren“ gleicht die App etwa eine Stunde lang von selbst ab, solange sie offen ist. „Verbindung trennen“ entfernt die geholten Termine wieder; was in Google eingetragen wurde, bleibt dort stehen.

Stand der Prüfung: Die Umwandlung der Termine und der Abgleich sind durch Tests abgedeckt. Der Anmeldefluss selbst braucht eine echte Client-ID und ist noch nicht gegen Google ausprobiert.

## Daten und Privatsphäre

- Alles liegt in der IndexedDB des Browsers. Es gibt keinen Server und kein Konto.
- Die Texterkennung für Screenshots (tesseract.js mit deutschen und englischen Sprachdaten) wird von der App selbst ausgeliefert und läuft auf dem Gerät. Bilder verlassen es nicht.
- Die einzige Verbindung nach außen ist die zu Google, und nur, wenn die Kalender-Synchronisierung eingerichtet ist. Dann gehen Titel und Zeiten der eigenen Blöcke und Termine an den eigenen Google Kalender.
- **Einstellungen → Deine Daten**: Sicherung als JSON-Datei herunterladen und wieder einspielen. Angehängte Bilder und Dateien sind in der Sicherung nicht enthalten.
- Wer die Browserdaten löscht, löscht auch die Daten der App. Geräte gleichen sich nicht untereinander ab.

## Aufbau

- **Next.js (App Router) als statischer Export**, React, TypeScript, Tailwind CSS. Das Ergebnis in `out/` sind reine Dateien für jeden statischen Webspace.
- **Dexie / IndexedDB** ist die einzige Datenquelle. `src/lib/data.tsx` hält alles live im Speicher, die Ansichten leiten daraus mit reinen Funktionen ab.
- **`src/lib/logic.ts`**: Regeln ohne Seiteneffekte (Sortierung, Übertrag offener Aufgaben, Schnelleingabe, Zeitauswertung, automatisches Einplanen, Rückblick).
- **`src/lib/repo.ts`**: jeder Schreibzugriff, damit tabellenübergreifende Regeln überall gelten (ein Timer gleichzeitig, Abhaken stoppt den Timer).
- **`src/lib/google.ts`**, **`src/lib/capture.ts`**, **`src/lib/ics.ts`**, **`src/lib/ocr.ts`**: Kalenderabgleich, Einträge aus Text, Kalenderdateien, Texterkennung.
- **`src/lib/collections.ts`**, **`src/lib/dashboard.ts`**: Regeln für Rubriken (Vorlagen, Werte, sichere Links) und für die Anordnung der Tagesansicht.
- **`src/views/`**: eine Datei pro Ansicht. **`src/components/`**: Seitenleiste, Aufgabenkarte, Zeitraster, Dialoge.
- **`src/messages/`**: alle Texte auf Deutsch und Englisch. Ein Test prüft, dass beide Sprachen dieselben Schlüssel haben und kein verwendeter Schlüssel fehlt.
- **`scripts/copy-ocr.mjs`** kopiert die Texterkennung nach `public/ocr`, **`scripts/build-sw.mjs`** erzeugt nach dem Build den Service Worker.

Offene Aufgaben vergangener Tage wandern beim Öffnen der App nach oben auf die Liste von heute.

## Veröffentlichen

`npm run build` erzeugt `out/`. Der Ordner lässt sich auf jedem statischen Hosting ablegen (zum Beispiel Vercel, Netlify, Cloudflare Pages, GitHub Pages).

Soll die App nicht an der Wurzel der Domain liegen, sondern in einem Ordner, bekommt der Build den Pfad mit:

```bash
NEXT_PUBLIC_BASE_PATH=/dayplanner npm run build
```

Links, Dateien, Service Worker und Web-App-Manifest richten sich dann nach diesem Ordner; `out/` wird als `dayplanner/` auf den Server gelegt. So läuft die App unter [samir-ahmedin.de/dayplanner](https://samir-ahmedin.de/dayplanner/).

Für Google Kalender muss die Adresse der veröffentlichten App als JavaScript-Quelle bei der Client-ID eingetragen sein.

## Grenzen und nächste Schritte

- Kein Abgleich zwischen Geräten; der Umzug geht über die Sicherungsdatei.
- Google Kalender: nur der Hauptkalender; der Abgleich in beide Richtungen ist noch nicht gegen Google ausprobiert.
- Eine eigene Handy-App gibt es noch nicht. Bis dahin lässt sich die App auf dem Handy über „Zum Startbildschirm hinzufügen“ installieren. Weil der Build aus reinen Dateien besteht, kann er später in eine App-Hülle (zum Beispiel Capacitor oder Tauri) gepackt werden.
- Die Texterkennung liest gedruckten Text gut, Handschrift und sehr kleine Schrift nicht verlässlich. Bei Kalender-Screenshots braucht sie Ansichten, in denen die Uhrzeiten bei den Terminen stehen (Liste, Agenda); ein reines Raster mit Zeitachse am Rand lässt sich so nicht zuordnen. Dafür ist die `.ics`-Datei der sichere Weg.
- Kalenderdateien: Monatliche und jährliche Serien werden nur mit ihrem ersten Termin übernommen; Zeitzonen-Angaben (`TZID`) gelten als Ortszeit.
- Dateien an Rubrik-Einträgen sind auf 25 MB begrenzt und liegen wie alles andere nur im Browser.
