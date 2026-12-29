# 24. Az ég képe a buborékban, felhőfajtákkal

Állapot: elfogadva (2026-12-29)

## Kontextus

A buborék az indexet mutatta, de azt nem, hogy milyen idő lesz: ehhez a részleteket kellett megnyitni. A megszokott időjárás-ikonok a felhőzetet két-három fokozatban rajzolják, holott a felhő fajtája sokat elmond: a fátyolfelhő mögül süt a nap, az alacsony rétegfelhő alatt borús az idő.

A modellek felhőfajtát nem adnak, csak azt, hogy az ég mekkora részét takarja felhő: összesen, illetve az alacsony, a közepes és a magas szinten.

## Döntés

- **Hely.** Az indexkör és az értékelés mellett, jobbra: ikon, alatta a levegő hőmérséklete. Alatta egy mondat szavakkal is leírja az eget, ezért az ikon a képernyőolvasónak rejtett.
- **Időpont.** Ugyanaz, mint az indexé. Órás nézetben a kocka órája, napiban a világos órák együtt (a hőmérséklet a legmagasabb), csúcson a csúcs időpontja és hőmérséklete.
- **Kilenc felhőfajta** a három szintből, becsléssel (`sky.ts`):
  - magas: pehelyfelhő, összefüggően fátyolfelhő;
  - közepes: párnafelhő, összefüggően lepelfelhő;
  - alacsony: gomolyos rétegfelhő, labilis légkörben gomolyfelhő, összefüggően alacsony rétegfelhő;
  - zárt égből hulló csapadéknál esőrétegfelhő, zivatarnál zivatarfelhő.
- **Amit a földről látni.** A felső szintből csak az számít, amit az alsóbb felhők szabadon hagynak. Elöl a legnagyobb; az ikonra a két legnagyobb fér ki.
- **A bárányfelhő kimarad.** A három szintből nem választható el a pehelyfelhőtől.
- **A rajz összeállított SVG,** nem ikonkészlet: a nap vagy a hold, a felhők és a csapadék külön elem, így minden párosítás kijön, és mindkét színsémát követi.

## Következmények

- A felhőfajta becslés. A mondat ezt nem jelzi külön; a nyers takarás a részletekben megnézhető.
- A felhőszintek a pontcsomag új változói (`cloud_low`, `cloud_mid`, `cloud_high`). Ahol hiányoznak (régi futás), ott általános felhő látszik, fajta nélkül.
- Bekapcsolt részletes Alpok-rétegnél (ADR-0013) az összes takarás a finomabb modellé, a szintek viszont az alapmodellből jönnek.
