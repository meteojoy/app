/**
 * Tudásbázis: miért esik több és miért fúj erősebben a hegyen (`/hu/tudastar/eso-es-szel-a-hegyen`,
 * `/en/learn/mountain-rain-and-wind`). Rögzített szöveg. A számok forrása: a GeoSphere Austria
 * tízperces, órás és napi mérései (Rax felső állomás, Reichenau, Puchberg, Kernhof, Bécsújhely) és a
 * HungaroMet óránkénti mérései (Kékestető, Gyöngyös), 2026. Június 20-án Bad Vöslau, Berndorf és
 * Seibersdorf állomásán sem esett. A kernhofi eső 82%-a olyan órákban hullott, amikor a Raxon
 * északnyugati volt a szél (292,5–337,5°).
 */
import { twoLines } from './figures';
import type { Article } from './learn';

/** Átlagos szélsebesség óránként, km/h, 2026. június–augusztus, déltől délig, helyi idő szerint. */
// prettier-ignore
export const RAX = [12.1, 11.2, 11.7, 12.3, 12.3, 13.3, 13.8, 15.4, 16.6, 17.5, 18, 18.3, 19.4, 18.2, 18.3, 18.9, 18.6, 18.8, 17.9, 16.8, 14.6, 12.2, 11.5, 11.9, 12.1];
// prettier-ignore
export const NEUSTADT = [13.8, 14.6, 15.2, 15.3, 16.1, 16.9, 16.1, 15.9, 14, 10.6, 8.8, 8.1, 7.6, 7.2, 7.1, 6.7, 6.4, 6.3, 5.8, 5.6, 7, 9.4, 11.8, 13.1, 13.8];
/** Az adatsor ezzel az órával kezdődik; az ábrán megjelölt óra az éjfél. */
export const FIRST_HOUR = 12;
const MIDNIGHT = 12;

interface Figures {
  chart: string;
  hour: (hour: number) => string;
  point: string;
  neustadt: string;
  slope: string;
  rising: [string, string];
  sinking: [string, string];
}

const HU_FIGURES: Figures = {
  chart:
    'A szél átlagos sebessége óránként, 2026 nyarán. A Raxon éjfélkor a legerősebb, 19,4 kilométer ' +
    'óránként, és kora délután a leggyengébb. Bécsújhelyen délután ötkor a legerősebb, 16,9, és reggel ' +
    'hétkor a leggyengébb. Délelőtt tíztől este hétig Bécsújhelyen fúj erősebben.',
  hour: (hour) => `${hour} óra`,
  point: ',',
  neustadt: 'Bécsújhely',
  slope:
    'Hegység keresztmetszete. Balról érkezik a szél, a levegő a lejtőn felemelkedik, lehűl, és felhő, ' +
    'majd eső lesz belőle. A túloldalon a levegő leereszkedik, melegszik, és a felhő feloszlik.',
  rising: ['Felszáll és lehűl', 'felhő, eső'],
  sinking: ['Leereszkedik', 'melegszik, szárad'],
};
const EN_FIGURES: Figures = {
  chart:
    'Average wind speed by hour in the summer of 2026. On the Rax it is strongest at midnight, 19.4 ' +
    'kilometres per hour, and weakest in the early afternoon. In Wiener Neustadt it is strongest at ' +
    '17:00, 16.9, and weakest at 07:00. From 10:00 to 19:00 it is windier in Wiener Neustadt.',
  hour: (hour) => `${String(hour).padStart(2, '0')}:00`,
  point: '.',
  neustadt: 'Wiener Neustadt',
  slope:
    'Cross-section of a mountain range. The wind comes from the left, the air rises along the slope, ' +
    'cools, and turns into clouds and rain. On the other side the air sinks, warms, and the clouds ' +
    'dissolve.',
  rising: ['Rises and cools', 'clouds, rain'],
  sinking: ['Sinks', 'warms and dries'],
};

