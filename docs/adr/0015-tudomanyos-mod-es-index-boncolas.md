# 15. A tudományos mód a részletekben kapcsolható, és az indexet pontokra bontja

Állapot: elfogadva (2026-12-28)

## Kontextus

A tudományos mód célja, hogy egy külső olvasó el tudja magyarázni, miért annyi az index egy ponton. A „miért” lista eddig egy óra részpontszámait mutatta. Ebből nem derül ki, melyik tényező hány pontot visz el, és az sem, hogyan jön ki a napi érték.

## Döntés

- **Boncolás.** Az index a részpontszámok szorzata (100 · c · Π s), ezért a veszteség (100 − index) a logaritmusok arányában oszlik szét a tényezők között. Ez maradék nélküli felbontás (LMDI, Ang 2004), és nem függ a tényezők sorrendjétől. A kizárás ugyanilyen tétel: a szorzója az, amit a részpontszámok nem magyaráznak meg az indexből, így az értéke nem kerül át külön az appba.
- **Napi érték.** A nap számító óráinak veszteségét átlagoljuk, ugyanazokból az órákból, mint a pipeline (nappali tevékenységnél a világosakból). A tételek összegét a pipeline napi értékéhez arányosítjuk, mert a csomagban 3 órás lépések is vannak. A kiírt egész számok pontosan összeadódnak.
- **A tagok mediánja (2027-01-02).** A távolabbi napokon az index 50 előrejelzés középértéke (a réteg `model` mezője `ifs-ens`), a részpontszámok viszont egyetlen futáséi, ezért nem adják ki az indexet. Ott a tényezők vesztesége a futásé marad, a különbség pedig külön tétel, a „Többi előrejelzés”; ez pontot adhat is. Így a tábla összege továbbra is az index, és a magyarázó mondat nem a tényezőkre fogja a különbséget. A részleteknél egy mondat jelzi, hogy az index és az adatok eltérhetnek.
- **Forma.** Tényezőnként egy sáv, egyetlen színnel. Közös grafikonon a csapadék kékje és a széllökés lilája színtévesztéssel nem különböztethető meg.
- **Két modell egymás mellett (2027-01-02).** A közeli napokon a térkép az ICON-EU-t mutatja, a távolabbiakon az ECMWF IFS-t. A boncolás alatt egy tábla a kijelölt nap indexét és öt fő változóját mindkettőből kiírja, az eltéréssel. A mondat akkor mondja messzinek a két indexet, ha legalább 20 pont az eltérés: ennyinél már a szöveges értékelés is más. A 2026-12-22-i futáson mérve ez az első két napon a terület 1–3%-a, később 4–12%-a, a jellemző eltérés 3–7 pont. Az összevetés napi: órás bontása a csomagot és a futást is jobban növelné, és a két modell időzítése amúgy is eltér. A CAPE kimarad, mert mindig az IFS-é.
- **Adat.** Minden a pontcsomagból jön. A szerződésben egyetlen új mezőfajta van, a másik modell napi értéke (`other_model`); azokon a napokon, amelyeket a térkép is az IFS-ből mutat, üres, és a tábla nem látszik. Küszöbérték nem kerül a böngészőbe.
- **Kapcsoló.** A részletek panelén van, a „miért” alatt. A fejlécben látszólag nem csinálna semmit, mert a térképen nincs hatása; az időjárási rétegek mindenkinek elérhetők (ADR-0026).
- **Állapot.** Csak az URL-ben van (`m=sci`), így újratöltés után és megosztva is megmarad. A böngésző nem tárolja: az adatkezelési tájékoztató szerint belépés nélkül semmit nem teszünk el.

## Következmények

- Új tevékenységhez vagy tényezőhöz csak a tényező fordítása kell.
- Az ideális sáv szövege („ideális: 12–21 °C”) kimarad, amíg nincs döntés a küszöbök láthatóságáról.
- Ha a mód megjegyzése mégis kell, a tájékoztatót is módosítani kell.
