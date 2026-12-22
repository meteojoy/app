# 7. Az utazástervező statikus fájlokból dolgozik, a rangsort a böngésző számolja

Állapot: elfogadva (2026-12-22). Az útvonalak forrását és frissítését az ADR-0009 váltotta fel.

## Kontextus

Az utazástervező a kiinduló reptérről közvetlen járattal elérhető célreptereket rangsorolja a kiválasztott tevékenység és az utazás hossza szerint. Az eredeti terv szerint a pipeline a reptéri napi indexeket CSV-ben adja át, az API ezt PostgreSQL-be importálja (`airport_forecast`), a `route` táblát egy havi feladat tölti a menetrendből, a rangsort pedig egy SQL-lekérdezés adja.

Az adat kicsi: néhány száz célreptér, 16 nap és néhány tevékenység. Futásonként és tevékenységenként ez tömörítve néhányszor 10 kB, és az útvonallista sem nagyobb. Ehhez nem kell adatbázis, és nem érdemes az API-ra (szerver, migrációk) várni. Ugyanez az érv vezetett a rácsadat statikus kiszolgálásához is (ADR-0001).

A célpontok forrásának lehetőségei:

- A fapados légitársaságok saját oldalainak nem hivatalos végpontjai a legpontosabbak. Ezek viszont nem dokumentáltak, bármikor változhatnak, és az oldalak felhasználási feltételei tiltják az automatizált lekérést.
- A korábbi önkiszolgáló API-k nem használhatók. Az Amadeus Self-Service 2026 júliusában leállt, a Kiwi Tequilához csak meghívással lehet csatlakozni, a Travelpayouts `routes.json` és az OpenFlights pedig már nem frissül.

## Döntés

- **Útvonalak.** A pipeline heti feladata írja a `free/trips/routes.json`-t. Benne vannak a célrepterek (az OurAirports közkincs adataiból) és az útvonalak (induló és célreptér, a hét napjai, légitársaságok). A források:
  - az AeroDataBox reptéri útvonal-statisztikája (`/airports/iata/{code}/stats/routes/daily`, az elmúlt 7 nap);
  - egy kézi szezonális kiegészítés (`seasonal_routes.csv`).

  Csak a konfigurációs listán szereplő fapados légitársaságok járatai kerülnek bele. Az API-kulcs a pipeline secretjei között van.

- **Reptéri napi index.** A pipeline minden futásban, tevékenységenként kiszámolja, és a futás mappájába írja: a 0–5. napot a `free/runs/{run}/trips/{activity}.json`-ba, a 6–15. napot a `premium/` alatti párjába. Az érték nem a reptér pontjáé, hanem a tevékenység körzetéé. A körzet sugara, a figyelembe vett cellák (pl. szárazföld, part, a város cellája) és a statisztika (pl. felső kvartilis) a tevékenység YAML-jában van. Az érték mellé a körzet legjobb pontja is bekerül.
- **Szerződés.** A két fájl sémája a `packages/contracts`-ban van, ugyanúgy, mint a manifesté.
- **Rangsor.** A böngésző számolja egy tiszta függvénnyel, az útvonalakból és a reptéri napi indexekből. A böngészőbe így is csak kész számok kerülnek.
- **Felület.** Saját útvonal (`/trips`): a térképoldal gyerek-útvonala, amely panelként nyílik a térkép fölött. A térkép így nem épül újra, a keresés pedig linkként megosztható.

## Következmények

- Az utazástervező nem függ az API-tól és az adatbázistól. Ha az API leáll, a 0–5. napra ugyanúgy működik, mint a térkép.
- Kimarad az `airport_forecast` és a `route` tábla, valamint az `airports.csv.gz` importja. Az ADR-0001 adatbázis-listájáról lekerülnek a repterek és a reptéri napi indexek.
- A hozzáférési szintek közötti különbséget a 0–5. napon belül (pl. a lista hosszát) csak a kliens érvényesíti. A 6–15. nap adata a `premium/` alatt ugyanúgy védett, mint a csempék.
- A rangsor változtatásához nem kell API-deploy. A képletet unit teszt rögzíti.
- Az AeroDataBox ingyenes kerete kicsi, és változhat: havi 400 egység, egy útvonal-lekérés 6 egység, a négy induló reptér heti frissítése kb. 104 egység. Ha a keret megszűnik, a fizetős szint vagy a kézi lista a tartalék. A `routes.json` formátuma független a forrástól.
- A 7 napos visszatekintés nem látja a szezon elején induló járatokat. Ezeket a kézi lista pótolja.
