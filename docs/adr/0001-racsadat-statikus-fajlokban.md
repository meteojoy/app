# 1. A rácsadat statikus fájl (R2 + CDN), nem adatbázis-tábla

Állapot: elfogadva; a repterekre és a reptéri napi indexekre vonatkozó részét az ADR-0007 felülírja (ezek is statikus fájlok)

## Kontextus

Egy futás Európára kb. 400 ezer rácspont × 85 időlépés × 5 tevékenység, azaz kb. 170 millió érték. Egy kis PostgreSQL-példányban ez lassú és drága lenne, és a felhasználók számával együtt nőne a szerver terhelése.

## Döntés

A pipeline a rácsadatot PMTiles-csomagolású adatcsempékként (8 bites PNG) és pontcsomagokként a Cloudflare R2-be írja. A böngésző közvetlenül a CDN-ről tölti le, és a GPU-n színezi és interpolálja. Az adatbázisba csak a kis, relációs adat kerül (felhasználók, előfizetések, repterek, reptéri napi indexek).

## Következmények

- A kiszolgálás ingyenes, és a térkép az API leállása esetén is működik az ingyenes 5 napra.
- A pipeline és az app között egy verziózott fájlszerződés van (`packages/contracts`), ezt mindkét oldal tesztje validálja.
- A Premium-fájlokat rövid élettartamú aláírt URL-ek védik, ehhez az API kell.
