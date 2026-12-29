# 18. A hegységek oldalait a Pages Workere állítja össze, kérésenként

Állapot: elfogadva (2026-12-28)

## Kontextus

A térkép JavaScript nélkül üres oldal: a keresők és a szöveges eszközök nem látják belőle, milyen idő lesz egy hegységben. A pipeline futásonként kiírja a hegyvidékek napi értékeit (`mountains/hiking.json`, ADR-0014), tehát az adat megvan, csak oldal nincs hozzá.

## Döntés

- **Külön, kész HTML-oldalak**: `/hu/` és `/en/` (rangsor a hétvégére), `/hu/bakony` és `/en/bakony` (egy hegység hat napja), valamint `/sitemap.xml`. Nincs bennük JavaScript, a CSP-jük sem enged szkriptet.
- **A meglévő Worker készíti őket** (`apps/web/worker/`), kérésenként, a legutóbbi futás fájljából. Így futásonként frissek, telepítés nélkül. Az Angular SSR kiesett: a térkép a szerveren nem fut, és egy táblázathoz nem kell keretrendszer.
- **TypeScript-forrás, a build csomagolja** (`esbuild`) a `dist/web/browser/_worker.js` fájlba. A `_routes.json` csak az `/api`, a `/hu`, az `/en` és a sitemap címeit adja a Workernek, a többi fájlt a Pages közvetlenül szolgálja ki.
- **Az időjárás a futás fájljából jön** (`weather`, `peak`), a Worker nem számol újra semmit. A két mező opcionális: nélkülük az oldal az indexet mutatja.
- **Az elmúlt év havi számai külön, hetente frissülő fájlból jönnek** (`history/mountains/hiking.json`, a szerződésben `MountainMonths`): hónaponként hány jó és hány kiváló nap volt. A szöveg évszakot nevez meg, nem egyetlen legjobb hónapot, mert a szomszédos hónapok különbsége többnyire a hibán belül van. Amelyik hegységre a durva rács nem elég jó, az a fájlból kimarad, és az oldaláról is ez a rész; ugyanez történik, ha a fájl nem érhető el.
- **A módszer oldala** (`/hu/modszer`, `/en/method`, `worker/method.ts`) rögzített szöveg, adat nélkül is működik. Csak lezárt mérésből származó szám kerülhet rá, a mérés idejével és korlátaival együtt.
- **A tudásbázis** (2026-12-29; `/hu/tudastar`, `/en/learn`, `worker/learn.ts`) cikkei ugyanígy rögzített szövegek, cikkenként egy fájlban, adat nélkül is működnek. Mért számok vannak bennük, ezért a láblécük nem a modelleket, hanem a mérések forrását írja ki. A megjelenés ideje (`PUBLISHED`) előtt a címek 404-et adnak, és sem a sitemap, sem a többi oldal nem hivatkozik rá.
- **Ha nincs adat, 503 a válasz**, nem üres oldal, hogy a kereső később újra próbálja. Ismeretlen hegységnél a közös 404.
- **A `/hu/` saját nyelvű címek**, nem a `?lang=` paraméter (ADR-0016): a keresőnek nyelvenként külön cím kell (`hreflang`).

## Következmények

- A `_headers` a Worker válaszaira nem érvényes, ezért a biztonsági fejlécek a `worker/index.ts`-ben is szerepelnek. Az egyezést az `e2e/pages.spec.ts` ellenőrzi.
- Csak annak a hegységnek van oldala, naptára, képe és helye a rangsorban, amelyik a `worker/text.ts` `WHERE` listájában szerepel („a Bakonyban”). A futás fájljában 2026-12-29 óta Európa többi hegyvidéke is benne van, a térkép közeli rangsorához (ADR-0014). Új oldalhoz egy sor kell ide, és a `page` jelölés a pipeline listájába (`areas/mountains.csv`), mert az időjárás csak azoknál kerül a fájlba.
- A design tokenek értékei az oldalak stílusában meg vannak ismételve, mint a `404.html`-ben.
- Az oldalak kérései is a Worker napi ingyenes keretéből mennek. Az oldalt a böngésző 10 percig, a Worker az adatot 5 percig tárolja.
- Az appból sima hivatkozás (`href`) visz ide, nem útvonal. A service workernek ezeket a címeket ki kell hagynia.
