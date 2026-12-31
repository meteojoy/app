# Premium bekapcsolása és jogosultság adása

A működése: [ADR-0025](../adr/0025-premium-napok-alairt-cimekkel.md).

## Bekapcsolás

1. Cloudflare → R2 → Manage API tokens → Create: **Object Read only**, csak az adat-bucketre.
2. A szerveren az `/opt/meteojoy/.env`-be:
   ```
   PREMIUM_BUCKET_URL=https://<account-id>.r2.cloudflarestorage.com/<bucket>
   PREMIUM_ACCESS_KEY_ID=
   PREMIUM_SECRET_ACCESS_KEY=
   ```
   A cím végén ott kell lennie a bucket nevének: nélküle az API nem indul el, és a deploy visszaáll az előző kiadásra.
3. `cd /opt/meteojoy && ./deploy.sh prod <a futó címke>` (a címke a `/health` válaszában van).
4. Ellenőrzés: a `https://api.meteojoy.com/api/account/methods` válaszában `"premium": true`.

Kikapcsolás: a három sor törlése és újra a 3. lépés. A web 5 percen belül követi.

## Jogosultság adása

A címzettnek előbb egyszer be kell lépnie. Ugyanez a parancs hosszabbít; múltbeli dátummal visszavon.

```
cd /opt/meteojoy && docker compose exec -T db-prod psql -U meteojoy <<'SQL'
INSERT INTO subscription (user_id, provider, valid_until)
SELECT id, 'gift', '2027-06-30' FROM "user" WHERE email = 'valaki@example.com'
ON CONFLICT (user_id, provider) DO UPDATE SET valid_until = excluded.valid_until;
SQL
```

`INSERT 0 1`: sikerült. `INSERT 0 0`: ezzel a címmel még nincs fiók.

A lejárat a fiók lapján látszik („Premium eddig: …”), és benne van a letölthető saját adatokban.
