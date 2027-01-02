# 26. Az időjárási rétegek a rétegmenüben, mindenkinek

Állapot: elfogadva (2027-01-02)

## Kontextus

Az index megmondja, jó-e az idő, de azt nem, hol esik vagy hol fúj. A terv a nyers rétegeket a tudományos módba tette, a kapcsolóját pedig a fejlécbe. A térképen viszont már több réteg is látszik az index helyett (változás, napsütéses órák, megbízhatóság), és ezeket mindenki eléri.

## Döntés

- **Hely.** Hat réteg (hőmérséklet, csapadék, szél, széllökés, felhőzet, zivatarenergia) a rétegmenüben, a többi „az index helyett” réteg mellett, tudományos mód nélkül. Ezért a tudományos mód kapcsolója a részletek panelén marad (ADR-0015).
- **Forma.** Egyetlen natív lenyíló lista. Hat újabb jelölőnégyzet telefonon kitöltené a képernyőt, és egyszerre úgyis csak egy réteg látszhat.
- **Napi nézet.** A hőmérsékletnél, a szélnél, a lökésnél és a zivatarenergiánál a nap legnagyobb értéke, a csapadéknál a napi összeg, a felhőzetnél az átlag. A jelmagyarázat kiírja, melyik.
- **Éjszaka.** Az index éjjel nem értelmezhető, az időjárás igen: ilyenkor az éjszakai fátyol lekerül a térképről.
- **Skála.** A skálák rögzítettek, nem a képernyőn látható értékekhez igazodnak, így két nap összehasonlítható. A csapadéké és a zivatarenergiáé nem egyenletes, mert a kis értékek a gyakoriak. Mennyiségenként egy színárnyalat; a hőmérsékletnél kettő, a töréspont 0 °C.
- **Pont.** A buborék a kiválasztott réteg értékét is kiírja, a pontcsomagból. Csúcsnál nem: ott a réteg a rácscella értéke, a buborék a csúcsé, és a kettő eltér.
- **Adat.** Ugyanaz a nyolcbites csempe és shader, mint az indexé; a kódolás a manifestben van. Csak a 0–5. napra készül, az európai rácson; a részletes Alpokban az index marad.

## Következmények

- Futásonként kb. 640 új réteg és 95 MB.
- A kód a régi manifesttel is működik: egy réteg csak akkor választható, ha a futásban benne van.
- Új mennyiséghez egy sor kell a `scales.ts`-be, egy színskála a tokenek közé és a fordítása.
- Fagyszint és szélirány nincs: a fagyszinthez új mező kell a futásban, a szélirányhoz másik rajzolás.
