# 8. Az API-szerver az Oracle Cloud ingyenes ARM-gépén fut

Állapot: elfogadva (2026-12-22)

## Kontextus

A terv egy Hetzner CX23-at írt elő az API-nak (Caddy, két NestJS API és két Postgres: staging és éles). Az havonta néhány euró. Az MVP-ig a cél a 0 € működési költség. Az ingyenes PaaS-ok (Render, Koyeb) tétlenül leállnak, és nem futtatnak Compose-t; a Google e2-micro csak USA-beli helyszínen ingyenes, és 1 GB RAM-ja van.

## Döntés

- A szerver az Oracle Cloud Always Free Ampere A1 gépe (arm64, legfeljebb 4 OCPU / 24 GB RAM / 200 GB lemez), EU-s home regionben, Ubuntu 24.04-gyel. A fiók Pay As You Go, hogy a tétlen gépet ne vegyék vissza; költségriasztás 1 €-nál.
- Az API image-e natívan ARM-runneren épül (`ubuntu-24.04-arm`, publikus repóban ingyenes).
- Az adatbázis a hivatalos `postgres:18-alpine`, mert a `postgis/postgis` csak amd64-re készül, és a PostGIS-t a kód nem használja. A helykereső trigramja (`pg_trgm`) benne van. Ha térbeli lekérdezés kell, multi-arch PostGIS-image jön.
- Nincs ufw: az Oracle szerint törölheti a boot-volume-hoz kellő iptables-szabályokat. A perem a VCN security list (22, 443).

## Következmények

- Az ingyenes A1-kapacitás régiónként elfogyhat; a gép létrehozása többszöri próbálkozást igényelhet.
- Ha a gépet elveszítjük, vagy az Oracle szűkíti a keretet, a [cloud-init](../../infra/cloud-init.yaml) és a Compose változtatás nélkül fut bármely Ubuntu 24.04-es arm64-gépen (pl. Hetzner CAX11); amd64-re a runner visszaállítása kell.
- A Pay As You Go fiók kártyáját terhelhetik, ha valami a kereten túl fut; ezt a költségriasztás jelzi.
