# 9. Az útvonalak a Wikipédiából jönnek, a járatnapok az AirLabs menetrendjéből

Állapot: elfogadva (2026-12-22). Az ADR-0007 útvonalforrását (AeroDataBox, heti frissítés, kézi szezonális lista) váltja fel; az ADR-0007 többi része érvényes.

## Kontextus

Az ADR-0007 az AeroDataBox reptéri útvonal-statisztikájára épített, négy induló reptérrel. Az AeroDataBox ingyenes kerete azóta adatszolgáltatáshoz kötött, a legkisebb fizetős szint pedig nem engedi a kereskedelmi felhasználást. A térkép tartománya közben 27° É-ig bővült, ezért az utazástervezőnek is a tartomány összes reptere kell, nem csak négy.

A Wikipédia reptércikkeinek „Airlines and destinations” táblázata (`{{Airport-dest-list}}`) reptérenként, légitársaságonként felsorolja a célpontokat. A szezonális, induló és megszűnő útvonalak is benne vannak. A licence CC BY-SA 4.0, ami forrásmegjelöléssel szabadon használható. A hét napjait viszont nem tartalmazza.

Az AirLabs `routes` végpontja a menetrend szerinti járatnapokat adja. Az ingyenes kulcs havi lekéréskerete kicsi, és egy lekérés legfeljebb 50 sort ad lapozás nélkül.

## Döntés

- **Útvonalak.** A pipeline havi feladata (`routes`, a hónap 1-jén) a MediaWiki API-n át letölti a tartomány reptereinek cikkeit. A cikkek címe a `trips/airports.csv` `wikipedia` oszlopában van. A feladat kiolvassa a konfigurációs listán szereplő fapados légitársaságok célpontjait, és a márkákat a forgalmazó kódjára vonja össze (pl. Wizz Air UK, Wizz Air Malta → W6). A szezonális jelölés, az első és az utolsó járat napja is bekerül. A charter és a felfüggesztett járat kimarad.
- **Járatnapok.** A fő induló repterekről (BUD, VIE, BTS, DEB) az AirLabs menetrendje adja a hét napjait. Célpontonként egy lekérés megy, havonta kb. 250. Ha a lekérés elbukik, a napok elmaradnak, az útvonal megmarad. A hazautat a rangsor ugyanazokra a napokra feltételezi: a fapados gép jellemzően aznap fordul vissza.
- **Védelem.** Ha az új fájl 20%-nál többet zsugorodna az előzőhöz képest, a feladat leáll, és a régi marad kint. Ilyen eset egy szerkesztési hiba a forrásban vagy egy API-változás.
- **Szerződés.** A `free/trips/routes.json` sémája a `RouteNetwork` a `packages/contracts`-ban. A `source` mezőt a panel forrásmegjelölésként mutatja.
- **Kézi lista.** A kézi szezonális lista (`seasonal_routes.csv`) elmarad, mert a Wikipédia a szezonális útvonalakat is felsorolja.

## Következmények

- A lefedettség kb. 400 induló reptér és 13 000 útvonal. A fájl tömörítve kb. 55 kB, és csak az utazástervező megnyitásakor töltődik le.
- A Wikipédiát önkéntesek szerkesztik, ezért késhet vagy tévedhet. A napok nélküli útvonalon a kártya jelzi, hogy a járatnapok nincsenek megerősítve, a pontos dátumot a foglalási link mutatja.
- A forrásmegjelölés kötelező: a panel alján a `source` szövege látszik.
- A menetrend csak a fő repterekre ismert. Máshonnan minden ismert útvonal szerepel, a szezonális is, mert nem tudjuk, épp repül-e.
- Az AirLabs ingyenes kulcsának feltételeit (a kereskedelmi használatot) még tisztázni kell. Ha nem engedi, a járatnapok elmaradnak, a rangsor nélkülük is működik.
