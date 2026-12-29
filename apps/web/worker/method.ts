/**
 * A módszer oldala (`/hu/modszer`, `/en/method`): mit mutat az index, miből készül, mennyit téved.
 * A futás adata nem kell hozzá. Minden szám egy lezárt mérésből való; új mérésnél a `CHANGED` is
 * változik.
 */
import type { Lang } from './format';

/** A szöveg utolsó változása, a sitemapnek. */
export const CHANGED = '2026-12-29';

interface Method {
  title: string;
  description: string;
  heading: string;
  main: string;
}

/** Ősz 1 és 4 nap, nyár 1 és 4 nap. */
type Row = readonly [number, number, number, number];

/** Átlagos eltérés a mérésekből számolt indextől, pont; és a 10 ponton belüli napok aránya, %. */
const FORECAST: Row = [8.3, 11.0, 3.9, 4.9];
const PERSISTENCE: Row = [12.2, 16.8, 5.1, 6.8];
const MONTH_MEAN: Row = [11.5, 11.5, 5.3, 5.3];
const WITHIN_10: Row = [67, 56, 91, 84];

interface TableText {
  label: string;
  seasons: [string, string];
  days: [string, string];
  error: string;
  forecast: string;
  persistence: string;
  monthMean: string;
  within: string;
}

function table(lang: Lang, t: TableText): string {
  const points = (value: number) => value.toFixed(1).replace('.', lang === 'hu' ? ',' : '.');
  const row = (label: string, values: Row, show: (value: number) => string) =>
    `<tr><th scope="row">${label}</th>${values.map((v) => `<td>${show(v)}</td>`).join('')}</tr>`;
  const days = t.days.map((day) => `<th scope="col">${day}</th>`).join('');
  return `<div class="wide" tabindex="0" role="region" aria-label="${t.label}">
<table>
<thead><tr><td></td>${t.seasons.map((s) => `<th scope="colgroup" colspan="2">${s}</th>`).join('')}</tr>
<tr><th scope="col">${t.error}</th>${days}${days}</tr></thead>
<tbody>${row(t.forecast, FORECAST, points)}
${row(t.persistence, PERSISTENCE, points)}
${row(t.monthMean, MONTH_MEAN, points)}</tbody>
<tbody>${row(t.within, WITHIN_10, String)}</tbody>
</table>
</div>`;
}

