# 13. Részletes régió: saját manifest, kivágás a shaderben

Állapot: elfogadva (2026-12-27)

## Kontextus

Az Alpokra van egy 2,1 km-es nyílt modell (MeteoSwiss ICON-CH2), a térkép 0,1°-os rácsánál jóval finomabb. Ezt külön, bekapcsolható rétegként mutatjuk, és a térkép jelzi, ha a nézet odaér.

Két gond van. Az index-réteg félig átlátszó, ezért két réteg egymáson összekeveredne. A pont buborékjának pedig ugyanazt a számot kell mutatnia, mint a térképnek.

## Döntés

- **Szerződés:** a manifest új, opcionális `regions` mezője: azonosító, modell, határ és egy másik manifest útvonala. A régió manifestje ugyanaz a séma, ugyanazokkal a tevékenységekkel, órákkal, napokkal és pontmezőkkel, mint a futás ingyenes része. Így a kettő a határon belül cserélhető, és a pontpanelnek nem kell tudnia róla. A mezőt a korábbi app figyelmen kívül hagyja, ezért a `schema_version` marad 1.
- **Rajzolás:** a normál index-réteg a határon kívül, a részletes a határon belül rajzol (`clip`, `clipSide` az index-shaderben). A két réteg egy pixelen sosem fedi egymást.
- **Pont:** ha a réteg be van kapcsolva és a pont a határon belül van, az idősor a régió pontcsomagjából jön.
- **Jelzés:** ha a nézetnek legalább a fele a régióba esik, az idősáv fölött megjelenik a kapcsolója. A feltétel a nézet és a régió átfedése, nem egy zoomszint, ezért telefonon és asztalon is ugyanazt jelenti. A rétegválasztóból bárhonnan kapcsolható.
- **Alapból kikapcsolva.** A régió manifestje és csempéi csak bekapcsoláskor töltődnek.

## Következmények

- WebGL2 nélkül a tartalék rajzoló nem tud kivágni, ott a réteg nem választható.
- Ha a futáshoz nincs régió, sem a kapcsoló, sem a rétegválasztó eleme nem látszik.
- Egy régióra készült. Több régiónál az app az elsőt venné, ott a nézetbe esőt kell kiválasztani.
- A zivatar csíkozása és a csúcs-előrejelzés a régióban is a normál futásé.