const chart = (f: Figures) =>
  twoLines({
    label: f.chart,
    high: { name: 'Rax', values: RAX },
    low: { name: f.neustadt, values: NEUSTADT },
    marked: MIDNIGHT,
    lowLeft: true,
    range: [0, 22],
    levels: [20, 15, 10, 5, 0],
    unit: '',
    ticks: [0, 6, 12, 18, 24].map((h) => [h, h, h < 24 ? f.hour((FIRST_HOUR + h) % 24) : '']),
    number: (value) => value.toFixed(1).replace('.', f.point),
  });

function slope(f: Figures): string {
  return `<svg class="fig sketch" viewBox="0 0 400 250" role="img" aria-label="${f.slope}">
<path class="cold" d="M0 96H190V250H0Z"/><path class="warm" d="M190 96H400V250H190Z"/>
<path class="cloud" d="M40 122C40 102 66 96 84 102C92 82 124 78 140 86C154 68 190 66 208 76C222 82 226 102 218 102L164 122Z"/>
<path class="gap" d="M62 130V162M82 130V170M102 130V164M122 130V158"/>
<path class="hill" d="M0 250V232C40 230 80 222 110 190C140 156 160 112 186 100C200 94 214 98 226 114C250 148 270 196 306 220C336 234 370 236 400 236V250Z"/>
<path class="arrow" d="M10 62C90 58 140 50 192 50C240 52 262 110 290 168M280 160L290 169L293 156M8 216C60 212 92 186 116 154M104 157L117 153L117 166"/>
<text class="name" x="8" y="20">${f.rising[0]}</text><text x="8" y="36">${f.rising[1]}</text>
<text class="name" x="394" y="114" text-anchor="end">${f.sinking[0]}</text><text x="394" y="130" text-anchor="end">${f.sinking[1]}</text>
<text class="name" x="8" y="176">Kernhof</text><text x="8" y="192">964 mm</text>
<text class="name" x="394" y="188" text-anchor="end">${f.neustadt}</text><text x="394" y="204" text-anchor="end">343 mm</text>
</svg>`;
}

const GEOSPHERE = 'https://data.hub.geosphere.at/dataset/klima-v2-1h';
const WARNINGS = 'https://meteoalarm.org';
const RAIN_REVIEW = 'https://doi.org/10.1146/annurev.earth.33.092203.122541';
const SNOW_GAUGES = 'https://doi.org/10.5194/hess-21-3525-2017';
const SUMMIT_WIND = 'https://mountwashington.org/pressure-and-wind-on-the-summit-2/';
const NIGHT_WIND = 'https://doi.org/10.2151/jmsj.2015-003';
const NIGHT_MAST = 'https://phys.org/news/2009-11-nocturnal-maximum.html';