export const METHOD: Record<Lang, Method> = {
  hu: {
    title: 'Mennyire pontos a túraidő-előrejelzés? Így számoljuk | MeteoJoy',
    description:
      'Mit mutat a túrázás index, milyen időjárási modellekből készül, és mennyit téved? ' +
      'Állomások méréseivel összevetve, a korlátokkal együtt.',
    heading: 'Hogyan számoljuk, és mennyire válik be?',
    main: `
<p>A túrázás index 1 napra előre átlagosan 8 ponttal tért el ősszel attól, amit az
időjárás-állomások méréseiből kaptunk, nyáron 4 ponttal. 4 napra előre az eltérés 11, illetve
5 pont volt a 100-as skálán.</p>
<section>
<h2>Mennyire pontos az előrejelzés?</h2>
${table('hu', {
  label: 'Az előrejelzés hibája',
  seasons: ['Ősz', 'Nyár'],
  days: ['1 nap', '4 nap'],
  error: 'Átlagos eltérés, pont',
  forecast: 'Az index előrejelzése',
  persistence: 'Ha minden nap olyan lenne, mint a mai',
  monthMean: 'A hónap átlaga',
  within: '10 ponton belül, a napok %-a',
})}
<p class="note">63 német állomás mérései alapján, 150 m fölött: 2026. június 1. – augusztus 24. és
október 1. – december 24., minden harmadik nap. Az előrejelzés az ECMWF modelljéé.</p>
<p>Az előrejelzés mindkét évszakban többet tud annál, mint ha a mai időt vennénk a következő
napokra. 4 napra előre viszont már csak kicsivel jobb a hónap átlagánál, ezért a távolabbi napokat
inkább iránynak vedd. Nyáron a hiba azért is kisebb, mert a napok jobban hasonlítanak egymásra.</p>
</section>
<section>
<h2>Mit mutat az index?</h2>
<p>Azt, hogy mennyire kellemes az idő a túrázáshoz: a 0 rossz, a 100 ideális. A nap értéke a világos
órák legjobb idősávjára szól, ezért egy délután esős nap is lehet jó, ha a délelőtt szép. Négy dolog
számít:</p>
<ul>
<li><strong>Hőérzet:</strong> a hőmérséklet, a pára és a szél együtt.</li>
<li><strong>Csapadék:</strong> eső és hó, óráról órára.</li>
<li><strong>Széllökés:</strong> mennyire nehezíti a járást.</li>
<li><strong>Felhőzet:</strong> mennyi napsütésre számíthatsz.</li>
</ul>
<p>Egy nagyon rossz tényezőt a többi nem hoz helyre: szakadó esőben a kellemes meleg sem segít.
Ha a modell viharos széllökést, erős zivatarveszélyt vagy ónos esőt jelez, azokra az órákra az index
mindig alacsony. Az ónos esőt viszont a modell sokszor nem látja előre.</p>
<p>Az index a kellemességről szól, nem a biztonságról. Magas index mellett is lehet veszélyes egy
túra.</p>
</section>
<section>
<h2>Honnan jön az adat?</h2>
<p>Nemzeti és nemzetközi meteorológiai szolgálatok nyilvános modelljeiből: az első napokban a német
szolgálat (DWD) ICON-EU modelljéből, a többi napon az európai központ (ECMWF) IFS modelljéből. A
térkép részletes Alpok rétege a svájci szolgálat (MeteoSwiss) ICON-CH2 modelljével készül. Naponta
kétszer frissítünk. Az értékeket program számolja, meteorológus nem ellenőrzi őket.</p>
</section>
<section>
<h2>Mit jelent a megbízhatóság?</h2>
<p>Az ECMWF 50 kissé eltérő változatban is kiszámolja az időjárást. A megbízhatóság azt mutatja, a
változatok hány százaléka ad hasonló indexet. Ha alacsony, az előrejelzés még sokat változhat. A
térképen a bizonytalanabb terület halványabb.</p>
</section>
<section>
<h2>Miért más az idő fent a csúcson?</h2>
<p>A modellek rácsa elsimítja a hegyeket, a csúcs ezért jóval magasabb lehet a térképpont
magasságánál. A csúcsokra ezért külön számolunk hőmérsékletet és szelet. A csúcsok hőmérséklete 18
hegyi állomáson, a Dobogókőtől a Jungfraujochig, átlagosan 1,1&nbsp;°C-kal tért el a méréstől, télen és
nyáron is.</p>
<p class="note">2026. július 6–18. és december 8–20. futásai, 1–3 napra előre. A számítást ugyanezeken
az adatokon állítottuk be, ezért a valódi hiba valamivel nagyobb lehet.</p>
</section>
<section>
<h2>Amit még nem tudunk</h2>
<ul>
<li>Az index hibáját az ECMWF modelljével mértük. Az első napokat adó ICON-EU mérése még
hátravan.</li>
<li>Az index mérésében csak német állomások vannak, magashegyi és magyar állomás nincs.</li>
<li>A zivatar és az ónos eső nincs benne a mérésben.</li>
<li>Azt mértük, mennyit téved az előrejelzés. Azt nem, hogy az index ugyanúgy ítél-e meg egy napot,
mint te.</li>
</ul>
</section>
<p class="note">Mérési adatok: Deutscher Wetterdienst, GeoSphere Austria és MeteoSwiss (CC BY 4.0),
HungaroMet; átszámolva.</p>`,
  },
  en: {
    title: 'How accurate is the hiking forecast, and how it is made | MeteoJoy',
    description:
      'What the hiking index shows, which weather models it is made from, and how far off it is: ' +
      'compared with station measurements, limits included.',
    heading: 'How is it calculated, and how well does it work?',
    main: `
<p>One day ahead, the hiking index was off by 8 points on average in autumn and by 4 points in
summer, compared with the index calculated from weather station measurements. Four days ahead it was
off by 11 and 5 points, on a scale of 100.</p>
<section>
<h2>How accurate is the forecast?</h2>
${table('en', {
  label: 'Error of the forecast',
  seasons: ['Autumn', 'Summer'],
  days: ['1 day', '4 days'],
  error: 'Average error, points',
  forecast: 'Forecast of the index',
  persistence: 'If every day were like today',
  monthMean: 'Average of the month',
  within: 'Within 10 points, % of days',
})}
<p class="note">Based on 63 German stations above 150 m: June 1 – August 24 and
October 1 – December 24, 2026, every third day. The forecast is from the ECMWF model.</p>
<p>In both seasons the forecast does better than taking today’s weather for the days to come. Four
days ahead, however, it is only slightly better than the average of the month, so take the later days
as a tendency. Another reason for the smaller error in summer is that the days are more alike.</p>
</section>
<section>
<h2>What does the index show?</h2>
<p>How pleasant the weather is for hiking: 0 is bad, 100 is ideal. The value of a day stands for the
best part of its daylight hours, so a day with a rainy afternoon can still be good if the morning is
fine. Four things count:</p>
<ul>
<li><strong>Feels-like temperature:</strong> temperature, humidity and wind together.</li>
<li><strong>Precipitation:</strong> rain and snow, hour by hour.</li>
<li><strong>Gusts:</strong> how much they hinder walking.</li>
<li><strong>Cloud cover:</strong> how much sunshine to expect.</li>
</ul>
<p>The others cannot make up for one very bad factor: pleasant warmth does not help in pouring rain.
If the model predicts gale-force gusts, freezing rain or a high risk of thunderstorms, the index for
those hours is always low. However, the model often misses freezing rain.</p>
<p>The index is about comfort, not safety. A hike can be dangerous even when the index is high.</p>
</section>
<section>
<h2>Where does the data come from?</h2>
<p>From the public models of weather services: the ICON-EU model of the German service (DWD) for the
first days, and the IFS model of the European centre (ECMWF) for the rest. The detailed Alps layer of
the map uses the ICON-CH2 model of the Swiss service (MeteoSwiss). We update twice a day. The values
are calculated by software and not checked by a meteorologist.</p>
</section>
<section>
<h2>What does predictability mean?</h2>
<p>ECMWF also calculates the weather in 50 slightly different versions. Predictability shows what
percentage of them give a similar index. If it is low, the forecast can still change a lot. On the
map, less certain areas are fainter.</p>
</section>
<section>
<h2>Why is the weather different on the summit?</h2>
<p>The grid of the models smooths the mountains, so a summit can be much higher than its point on the
map. That is why we calculate temperature and wind for the summits separately. At 18 mountain
stations, from Dobogókő to the Jungfraujoch, the summit temperature was off by 1.1&nbsp;°C on average, in
winter and in summer alike.</p>
<p class="note">Runs of July 6–18 and December 8–20, 2026, 1 to 3 days ahead. The calculation was tuned
on the same data, so the real error may be somewhat larger.</p>
</section>
<section>
<h2>What we do not know yet</h2>
<ul>
<li>We measured the error of the index with the ECMWF model. ICON-EU, which provides the first days,
is still to be measured.</li>
<li>The measurement of the index covers German stations only, with none in Hungary or in the high
mountains.</li>
<li>Thunderstorms and freezing rain are not part of the measurement.</li>
<li>We measured how far off the forecast is, not whether the index judges a day the way you
would.</li>
</ul>
</section>
<p class="note">Measurements: Deutscher Wetterdienst, GeoSphere Austria and MeteoSwiss (CC BY 4.0),
HungaroMet; recalculated.</p>`,
  },
};
