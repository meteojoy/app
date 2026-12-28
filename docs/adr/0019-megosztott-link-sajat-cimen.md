# 19. A megosztott térképlinknek saját címe van, a felirata a helyet és a napot mondja

Állapot: elfogadva (2026-12-28)

## Kontextus

A térkép állapota az URL-ben van, de az üzenetküldők és a közösségi oldalak szkript nélkül olvassák a lapot, ezért minden link előnézete ugyanaz az angol szöveg és kép volt.

## Döntés

- **A „Megosztás” gomb `/hu/map?…` vagy `/en/map?…` címet ad**, a térkép paramétereivel (`worker/share.ts`). A nyelv a küldőé, és csak a feliratra vonatkozik: a megnyitó a saját böngészője nyelvén kapja a térképet (ADR-0016).
- **A böngészőt a Worker azonnal a térképre viszi** (302, `/?…`), a robot a feliratot kapja: „Mátraháza közelében · december 27., vasárnap”. A böngészőt a `Sec-Fetch-Dest: document` fejlécről ismerjük fel, nem robotok listájáról. Aki nem küldi (régi böngésző), a feliratot és egy linket lát.
- **Előrejelzett szám nincs a feliratban.** Az előnézetet az oldalak eltárolják, a szám viszont futásonként változik, és a kötelező „Nem hiteles adat” jelölés a levágott szövegből kimaradhatna. A számokat a megosztott kép mutatja, a jelöléssel együtt.
- **A kép nyelvenként egy rögzített kép** (`share.png`, `share-hu.png`). Pontonkénti képet rajzolni nem fér bele a Worker 10 ms-os processzoridejébe.
- **A hely nevét az API adja** (`/api/places/nearest`), nem a link: a linkbe írt névvel bárki tetszőleges szöveget tehetne ki a mi címünk alatt.

## Elvetve: a `/` átírása a Workerben

Így a címsorból másolt link is saját feliratot kapna, de:

- minden térképmegnyitás a Worker napi 100 ezer kérésébe számítana, és a keret elfogyásakor a beállítástól függően a térkép sem nyílna meg;
- a telepített app (ADR-0017) az `index.html` ellenőrző összegét nézi, ezért egy átírt lap az offline módot is elronthatná.

## Következmények

- A címsorból másolt link előnézete az általános angol szöveg marad.
- A `map` nem lehet hegység azonosítója (`pipeline/areas/mountains.csv`).
- Ha az API nem válaszol, a felirat hely nélküli, általános cím a nappal.
- A felirat a keresőkbe nem kerül be (`noindex`), és `og:url` sincs benne, mert a Facebook arra a címre vinne.
