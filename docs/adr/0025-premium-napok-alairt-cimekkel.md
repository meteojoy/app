# 25. A Premium-napok fájljai aláírt R2-címekkel nyílnak

Állapot: elfogadva (2026-12-31)

## Kontextus

A pipeline a 6–15. napot minden futásban a bucket `premium/` mappájába teszi, a manifest pedig megmondja, melyik fájl ilyen (`access: premium`). A `data.meteojoy.com` ezt a mappát 403-mal zárja, így eddig senki nem láthatta. A térkép egy PMTiles-fájlból sok apró részletet kér le, ezért a jogosultságot nem érdemes minden kérésnél ellenőrizni.

A lehetőségek:

- **A web Workere adja ki a fájlokat, sütivel.** Minden csempe egy Worker-kérés, és ezek a napi keretből mennek, amelyen a belépés és a hegységoldalak is osztoznak.
- **Aláírt cookie vagy token a `data.meteojoy.com`-on.** A Cloudflare-szabály, amely ellenőrizné, a fizetős csomag része.
- **Aláírt R2-címek (S3 presigned URL).** Az API fájlonként aláír egy lejáró címet, a böngésző közvetlenül az R2-ből olvas, részletkéréssel is.

## Döntés

- **Jogosultság:** a `subscription` tábla, forrásonként egy sor a felhasználóhoz, `validUntil` lejárattal. Az API csak a lejáratot nézi, a forrást nem.
- **`GET /api/premium`:** meddig él a látogató Premiumja. Belépés nélkül is válaszol (`null`), mert a munkamenet sütijét a szkript nem látja, így a web csak kérdezni tud.
- **`POST /api/premium/urls`:** a web egyszerre elküldi a futás összes Premium-fájljának útvonalát, és aláírt címeket kap, 24 órára. Csak `premium/runs/…` írható alá, a bucket más mappája nem. Az aláírást a Nest saját csomagja végzi (`@nestjs/storage`), hálózati kérés nélkül, csak olvasó kulccsal.
- **A web** egyetlen helyen (`RunService.urlOf`) dönti el egy fájl címét. Ha a címek megvannak, a 6–15. nap ugyanúgy viselkedik, mint a többi: térkép, naptár, pont, csúcs, utazástervező.
- **A pont panelje** a térkép napjának csomagját mutatja, nem a kettőt együtt: a 6. naptól 6 órás a lépés, és 15 nap grafikonja nem férne el.
- **Beállítás nélkül** (`PREMIUM_*`) nincs Premium: a napok zárva maradnak, és a web nem is kérdez.

## Következmények

- A lejárt jogosultság a következő futásnál biztosan bezár; a már kiadott címek addig, legfeljebb 24 óráig élnek.
- Egy aláírt címet tovább lehet adni, de csak egy fájlra és egy napra szól.
- Az aláírt kérések nem a Cloudflare tárából, hanem az R2-ből jönnek: valamivel lassabbak, és az olvasási keretbe számítanak.
- A CSP az R2 címeit engedi (`https://*.r2.cloudflarestorage.com`), mert a fiók azonosítója nem kerül a repóba.
- Minden látogató egy kérést küld a Workeren át. Ha a napi keret szűk lesz, egy szkriptből olvasható süti jelezheti, kinél érdemes kérdezni.
- A kedvencek listáján (ADR-0023) a 6–15. nap is ott van: a táblázat ilyenkor szélesebb a panelnél, és oldalra görget, hogy minden nap gombja 44 px maradjon.
- A részletes Alpok-réteg (ADR-0013) továbbra is az első hat napot fedi.
- Kapcsolat nélkül (ADR-0017) csak az ingyenes napok nyílnak meg.
