# 16. A választott nyelv az URL-ben van, a böngészőben nem tároljuk

Állapot: elfogadva (2026-12-28)

## Kontextus

A felület eddig csak a böngésző nyelvét követte. Angolra állított böngészőben (céges gép, külföldön vett telefon) nem lehetett magyarra váltani, magyar böngészőben nem lehetett angolul megnézni.

## Döntés

- **Kapcsoló a fejlécben.** Két nyelv van, ezért egyetlen gomb a másik nyelv kódjával (`HU`, `EN`); a felolvasott neve a másik nyelven szól. A harmadik nyelvnél listára kell cserélni.
- **Állapot az URL-ben (`lang=hu`), a böngészőben semmi.** Az adatkezelési tájékoztató szerint belépés nélkül semmit nem teszünk el (ADR-0015). A paraméter csak akkor kerül az URL-be, ha a nyelv eltér a böngészőétől, így a megosztott link nem erőlteti rá másra a sajátunkat.
- **Előbb a szövegek, aztán a váltás.** A fordítás letöltése után vált a nyelv, különben a grafikonok a hiányzó kulcsokat rajzolnák ki.
- **Az alaptérkép nevei is váltanak**, a csempék újratöltése nélkül.

## Következmények

- Aki a címet kézzel, paraméter nélkül nyitja meg, újra a böngésző nyelvét kapja. Ha ez zavaró, a választást belépett felhasználónál a fiókban érdemes tárolni; a böngészőben tároláshoz a tájékoztatót is módosítani kell.
- A nyelv linkben is megadható, pl. a heti posztban: `https://meteojoy.com/?lang=hu`.
- A keresőből választott hely neve a választáskori nyelven marad.
