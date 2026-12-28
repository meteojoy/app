# 20. A beágyazható kép SVG, kérésenként a Worker rajzolja

Állapot: elfogadva (2026-12-28)

## Kontextus

Más honlapok (turistaház, egyesület, község) a saját hegységük túraidejét szívesen kiteszik, ha egyszer kell beilleszteni, és utána magától friss. A szerdai képet (`weekend/top5.png`) erre nem érdemes használni: hétfőn és kedden még az elmúlt hétvégét mutatja, országos rangsor, és állóképnek készült.

## Döntés

- **Hegységenként és nyelvenként egy kép**: `/hu/bakony.svg`; a rangsor öt legjobbja: `/hu/top5.svg`. A címük nem változhat, mert más oldalakon szerepel.
- **A meglévő Worker rajzolja** (`worker/picture.ts`), ugyanabból a fájlból, mint az oldalt, így a kettő mindig egyezik.
- **SVG, `<img>`-ben**: szkript, süti és `iframe` nélkül működik, ezért az oldalak `frame-ancestors 'none'` szabálya marad. Az ilyen SVG betűt sem tölthet le, ezért rendszerbetűvel van írva; teszt ellenőrzi, hogy minden felirat elfér.
- **A jelölés és a forrás a képen van** („Nem hiteles adat…”, CC BY 4.0), hogy a képpel együtt utazzon.
- **A kész kód az oldalak alján, egy lenyitható részben** van. A link szövege csak a márkanév: a beágyazott elemekbe tett kulcsszavas linket a Google spamnek tekinti.
- **Ha nincs adat, a válasz 503, de kép**, hogy a másik oldalon ne törött kép legyen.

## Következmények

- Csak ez a válasz kap `Cross-Origin-Resource-Policy: cross-origin` fejlécet, a többi `same-origin` marad.
- Minden megjelenés egy Worker-kérés a napi ingyenes 100 000-ből (a böngésző 10 percig tárolja). Ha egy forgalmas oldal ezt megközelíti, a képet a pipeline-nak kell az R2-be írnia, és a Worker címét oda átirányítani.
- A logó alakzatai a `src/app/core/brand/logo.json` fájlban vannak: az app, a Worker és a pipeline heti képe is ezt olvassa, ezért a szerkezete csak a pipeline-nal együtt változhat.
