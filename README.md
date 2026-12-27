# MeteoJoy

Where and when will the weather be right for what you want to do? A 0–100 weather index per activity (hiking, cycling, beach, sightseeing, sailing) on a map.

## Getting started

Requires Node.js 24, pnpm and Docker.

```
pnpm install
pnpm build
pnpm --filter web start        # http://localhost:4200
pnpm --filter api start:dev    # http://localhost:3000/health
```

The API needs a Postgres 18 database in `DATABASE_URL`. Accounts are off until `AUTH_SECRET` (any long random text) and `WEB_URL` (`http://localhost:4200`) are set; without an email provider, the API then writes the sign-in codes to its log.

## Structure

| Folder               | Contents                                                       |
| -------------------- | -------------------------------------------------------------- |
| `apps/web`           | Angular frontend (PWA, mobile first)                           |
| `apps/api`           | NestJS API                                                     |
| `packages/contracts` | shared schemas for the frontend, the API and the data pipeline |
| `infra`              | server, Compose, Caddy, deployment                             |
| `docs/adr`           | architecture decision records                                  |

The weather data comes from a separate data pipeline; the app reads it through a versioned file contract.

## Licence

All rights reserved, see [LICENSE](LICENSE). This repository is publicly visible for reference only and is not open source: without written permission, the code may not be copied, modified, distributed or used for any purpose.

## Data sources

Weather data: ECMWF (CC BY 4.0), DWD, MeteoSwiss (CC BY 4.0). Map: © OpenStreetMap contributors, OpenFreeMap.
