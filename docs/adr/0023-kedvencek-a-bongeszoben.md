# 23. A kedvenc helyek a böngészőben maradnak

Állapot: elfogadva (2026-12-29)

## Kontextus

Aki rendszeresen ugyanarra a néhány helyre jár, annak ma mindegyiket külön meg kell keresnie. A terv a kedvenceket a fiókhoz kötötte. A fiók viszont az észlelésekhez készült (ADR-0012), és a legtöbb látogatónak nem kell.

A tárolás lehetőségei:

- **A fiókban, a szerveren.** Minden eszközön megvan. Belépés kell hozzá, új tábla és végpontok, és a kedvenc helyek listája személyes adat, amelyből az otthon és a szokások is kiolvashatók.
- **Az URL-ben.** Megosztható, de az oldal újbóli megnyitásakor elveszne.
- **A böngésző tárhelyén.** Belépés nélkül, azonnal működik, és a lista nem jut el hozzánk.

## Döntés

- **Tárolás.** A lista a böngésző `localStorage`-ában van (`mj-favorites`): hely, név, csúcsnál a magasság. Csak akkor jön létre, amikor a felhasználó az első helyet megjelöli. A beolvasáskor kimarad, ami nem hely.
- **Megjelölés.** A pont buborékjában egy csillag; ugyanaz veszi ki. A helyet három tizedesre kerekített koordinátája azonosítja, mint a térképen választott pontot.
- **Panel.** Saját útvonal (`/favorites`) a menüből: a helyek a térkép napjának indexe szerint rangsorolva. A napválasztó, a sorok és a jelölők közösek a közeli hegyvidékekével (`rank-list.ts`, ADR-0014).
- **Az érték.** A pontcsomagból, ugyanazzal a függvénnyel, mint a buborék (`ratedView`), így a két szám mindig egyezik. Csúcson ezért a csúcs indexe áll, és ezt a sor ki is írja. Helyenként egy pontblokk és egy vagy több csúcscsempe töltődik le.

## Következmények

- A lista eszközönként külön él, és a webhely adatainak törlésével eltűnik.
- A Safari törli a szkriptből írt tárhelyet, ha az oldalt a böngésző hét használati napja alatt egyszer sem nyitják meg. A kezdőképernyőre telepített appra ez nem vonatkozik.
- Ha kell a több eszköz, a fiókhoz kötött mentés ugyanerre a listára épülhet: belépéskor a két lista egyesül. Ehhez az adatkezelési tájékoztatót is bővíteni kell.
- A név azon a nyelven marad, amelyen a helyet megjelölték.
- Bekapcsolt részletes Alpok-rétegnél (ADR-0013) a buborék a finomabb modellből számol, a lista mindig a normál futásból.
