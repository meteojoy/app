# 12. Fiókok Better Authtal, első féltől jövő sütivel

Állapot: elfogadva (2026-12-27)

## Kontextus

Az index kalibrálásához valós napok kellenek: hol, mikor, milyen tevékenységhez, mennyire felelt meg az idő. Ehhez fiók kell, hogy egy ember értékelései összetartozzanak, és a sajátjait később is lássa, törölje. A web most a `meteojoy.pages.dev`-en fut, az API az `api.meteojoy.com`-on: ez két külön webhely, ezért az API sütije harmadik féltől jönne, és a böngészők tiltanák.

## Döntés

**Belépés jelszó nélkül**, Better Authtal (`apps/api/src/accounts/`): Google-fiókkal vagy e-mailben kapott hatjegyű kóddal. Az első belépés a regisztráció.

- Jelszó nem lesz: az is e-mailt igényelne (a cím megerősítéséhez és az elfelejtett jelszóhoz), vagyis csak hozzáadna egy lépést és egy ellopható adatot. A Google-gomb egy kattintás.
- A belépés fél évig él, és minden használat újrakezdi: aki félévente legalább egyszer megnyitja az oldalt, annak nem kell újra belépnie. A téli szünet így belefér.
- Kód és nem link: a levél gyakran másik eszközön nyílik meg, a levelezők előnézete a linket elhasználhatja, és a kóddal a felhasználó ugyanazon a lapon marad.
- A Nest saját `@nestjs/authentication` csomagjánál a végpontokat, a felhasználók tárolását, a fiókösszekapcsolást és a törlést nekünk kellene megírni.
- A Google tokenjeit és profilképét nem mentjük, a kódoknak csak a hash-ét.
- Beállítás nélkül (`AUTH_SECRET`, `WEB_URL`) a fiókok ki vannak kapcsolva: a `GET /api/account/methods` üres listát ad, és a web nem mutat fiókgombot.

**A süti a web saját címéé.** A böngésző a web `/api/*` útvonalát hívja, ezt a Pages workere (`apps/web/public/_worker.js`) továbbítja az API-nak. A süti `HttpOnly`, `SameSite=Lax`, szkriptből nem olvasható. A nyilvános végpontok (helykereső, belépési módok) közvetlenül az API-ra mennek, így nem fogyasztják a worker napi keretét.

**Az észlelés** (`POST /api/observations`): tevékenység, hely, idősáv, 0–100 pont (2026-12-30 óta az index skálája, mérőórán beállítva; előtte 0–5, a régi értékek hússzal szorozva), az ég képe és a felhőfajták (ugyanaz a kilenc, amit az app a pontra becsül), jelenségek (köd, dörgés…) és megjegyzés.

- A hely kb. 100 m-re kerekítve: a modellrácshoz elég, és kevesebbet árul el.
- Az index akkori értékét nem mentjük: az előrejelzés-archívumból bármelyik indexverzióval kiszámolható.
- Csak a tulajdonosa látja és törölheti; naponta legfeljebb 50.
- A pipeline továbbra sem éri el az adatbázist: a kalibráláshoz kézi export készül.

**A felhasználó adatai:** minden tábla a `user`-re hivatkozik `ON DELETE CASCADE`-del, a `GET /api/account/export` mindent kiad.

## Következmények

- A pages.dev-ről érkező kérések mind a worker IP-jével látszanak, ezért a Better Auth korlátai (percenként 10 kód, 30 belépés) közösek. A `meteojoy.com`-on (azonos zóna) felhasználónként számolnak. Visszaélés esetén a következő lépés a Turnstile.
- Domainváltáskor a `WEB_URL`-t és a Google visszatérési címét kell átírni; a meglévő munkamenetek elvesznek, újra be kell lépni.
- Az éles bekapcsolás előtt kell: adatbázis-mentés a gépen kívülre és adatkezelési tájékoztató.
- Az idősáv a böngésző időzónájában értendő, nem a helyében.
