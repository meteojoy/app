# MeteoJoy

Hol és mikor lesz jó idő ahhoz, amit csinálni szeretnél? Tevékenységenkénti (túra, bringa, strand, városnézés, vitorlázás) 0–100-as időjárás-index térképen, meteorológusok által validálva.

## Indítás

Kell hozzá: Node.js 24, pnpm, Docker.

```
pnpm install
pnpm build
pnpm --filter web start        # http://localhost:4200
pnpm --filter api start:dev    # http://localhost:3000/health
```

## Felépítés

| Mappa                | Tartalom                                                 |
| -------------------- | -------------------------------------------------------- |
| `apps/web`           | Angular-frontend (PWA, mobile first)                     |
| `apps/api`           | NestJS API                                               |
| `packages/contracts` | közös sémák a frontend, az API és az adatpipeline között |
| `infra`              | szerver, Compose, Caddy, deploy                          |
| `docs/adr`           | architektúra-döntések                                    |

Az időjárás-adatot egy külön adatpipeline állítja elő; az app egy verziózott fájlszerződésen keresztül olvassa.

## Licenc

Minden jog fenntartva, lásd: [LICENSE](LICENSE). A kód csak megtekinthető, nem nyílt forráskódú: engedély nélkül nem másolható, nem módosítható, nem terjeszthető és semmilyen célra nem használható fel.

## Források

Időjárás-adat: ECMWF (CC BY 4.0), DWD. Térkép: © OpenStreetMap-közreműködők, OpenFreeMap.
