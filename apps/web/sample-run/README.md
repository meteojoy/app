# Minta-futás

Egy kis, valódi pipeline-kimenet (Magyarország, 2 nap) ugyanabban a szerkezetben, mint az R2-bucket.
A helyi fejlesztéshez és a szerződésteszthez kell; kézzel ne szerkeszd.

Újragenerálás a pipeline repóból, ha a szerződés, az export vagy egy tevékenység számítása változik.
Mindig ugyanabból a futásból: az e2e tesztek ennek a napjaira és értékeire épülnek, a vizuális alapképet utána frissíteni kell.

```
uv run pipeline ens --run 2026-12-09T00 --max-step 72   # a predictability-hez (ENS, kb. 5 GB letöltés)
uv run pipeline sample --run 2026-12-09T00
```

Az éves grafikon mintája (`free/history/`) a közzétett csomag három blokkja (é. sz. 47–48°, k. h. 18–21°); máshol a mintán nincs grafikon:

```
uv run pipeline history-sample
```

A `sample` a csúcs-előrejelzéshez a 0,25°-os nyomási szinteket is letölti (kb. 230 MB, `data/ifs-levels`); a minta területén lévő csúcsok kerülnek bele.

Az adatok forrása: ECMWF open data (CC BY 4.0); a csúcsok helye és magassága: OpenStreetMap (ODbL).
