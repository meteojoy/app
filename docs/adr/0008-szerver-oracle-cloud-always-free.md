# 8. Az API-szerver az Oracle Cloud ingyenes ARM-gépén fut

Állapot: elfogadva (2026-12-22); felülvizsgálva 2026-12-27 (Pay As You Go)

## Kontextus

A terv egy Hetzner CX23-at írt elő az API-nak (Caddy, két NestJS API és két Postgres: staging és éles). Az havonta néhány euró. Az MVP-ig a cél a 0 € működési költség. Az ingyenes PaaS-ok (Render, Koyeb) tétlenül leállnak, és nem futtatnak Compose-t; a Google e2-micro csak USA-beli helyszínen ingyenes, és 1 GB RAM-ja van.

## Döntés

- A szerver az Oracle Cloud Always Free Ampere A1 gépe (arm64, legfeljebb 4 OCPU / 24 GB RAM / 200 GB lemez), a frankfurti home regionben (`eu-frankfurt-1`), Ubuntu 24.04-gyel, 1 OCPU / 6 GB-tal. A fiók Pay As You Go (2026-12-27): az Always Free kereten belül ingyenes, és csak így kaptunk A1-kapacitást. Költségriasztás havi 300 Ft-nál.
- Az API image-e natívan ARM-runneren épül (`ubuntu-24.04-arm`, publikus repóban ingyenes).
- Az adatbázis a hivatalos `postgres:18-alpine`, mert a `postgis/postgis` csak amd64-re készül, és a PostGIS-t a kód nem használja. A helykereső trigramja (`pg_trgm`) benne van. Ha térbeli lekérdezés kell, multi-arch PostGIS-image jön.
- Nincs ufw: az Oracle szerint törölheti a boot-volume-hoz kellő iptables-szabályokat. A perem a VCN security list (22, 443).

## Következmények

- Ha a gépet elveszítjük, vagy az Oracle szűkíti a keretet, a [cloud-init](../../infra/cloud-init.yaml) és a Compose változtatás nélkül fut bármely Ubuntu 24.04-es arm64-gépen (pl. Hetzner CAX11); amd64-re a runner visszaállítása kell.
- A kártyát terhelhetik, ha valami a kereten túl fut; költségplafon nincs, csak a riasztás jelez. Cserébe a tétlen gépet nem veszik vissza (az ingyenes fióknál 7 nap tétlenség után visszavehetnék).
- Frankfurtban az ingyenes fiók 2026-12-22 és 12-25 között kb. 630 próbával sem kapott A1-gépet egyik availability domainben sem; a Pay As You Go-ra váltás után egy OCI CLI-s újrapróbáló szkript 40 percen belül létrehozta (2026-12-27).