export const MOUNTAIN_WEATHER: Article = {
  path: { hu: 'tudastar/eso-es-szel-a-hegyen', en: 'learn/mountain-rain-and-wind' },
  hu: {
    name: 'Eső és szél a hegyen',
    title: 'Miért esik több, és miért fúj erősebben a hegyen? | MeteoJoy',
    description:
      'Miért hoz több esőt és erősebb szelet a hegy, mi az esőárnyék, és miért fúj fent nyáron éjjel ' +
      'a legjobban? A Raxon, a Schneebergnél és a Kékestetőn mért adatokkal.',
    heading: 'Miért esik több, és miért fúj erősebben a hegyen?',
    main: `
<p>A hegynek ütköző levegő felemelkedik és lehűl, a benne lévő vízgőz egy része pedig kicsapódik: ezért esik a hegyekben több
eső. A szél azért erősebb odafent, mert ott kevésbé fékezi a talaj, és a gerinc fölött szűkebb helyen kell
átjutnia. Nyáron viszont van egy meglepő kivétel: délután sokszor lent, a síkságon fúj jobban.</p>
<section>
<h2>Egy júniusi felhőszakadás a Schneebergnél</h2>
<p>2026. június 20-án, kora délután Puchbergben, a Schneeberg lábánál két óra alatt 96,5&nbsp;mm eső
esett, ebből 40 perc alatt 75,7. A 25 kilométerre fekvő, síkvidéki Bécsújhelyen egész júniusban
53,8&nbsp;mm gyűlt össze, aznap pedig egy csepp sem esett. Aki onnan nézte az eget, száraz napra
emlékszik.</p>
</section>
<section>
<h2>Miért esik több a hegyen?</h2>
<p>Három oka van, és sokszor egyszerre hatnak.</p>
<p><strong>A szél felemeli a levegőt.</strong> Ha a szél hegynek ütközik, a levegő a lejtő mentén
felfelé indul. Fent kisebb a nyomás, ezért kitágul, és eleinte 100 méterenként nagyjából 1 fokot hűl. A hidegebb
levegőben kevesebb vízgőz fér el, a többi kicsapódik: felhő lesz belőle, majd eső vagy hó. A túloldalon
fordítva történik. A leereszkedő levegő melegszik, a felhő feloszlik, ezért ott kevesebb eső esik. Ezt
hívják esőárnyéknak.</p>
${slope(HU_FIGURES)}
<p class="note">Vázlat, nem méretarányos. A számok a 2026-ban mért csapadékot mutatják.</p>
<p>Az Alpok keleti szélén jól látszik ez a különbség. Kernhofban, a hegyek északi oldalán 2026-ban
964&nbsp;mm csapadék esett, a túloldalon, az 51 kilométerre lévő Bécsújhelyen csak 343&nbsp;mm. A kernhofi
csapadék 82%-a akkor hullott, amikor a Raxon északnyugati szél fújt, vagyis amikor a levegő a hegyeknek
ütközött. A Kékestetőn is több esett, mint a hegy lábánál: 443&nbsp;mm, Gyöngyösön 345.</p>
<p><strong>A nap felmelegíti a lejtőket.</strong> Nyáron a napsütötte lejtő melegebb, mint ugyanabban a
magasságban a völgy fölötti levegő, ezért a meleg levegő először a hegyek fölött indul el felfelé. Emiatt
alakul ki a hegyekben olyan sok délutáni zivatar.</p>
<p><strong>A hegyen ülő felhő is hozzáad.</strong> Ha a dombtetőt alacsony felhő takarja, a magasabbról
hulló eső útközben összeszedi a felhő cseppjeit is. Így még a néhány száz méteres hegyeken is több eső
esik, pedig ahhoz túl alacsonyak, hogy maguk csináljanak esőt.</p>
</section>
<section>
<h2>A csúcson a mérőműszer is téved</h2>
<p>2026 decemberében a Rax lábánál, Reichenauban 166&nbsp;mm csapadékot mértek, az 1000 méterrel
magasabban lévő felső állomáson csak 75-öt. Ebből nem következik, hogy fent tényleg feleannyi hó esett. A
szél a hópelyhek egy részét átfújja a mérőedény fölött. Egy nemzetközi vizsgálatban a szélvédő nélküli
mérőedények a hónak és a havas esőnek átlagosan a harmadát nem mérték meg. Szeles csúcsokon ezért télen a
valódi mennyiség sokszor nagyobb a mértnél.</p>
</section>
<section>
<h2>Miért erősebb a szél?</h2>
<p>A talaj, az erdő és a házak fékezik a szelet, és ez a hatás felfelé egyre gyengébb. A hegytető már
abba a levegőbe ér bele, amely a völgyek fölött szabadon áramlik. A levegőnek ráadásul a gerinc fölött
szűkebb helyen kell átjutnia, ezért felgyorsul, ugyanúgy, mint a folyó a szűkületben. A nyergekben
oldalról is szűkül a hely, ezért ott különösen erős lehet.</p>
<p>A Rax felső állomásán, 1547 méteren 2026-ban átlagosan 18,7&nbsp;km/h-s szél fújt, Bécsújhelyen
11,1&nbsp;km/h-s. A legcsendesebb nem a síkság volt, hanem a hegyek közé bezárt Reichenau, 6,4&nbsp;km/h-val.
Legalább 50&nbsp;km/h-s széllökés a Raxon az órák 28%-ában volt, Bécsújhelyen 8%-ában.</p>
</section>
<section>
<h2>Nyáron éjjel fúj fent a legjobban</h2>
${chart(HU_FIGURES)}
<p class="note">A szél átlagos sebessége óránként, km/h, 2026 júniusától augusztusáig, magyar idő szerint.</p>
<p>A Raxon éjfél körül fújt a legjobban, átlagosan 19,4&nbsp;km/h-val, és délután egykor a
leggyengébben, 11,2-vel. Bécsújhelyen éppen fordítva: ott délután ötkor volt a legerősebb a szél, 16,9, és
reggel hétkor a leggyengébb, 5,6&nbsp;km/h. Délelőtt tíztől este hétig a síkságon erősebb volt a szél, mint
fent a hegyen. A Kékestetőn is az éjszaka a szelesebb: nyáron éjfélkor átlagosan 12,9, délben
7,8&nbsp;km/h-s szél fújt.</p>
<p>Ennek az az oka, hogy nappal a talajtól felmelegedett levegő felszáll, és átkeveri az alsó egy-két
kilométert. A magasban fújó gyorsabb szél ilyenkor lejut a síkságra, a lent lelassult levegő pedig feljut
a hegytetőkig. Este a talaj kihűl, és a keveredés leáll. Lent elcsendesedik a szél, fent viszont már nem
fékezi a lassú levegő, ezért felerősödik. Japánban a 2000 méter fölötti állomásokon, derült nyári napokon
ugyanezt mérték.</p>
<p>Ez csak az átlag: egy front vagy egy zivatar bármikor viharos szelet hozhat. Télen kisebb a
különbség, mert a nap kevésbé melegíti a talajt.</p>
</section>
<section>
<h2>Tanácsok túrázóknak</h2>
<ul>
<li>A hegyre szóló előrejelzést nézd, ne a legközelebbi városét. Június 20-án 25 kilométer választotta
el a felhőszakadást a száraz időtől.</li>
<li>Nyáron indulj korán, és ha zivatar várható, kora délutánra érj le a gerincről.</li>
<li>Ha a szél hozza az esőt, a hegység másik oldalán nagyobb eséllyel marad szárazon az út. Viharos
szélben viszont ne ezt válaszd, mert a <a href="/hu/tudastar/fon-es-bora">lezúduló szél</a> ott lehet a
legerősebb.</li>
<li>Ha a hegyen alszol, vagy napfelkeltére mész fel, szélcsendes délután után is számíts szélre. Vigyél
széldzsekit, és rögzítsd jól a sátrat.</li>
<li>Erős szélben kerüld a gerincet és a nyergeket.</li>
<li>Zivatar idején ne maradj patakmederben vagy szurdokban. A víz onnan is megérkezhet, ahol te nem
látod az esőt.</li>
<li>Indulás előtt nézd meg a veszélyjelzéseket, a <a href="${WARNINGS}">Meteoalarm</a> oldalán Európa
legtöbb országára megtalálod őket. A túrázás index nem veszélyjelzés.</li>
</ul>
<p class="links"><a href="/hu/rax-schneeberg">Milyen idő lesz a Raxon és a Schneebergen?</a> <a
href="/hu/">Minden hegység rangsora</a></p>
</section>`,
    source: `<p>Mérések: HungaroMet, Kékestető (1011 m) és Gyöngyös (159 m); <a href="${GEOSPHERE}">GeoSphere Austria</a> (CC BY
4.0), a Rax felső állomása (1547 m), Reichenau (488 m), Puchberg (583 m), Kernhof (679 m) és Bécsújhely
(275 m). Az átlagokat és az összegeket mi számoltuk. A hegyvidéki csapadékról: <a href="${RAIN_REVIEW}">Roe, 2005</a>. A hó
méréséről: <a href="${SNOW_GAUGES}">Kochendorfer és munkatársai, 2017</a>. A csúcsok szeléről: <a href="${SUMMIT_WIND}">Mount
Washington Observatory</a>, <a href="${NIGHT_WIND}">Isono és Ueno, 2015</a>. Az éjszaka felerősödő szélről: <a
href="${NIGHT_MAST}">a holland meteorológiai intézet mérései</a>.</p>`,
  },
  en: {
    name: 'Rain and wind on mountains',
    title: 'Why is it rainier and windier on mountains? | MeteoJoy',
    description:
      'Why mountains bring more rain and stronger wind, what a rain shadow is, and why summits are ' +
      'windiest at night in summer. With measurements from Austria and Hungary.',
    heading: 'Why is it rainier and windier on mountains?',
    main: `
<p>Air that runs into a mountain rises and cools, and some of the water vapour in it condenses. This is
why it rains more in the mountains. The wind is stronger up there because the ground slows it down less,
and because it has to squeeze through a narrower space above the ridge. In summer, though, there is a surprising
exception: in the afternoon it is often windier down on the plain.</p>
<section>
<h2>A cloudburst at the Schneeberg in June</h2>
<p>In the early afternoon of June 20, 2026, 96.5&nbsp;mm of rain fell in two hours in Puchberg, at the
foot of the Schneeberg, south of Vienna, and 75.7&nbsp;mm of it in 40 minutes. Wiener
Neustadt, on the plain 25 km away, got 53.8&nbsp;mm in the whole of June, and not a drop on that day. Anyone
watching the sky from there remembers a dry day.</p>
</section>
<section>
<h2>Why does it rain more on mountains?</h2>
<p>There are three reasons, and they often work together.</p>
<p><strong>The wind lifts the air.</strong> When the wind runs into a mountain, the air is forced up the
slope. The pressure is lower higher up, so the air expands, and at first it cools by about 1 degree every 100 metres.
Colder air can hold less water vapour, and the rest condenses into clouds, then rain or snow. On the
other side the opposite happens. The sinking air warms, the clouds dissolve, and less rain falls. This is
called a rain shadow.</p>
${slope(EN_FIGURES)}
<p class="note">Sketch, not to scale. The numbers are the rain and snow measured in 2026.</p>
<p>The difference is easy to see at the eastern edge of the Alps. Kernhof, on the northern side of the
mountains, had 964&nbsp;mm of rain and snow in 2026, while Wiener Neustadt, 51 km away on the other side,
had only 343&nbsp;mm. In Kernhof, 82% of it fell while a northwesterly wind was blowing on the Rax, that
is, when the air was running into the mountains. Kékestető, the highest summit in Hungary, also got more
than the town at its foot: 443&nbsp;mm, compared with 345 in Gyöngyös.</p>
<p><strong>The sun heats the slopes.</strong> In summer a sunny slope is warmer than the air at the same
height above the valley, so warm air starts to rise over the mountains first. This is why so many
afternoon thunderstorms form there.</p>
<p><strong>A cloud sitting on the hill adds to it.</strong> If a low cloud covers the hilltop, rain
falling from higher up collects the droplets of that cloud on its way. This is how even hills of a few hundred
metres get more rain, although they are too low to make rain by themselves.</p>
</section>
<section>
<h2>On the summit even the rain gauge gets it wrong</h2>
<p>In December 2026, 166&nbsp;mm of rain and snow was measured in Reichenau, at the foot of the Rax, and
only 75 at the upper station, 1000 metres higher. This does not mean that only half as much snow fell up
there. The wind blows some of the snowflakes over the gauge. In an international study, gauges
without a wind shield missed a third of the snow and sleet on average. So on windy summits the real amount
in winter is often larger than the measured one.</p>
</section>
<section>
<h2>Why is the wind stronger?</h2>
<p>The ground, forests and houses slow the wind down, and this effect gets weaker with height. A summit
reaches into the air that flows freely above the valleys. Above the ridge the air also has to pass through
a narrower space, so it speeds up, like a river where its bed narrows. On a saddle the space narrows from the
sides too, so the wind can be especially strong there.</p>
<p>At the upper station of the Rax, at 1547 m, the average wind speed in 2026 was 18.7&nbsp;km/h, and in
Wiener Neustadt 11.1&nbsp;km/h. The calmest place was not the plain but Reichenau, enclosed by mountains,
with 6.4&nbsp;km/h. There were gusts of at least 50&nbsp;km/h in 28% of the hours on the Rax, and in 8% in
Wiener Neustadt.</p>
</section>
<section>
<h2>In summer it is windiest up there at night</h2>
${chart(EN_FIGURES)}
<p class="note">Average wind speed by hour, km/h, June to August 2026, local time.</p>
<p>On the Rax the wind was strongest around midnight, 19.4&nbsp;km/h on average, and weakest at 13:00,
11.2. In Wiener Neustadt it was the other way round: strongest at 17:00, 16.9, and weakest at 07:00,
5.6&nbsp;km/h. From 10:00 to 19:00 it was windier on the plain than up on the mountain. On Kékestető the
nights are windier too: the summer average was 12.9&nbsp;km/h at midnight and 7.8&nbsp;km/h at noon.</p>
<p>The reason is that during the day air warmed by the ground rises and mixes the lowest one or two
kilometres. The faster wind from higher up gets down to the plain, and the air slowed down by the ground gets up to the
summits. In the evening the ground cools and the mixing stops. Down below the wind dies down, but
higher up the slow air no longer holds it back, so it gets stronger. In Japan the same was measured at
stations above 2000 m on sunny summer days.</p>
<p>This is only the average: a front or a thunderstorm can bring a gale at any time. In winter the
difference is smaller, because the sun warms the ground less.</p>
</section>
<section>
<h2>Tips for hikers</h2>
<ul>
<li>Check the forecast for the mountain, not for the nearest town. On June 20 there were 25 km between the
cloudburst and the dry weather.</li>
<li>Start early in summer, and if thunderstorms are expected, be off the ridge by early afternoon.</li>
<li>If the wind is bringing the rain, the trail is more likely to stay dry on the other side of the
mountains. But do not choose that side in a gale, because the <a href="/en/learn/foehn-and-bora">wind
rushing down</a> can be strongest there.</li>
<li>If you sleep on the mountain or go up for the sunrise, expect wind even after a calm afternoon. Bring
a windproof jacket and peg your tent down well.</li>
<li>Stay off ridges and saddles in strong wind.</li>
<li>Do not stay in a stream bed or a gorge during a thunderstorm. The water can come from a place where you
cannot see the rain.</li>
<li>Check the official warnings before you set off; <a href="${WARNINGS}">Meteoalarm</a> has them for most of
Europe. The hiking index is not a warning.</li>
</ul>
<p class="links"><a href="/en/rax-schneeberg">Weather on the Rax and the Schneeberg</a> <a href="/en/">All ranges, ranked</a></p>
</section>`,
    source: `<p>Measurements: HungaroMet, Kékestető (1011 m) and Gyöngyös (159 m); <a href="${GEOSPHERE}">GeoSphere Austria</a> (CC BY
4.0), the upper station of the Rax (1547 m), Reichenau (488 m), Puchberg (583 m), Kernhof (679 m) and Wiener
Neustadt (275 m). We calculated the averages and the totals. About rain in the mountains: <a href="${RAIN_REVIEW}">Roe,
2005</a>. About measuring snow: <a href="${SNOW_GAUGES}">Kochendorfer et al., 2017</a>. About the wind on summits: <a
href="${SUMMIT_WIND}">Mount Washington Observatory</a>, <a href="${NIGHT_WIND}">Isono and Ueno, 2015</a>. About the wind that picks up at
night: <a href="${NIGHT_MAST}">measurements of the Dutch weather service</a>.</p>`,
  },
};
