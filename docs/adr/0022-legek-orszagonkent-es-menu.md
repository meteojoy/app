# 22. „Legek” országonként, és menü a fejlécben

Állapot: elfogadva (2026-12-29)

## Kontextus

A térkép megmutatja, hol milyen az idő, de azt nem, hogy egy országban hol a legmelegebb, hol esik a legtöbb, vagy hol lesz a legtöbb jó nap. Közben a fejléc gombjai elfogytak: öt ikon állt egymás mellett, és ikonról nem derült ki, melyik mit nyit.

## Döntés

**Legek (`/extremes?c=HU`)**

- **A pipeline számolja**, futásonként és tevékenységenként egy fájlba (`extremes` a manifestben, a szerződése a `packages/contracts`-ban). Az app csak megjeleníti: a böngészőnek ehhez az egész tartomány minden óráját le kellene töltenie.
- **Települések versenyeznek, nem rácscellák.** A cellának nincs neve, és a legszélsőségesebb cellák egymás szomszédai volnának. Országonként legfeljebb 500, a legismertebbek; a három helyezett legalább 30 km-re van egymástól.
- **Az értékek ugyanúgy jönnek a rácsból, mint a térkép buborékjában**, ezért a listáról megnyitott pont ugyanazt mutatja.
- **A sorok négy csoportban** állnak (index, hőmérséklet, csapadék, napsütés és szél), mindegyikben a győztes és az értéke. Kinyitva a három helyezett számozott jelölőként a térképen is látszik; országváltáskor a sor nyitva marad, így az országok összevethetők.
- **Ami senkinek sem jut, az „most sehol”** (például jó nap egy esős héten), nem egy 0-s győztes.
- **Előrejelzésnek nevezzük, nem rekordnak:** a panel alján ez áll, a „Nem hiteles adat” a térképen marad.

**Menü**

- A fejlécben a nyelvváltó, a fiók és egy menügomb marad. A menü minden pontja ikon és szöveg.
- A menü natív `popover`: az Esc és a mellékattintás kód nélkül zárja, a fókusz visszakerül a gombra.

## Következmények

- Új „leg” három helyen változik: a szerződés `ExtremeId` listájában, a pipeline `extremes.py` moduljában és az app `extremes.ts` csoportjaiban; a szövege az i18n fájlokban.
- Ha a legek számolása hibázik, a futás nélkülük jelenik meg, és a panel azt írja, hogy most nincsenek.
- Az a néhány település, amelynek nincs latin betűs neve, kimarad.
- Ha egy ország átnyúlik a térkép szélén, csak a térképre eső része számít; ezt a panel is kiírja.
