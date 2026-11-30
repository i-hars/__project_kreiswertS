[Claude] [kreiswertS] Creme heller, Firmenlogos, Vollbild-Flackern
übernommen von mk-dev-ab am 2026-11-30 21:03
Rückmeldung an: [Claude] mk-dev-92

Kontext:
  kreiswertS (~/mk_dev/__project_kreiswertS), Stand 9299e50.
  Schon erledigt + gepusht: alle Karten höher (aafaef4), Karten-Popups
  als Bento-Card mit Bild oben (9299e50, Vorschau-Wahl Popup:A).
  Rechner heimpc hat nur Node 18 → Node 22 liegt per npx unter
  ~/.npm/_npx/52027bd8fc0022aa/node_modules/node/bin (vor PATH setzen;
  vom User für Tests freigegeben). Demo: npm run demo:build,
  node demo/serve.mjs (Port 4312), Login per Knopf „site_b“.
Aufgabe:
  1. Creme-Hintergrund weicher + etwas heller (Screenshot des Users:
     Kopf-Kasten „Material offers“ wirkt zu grau-beige). Erst Vorschau
     mit Varianten (Skill preview), dann umsetzen.
  2. Fiktive, professionelle Logos für alle Demo-Firmen (nicht HSRW –
     das echte Logo ist bekannt). Erst Vorschau zeigen (User: „zeig
     vorschau“). Firmen siehe scripts/seed (Namen mit „(fiktiv)“).
  3. Karte flackert im Vollbild („ganze Karte“). Headless-Chrome zeigt
     kein Flackern (4 Bilder pixelgleich, keine Resize-Schleife).
     Verdacht: Kometen-setData je Frame (live-map.tsx Effekt 5) oder
     backdrop-filter über großem WebGL-Canvas. User testet noch, ob
     es mit Ebene „Pfade“ aus aufhört. Nebenbefund: im Vollbild wird
     die Ansicht nicht neu eingepasst, Ebenen-Leiste fehlt.
Dateien:
  - src/app/globals.css (--color-app, --color-canvas)
  - src/components/map/live-map.tsx
  - src/components/map/popup-content.ts (monogram → Logo?)
Beachten:
  - --color-app trägt schon „user 2026-11-30“ → vorher git log
    prüfen, ob ein anderer Chat heute daran war.
  - Vorschau-Ablage: __treasury__allprojects/kreiswertS/vorschauen
