# 17. Telepíthető app, kapcsolat nélkül az utolsó nézettel

Állapot: elfogadva (2026-12-28)

## Kontextus

Túrán gyakran nincs térerő, pedig ott kell az előrejelzés. Az oldalnak telepíthetőnek kell lennie, és kapcsolat nélkül is meg kell mutatnia, amit a felhasználó korábban megnézett. Közben az adatkezelési tájékoztató szerint a látogató böngészőjében semmit nem tárolunk (ADR-0015, ADR-0016).

## Döntés

- **Csak a telepített app tárol.** A service worker és az utolsó nézet a telepítéskor (`appinstalled`), iOS-en az ikonról való első indításkor kapcsol be. Aki csak a böngészőben nézi az oldalt, annál továbbra sem marad semmi. A tájékoztató ezt leírja.
- **Két rész egy service workerben** (`public/sw.js`). Az app fájljait az Angular `ngsw-worker.js`-e tölti le előre, ellenőrzi és frissíti (`ngsw-config.json`). Az előrejelzést és az alaptérképet saját kód teszi el, mert az ngsw a PMTiles részletkéréseit (Range, 206) nem tudja tárolni.
- **Mi mentődik.** Amit a felhasználó megnézett: a futás fájljai örökre ugyanazok, ezért a gyorsítótárból jönnek. A `latest.json` és a térképstílus a hálózatról, 4 másodperc után vagy hiba esetén a mentettből, így gyenge térerőn is elindul. Az új futás csak akkor lép a régi helyére, ha már egy csempéje is megjött; ekkor törlődnek a régi futás fájljai, az alaptérképből pedig az utolsó 200 fájl marad. Így a félbeszakadt frissítés nem viszi el a mentett előrejelzést.
- **Utolsó nézet.** A hely, a zoom, a tevékenység, a kiválasztott pont és a nyelv; a nap nem, mert elmúlik.
- **Kapcsolat nélkül feltűnő sáv** mondja meg, hogy mentett előrejelzés látszik, és mikori. Egy régi előrejelzés a hegyen félrevezethet.
- **Ikon:** a favicon napmosolya fehér alapon (`public/icons/`); a maszkolható változatban a rajz a biztos zónában van.

## Következmények

- Az új app-verzió a telepített appban a következő indításkor jelenik meg, mert az ngsw a mentett verzióval indul, és a háttérben frissít.
- Amit a Pages Worker vagy külön HTML-fájl szolgál ki (`/api`, `/hu`, `/en`), azt az `ngsw-config.json` `navigationUrls` listájában ki kell zárni, különben a telepített appban a kezdőlap jön helyette. Az `/api` nélkül a Google-belépés is elromlana.
- A `meteojoy.pages.dev` címen a service worker nem kapcsol be: onnan átirányítás lesz a `meteojoy.com`-ra, és a mentett app ezt elfedné.
- Vészkikapcsolás: ha a kitelepített oldalon nincs `ngsw.json` (404), az ngsw törli magát a felhasználóknál.
- Ha később mindenkinél kell az offline működés, elég az `installed()` feltétel elhagyása a `core/pwa/pwa.ts`-ben, és a tájékoztató módosítása.
