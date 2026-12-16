# Artikulationscoach

Tägliches 9-Minuten-Training für klares, ruhiges und spontanes Sprechen. Reines HTML, CSS und JavaScript. Kein Server, keine KI, keine Kosten, alle Daten bleiben auf dem Gerät.

## Auf das Handy bringen

Mikrofon und Offline-Betrieb funktionieren nur über **https** (oder `localhost`). Ein Doppelklick auf `index.html` oder eine Adresse wie `http://192.168…` reicht daher nicht. Der Ordner muss einmal ins Netz gestellt werden. Das ist kostenlos:

- **GitHub Pages**: Konto auf github.com anlegen, neues Repository, alle Dateien dieses Ordners hochladen („Add file“, „Upload files“, `index.html` muss ganz oben liegen), dann „Settings“, „Pages“, Branch `main` und Ordner `/ (root)` wählen. Nach ein bis zwei Minuten steht dort die Adresse (`https://<name>.github.io/<repository>/`).
- **Cloudflare Pages** (Direct Upload) oder **Netlify Drop**: Ordner oder ZIP-Datei hochladen.

Danach die Adresse am Handy öffnen und zum Home-Bildschirm hinzufügen:

- iPhone (Safari): Teilen, dann „Zum Home-Bildschirm“. Wichtig, damit Safari die Daten nicht nach sieben Tagen ohne Nutzung löscht.
- Android (Chrome): Menü, dann „App installieren“.

## Änderungen an der App

- Bei jeder Änderung an einer Datei in `sw.js` die Zahl in `VERSION` erhöhen (`ac-shell-v4` usw.), sonst liefert der Service Worker die alten Dateien aus.
- Alle Dauern (Atmung, Zungenbrecher, Sprechzeit, Denkzeit, Abstand der Vergleichsaufnahmen …) stehen oben in `js/data.js` im Block `CFG`.
- Inhalte (Zungenbrecher, Themen, Fragen, Wörter, Challenges, Thema der Startaufnahme) stehen ebenfalls in `js/data.js`.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `index.html`, `css/style.css` | Gerüst und Gestaltung |
| `js/data.js` | alle Inhalte und Zeiten |
| `js/store.js` | Speicher (localStorage und IndexedDB), Backup, Aufnahmen, Serie |
| `js/session.js` | geführte Einheit, Timer, Aufnahme, Zählen, Selbstbewertung |
| `js/ui.js` | Ansichten, Router, Backup-Export und -Import, Start- und Vergleichsaufnahme |
| `js/charts.js` | Liniendiagramme und Kalender |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline-Betrieb und App-Icon |
