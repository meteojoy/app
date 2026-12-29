# 21. A naptár-feliratkozást a Worker adja

Állapot: elfogadva (2026-12-29)

## Kontextus

Aki rendszeresen jár egy hegységbe, a saját naptárában szeretné látni, melyik nap lesz jó. A terv szerint a pipeline írt volna hegységenként egy `.ics` fájlt minden futásban.

## Döntés

- **Hegységenként és nyelvenként egy naptár**: `/hu/bakony.ics`. A címe nem változhat, mert a feliratkozók naptára ezt kéri le.
- **A Worker állítja elő** (`worker/calendar.ts`), ugyanabból a fájlból, mint az oldalt és a beágyazható képet. Így nem kell új fájl a futásba, a cím a futástól független, és az oldal, a kép és a naptár mindig egyezik.
- **Naponta egy egész napos esemény**: „Bakony 86 · kiváló”, a leírásban a nap időjárása egy mondatban. A nap szabad marad (`TRANSPARENT`). Az azonosító naponta állandó, ezért a friss érték a régi helyére kerül.
- **A jelölés és a forrás minden esemény leírásában benne van** („Nem hiteles adat…”, CC BY 4.0), ahogy a képen is.
- **Ha nincs adat, a válasz 503**: a naptárprogram ilyenkor a legutóbb letöltött napokat tartja meg.

## Következmények

- A naptárprogram dönti el, milyen gyakran frissít. A `REFRESH-INTERVAL` 6 óra, de a Google Naptár ezt nem veszi figyelembe, általában 12–24 óránként tölti le; az oldal ezt ki is írja.
- Az elmúlt napok kikerülnek a naptárból, mert a fájlban csak a mai és a következő napok vannak.
- A Google Naptár feliratkozó linkjét (`calendar/render?cid=`) a Google nem dokumentálja, ezért a másolható cím is az oldalon van.
