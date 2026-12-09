# The Weather on Maps – app

Mobile first webapp: tevékenységenkénti időjárás-index térképen. Ez a publikus repó (frontend, API, infrastruktúra, pipeline-szerződés). A pipeline külön, privát repóban van (`../pipeline`).

- Fejlesztési terv és állapot: `../FEJLESZTESI_TERV.md` (a repón kívül). A kész feladatokat ott pipáljuk ki.
- Döntések: `docs/adr/`. Ha valamiben eltérünk a tervtől, új ADR kell.

## Felépítés

- `apps/web` – Angular 22 (standalone, zoneless, signals). Szabályai: `apps/web/CLAUDE.md`.
- `apps/api` – NestJS 12, NodeAdapter, ESM, Vitest. Szabályai: `apps/api/AGENTS.md`.
- `packages/contracts` – Zod-sémák és JSON Schema; a web, az API és a pipeline közös szerződése. Build kell hozzá (`pnpm build`), mielőtt az API typecheckje vagy tesztje fut.
- `infra/` – Hetzner-szerver (cloud-init), Compose (staging + éles), Caddy, deploy-szkript.

## Parancsok (a repó gyökeréből)

```
pnpm install
pnpm build          # contracts → web, api
pnpm lint
pnpm typecheck
pnpm test
pnpm format         # Prettier
pnpm --filter web start        # http://localhost:4200
pnpm --filter api start:dev    # http://localhost:3000/health
```

## Szabályok

- Nyelv: a kód angol (azonosítók, string literálok, tesztnevek, workflow-lépések, csomagleírások). Magyar lehet: komment, dokumentáció (`.md`), fordítás (`apps/web/public/i18n/hu.json`).
- Mobile first: minden képernyő először telefonra készül; az érintési felület legalább 44 px (`--twom-touch-target`).
- i18n: felületi szöveg csak fordítási kulcsból jöhet (`apps/web/public/i18n/{hu,en}.json`, Transloco). A lint a beégetett szöveget hibának jelzi, a teszt az en/hu kulcsok egyezését ellenőrzi.
- Stílus: csak design tokenek (`apps/web/src/styles/_tokens.scss`, `--twom-*`), komponensben nincs nyers szín vagy térköz.
- Teljesítmény: a funkciók lazy-loadoltak (route vagy `@defer`); a kezdeti JS tömörítve 200 kB alatt marad.
- Az API-ban funkciónként egy modul; a request- és response-típusok a `packages/contracts`-ból jönnek.
- Commit: Conventional Commits (a commitlint ellenőrzi), angolul. Claude-attribúció (`Co-Authored-By`, „Generated with Claude Code”) nem kerülhet sem a commitba, sem a PR-be.
- Munkamód az MVP-ig: közvetlenül a mainre commitolunk, ág és PR nélkül. A kapu a lefthook: pre-commit (formázás, lint, typecheck, teszt) és commit-msg (Conventional Commits, Claude-attribúció tiltása); `--no-verify` tilos. Az MVP után PR-alapú munka jön (kis PR-ek, squash merge, zöld CI).
