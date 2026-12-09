# 4. Két repó; a pipeline-szerződés a publikus app-repóban

Állapot: elfogadva

## Kontextus

A pipeline tartalmazza az index-számítást, amelyet zártan akarunk tartani. Az appot publikus repóban akarjuk fejleszteni, mert ott ingyenes a SonarQube Cloud, a CodeQL és az Actions-perc, és a böngésző úgyis csak kész számokat kap.

## Döntés

- `theweatheronmaps-app` (publikus): frontend, API, infrastruktúra, és a pipeline-szerződés (`packages/contracts`).
- `theweatheronmaps-pipeline` (privát): letöltés, indexmotor, tevékenység-YAML-ok, export.
- A szerződés egyetlen forrása a publikus repó. A pipeline CI-je egy rögzített címkénél (`contracts-vN`) tölti le a sémát, és ellene validálja a kimenetét.
- A pipeline `sample` parancsa egy kis minta-futást készít az app `sample-run/` mappájába a helyi fejlesztéshez és a szerződésteszthez.

## Következmények

- A szerződés törő változása új major verzió (`schema_version`), és az app egy ideig mindkettőt olvassa.
- A pipeline privát Actions-kerete havi 2000 perc; ezt az M1-ben mérjük.
- Ami a böngészőbe kerül, az nyilvános. A küszöbértékek és súlyok megjelenítéséről külön döntünk (lásd a fejlesztési tervet).
