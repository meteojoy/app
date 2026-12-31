# Az éles adatbázis visszaállítása

Mikor kell: a szerver vagy a lemeze elveszett, vagy az adat megsérült (hibás migráció, véletlen törlés). Ha csak egy új verzió hibás, elég az előző címke: `./deploy.sh prod <előző címke>`.

A fiókok és az észlelések vannak a mentésben. A helylista nincs, mert a pipeline-ból bármikor újra előállítható.

## Lépések

1. **Új szervernél:** telepítés az `infra/cloud-init.yaml`-lal, az `/opt/meteojoy/.env` kitöltése, a tanúsítványok, majd `docker compose up -d`. Meglévő szervernél ez kimarad.
2. **A mentés letöltése a saját gépre:** Cloudflare → R2 → a mentések bucketje (a `BACKUP_URL` vége) → `prod/`, a legfrissebb jó fájl. Naponta 02:30-kor (UTC) készül, 30 napig marad meg. Utána:
   ```
   scp 2026-12-28T023000Z.dump deploy@<szerver>:backup.dump
   ```
3. **Visszaállítás a szerveren:**
   ```
   cd /opt/meteojoy && ./restore.sh ~/backup.dump
   ```
   Az API közben áll. A szkript előbb ellenőrzi a fájlt, aztán új adatbázisba tölt. Az adatbázis nyitott kapcsolatait (pl. egy ottfelejtett `psql`-t) bontja. A mostanit átnevezve megtartja (`meteojoy_before_…`), és ha bármelyik lépés hibázik, magától visszaáll rá, és újraindítja az API-t.
4. **A helylista betöltése** (néhány perc; addig a kereső üres, a térkép működik). Ha a fájl nincs meg a szerveren (`~/places.csv.gz`), a pipeline-ból kell újra elkészíteni: `uv run pipeline places`, majd `scp`.
   ```
   docker compose run --rm -T -v /home/deploy/places.csv.gz:/data/places.csv.gz:ro \
     api-prod node dist/import-places.js /data/places.csv.gz
   ```
5. **Ellenőrzés:** `https://api.meteojoy.com/health`, egy keresés a térképen, belépés, a saját észlelések listája.
6. **Takarítás**, ha néhány napja minden rendben. A nevet a szkript írta ki:
   ```
   docker compose exec db-prod dropdb -U meteojoy meteojoy_before_<idő>
   ```

## Amit tudni kell

- **Legfeljebb egy nap veszhet el:** ami az utolsó mentés óta történt.
- **A visszaállított állapot régi:** aki a mentés után törölte a fiókját, annak az adatai visszajönnek. Ezeket újra törölni kell.
- **Az `AUTH_SECRET` maradjon a régi.** Új értékkel mindenkinek újra be kell lépnie, az adatok nem vesznek el.
- A két szkriptet az `apps/api/test/backup.e2e-spec.ts` minden CI-futásban végigpróbálja: mentés, visszaállítás újabb sémájú szerverre, és hibás fájl.
