/**
 * Tudásbázis: az inverzió (`/hu/tudastar/inverzio`, `/en/learn/temperature-inversion`). Rögzített
 * szöveg, a futás adata nem kell hozzá. A számok a HungaroMet óránkénti méréseiből valók (Kékestető,
 * Gyöngyös, Eger, Szentlélek), a ballonos mérés a 2026-12-03 00 UTC-s budapesti felszállás.
 */
import type { Article } from './learn';

/** Óránként mért hőmérséklet, °C, 2026. december 1. 0 órától december 5. 0 óráig, magyar idő szerint. */
// prettier-ignore
export const KEKESTETO = [-8.1, -8.3, -8.3, -8.5, -8.7, -8.2, -7.9, -8, -7.9, -7.5, -6.8, -6.1, -5.7, -5.5, -4.8, -5.3, -5.6, -5.1, -4.8, -4.6, -3.9, -4, -4.1, -4.1, -3.9, -4, -5.2, -5, -4.3, -3.8, -3.5, -3.4, -3.1, -2.8, -2.1, -1.4, -1.1, -0.3, -1, -1.9, -2.4, -2.9, -3, -3.1, -3.4, -3.7, -2.9, -1.4, -1.8, -1.8, -1.8, -1.4, -1.3, -1.5, -2.3, -2.7, -2.7, -0.9, -1.2, 0, -0.9, -1.8, -0.9, 1.6, 1, 1, 1.2, 0.7, 1.1, 0.7, 1.4, 1, 0, 0, 0, -0.6, -1.1, -0.9, -1.9, -2.1, -1.6, -0.8, -1.9, -1.9, -1.8, -0.9, -0.6, -0.4, -1.1, -0.3, -0.2, 0.4, 1.4, 1.4, 1.8, 0.9, 0.9];
// prettier-ignore
export const GYONGYOS = [-7.2, -7.4, -7.3, -7.3, -8, -7.8, -8.3, -8, -7.8, -5.5, -3.8, -2.2, -0.3, -0.3, -0.9, -1.6, -3.1, -3.9, -5.2, -6.5, -7.1, -7.3, -7.7, -8.1, -8.3, -8.1, -8.4, -8.4, -8.7, -9, -9.1, -9, -8.8, -7.5, -5.8, -4.8, -4.6, -4.4, -4.1, -4.4, -4.7, -5.1, -5.7, -7.3, -8.1, -6.1, -5.6, -6, -6.3, -6.5, -6.8, -7, -7.4, -7.8, -8, -7.6, -7.5, -6.8, -6.1, -5.4, -5, -5, -5.1, -5, -5.1, -5.1, -4.8, -4.8, -4.8, -4.6, -4.6, -4.4, -4.3, -4.3, -4.2, -4, -4.1, -4, -3.9, -3.9, -3.6, -2.7, -0.9, 1.2, 2, 2.1, 0.4, 0.1, 0, 0, -0.3, -0.5, -0.6, -0.8, -0.8, -1, -1.2];
/** Az ábrán megjelölt óra: december 3., 15 óra. */
export const MARKED = 63;

interface Figures {
  chart: string;
  day: (day: number) => string;
  number: (value: number) => string;
  mountain: string;
  sinking: [string, string];
  warm: [string, string];
  pool: [string, string];
  flow: string;
}

const signed = (value: number, point: string) =>
  `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(1).replace('.', point)}°`;

const HU_FIGURES: Figures = {
  chart:
    'Hőmérséklet december 1. és 4. között. December 1-jén este melegebb lesz a Kékestetőn, mint ' +
    'Gyöngyösön, és december 4-én délelőttig az is marad. A legnagyobb különbség december 3-án 15 ' +
    'órakor 6,6 fok.',
  day: (day) => `dec. ${day}.`,
  number: (value) => signed(value, ','),
  mountain:
    'Hegy keresztmetszete inverzió idején. Lent, a völgyben hideg levegő fekszik, köddel vagy alacsony ' +
    'felhővel. Fölötte meleg, száraz levegő van, amely fedőként lezárja. A csúcs a napsütésbe emelkedik.',
  sinking: ['Süllyedő levegő:', 'összenyomódik, melegszik'],
  warm: ['Meleg, száraz levegő', 'lezárja a hideget'],
  pool: ['Hidegpárna', 'köd vagy felhő'],
  flow: 'ide folyik a hideg',
};
const EN_FIGURES: Figures = {
  chart:
    'Temperature from December 1 to 4. In the evening of December 1 it becomes warmer on Kékestető ' +
    'than in Gyöngyös, and stays so until the morning of December 4. The largest difference is 6.6 ' +
    'degrees, at 3 pm on December 3.',
  day: (day) => `Dec ${day}`,
  number: (value) => signed(value, '.'),
  mountain:
    'Cross-section of a mountain during an inversion. Cold air lies in the valley, with fog or low ' +
    'clouds. Warm, dry air above closes it in like a lid. The summit rises into the sunshine.',
  sinking: ['Sinking air:', 'compressed, warming'],
  warm: ['Warm, dry air', 'closes in the cold'],
  pool: ['Cold pool', 'fog or clouds'],
  flow: 'cold air flows here',
};

/** A két hely hőmérséklete; a nevek a vonalak mellett, ezért jelmagyarázat nem kell. */
function chart(f: Figures): string {
  const [left, right, top, bottom] = [34, 392, 14, 206];
  const x = (hour: number) => (left + ((right - left) * hour) / (GYONGYOS.length - 1)).toFixed(1);
  const y = (value: number) => Number((top + ((bottom - top) * (4 - value)) / 14).toFixed(1));
  const line = (values: number[]) => `M${values.map((v, i) => `${x(i)} ${y(v)}`).join('L')}`;
  const [high, low] = [KEKESTETO[MARKED]!, GYONGYOS[MARKED]!];
  const at = x(MARKED);
  const levels = [4, 0, -4, -8].map(
    (v) =>
      `<path class="${v ? 'grid' : 'zero'}" d="M${left} ${y(v)}H${right}"/>` +
      `<text x="${left - 5}" y="${y(v) + 4}" text-anchor="end">${String(v).replace('-', '−')}°</text>`,
  );
  const days = [0, 1, 2, 3, 4].map(
    (d) =>
      `<path class="grid" d="M${x(24 * d)} ${top}V${bottom}"/>` +
      (d < 4
        ? `<text x="${x(24 * d + 12)}" y="${bottom + 17}" text-anchor="middle">${f.day(d + 1)}</text>`
        : ''),
  );
  return `<svg class="fig" viewBox="0 0 400 230" role="img" aria-label="${f.chart}">
${levels.join('')}${days.join('')}
<path class="gap" d="M${at} ${y(high) + 5}V${y(low) - 5}"/>
<path class="line low" d="${line(GYONGYOS)}"/><path class="line high" d="${line(KEKESTETO)}"/>
<circle class="dot high" cx="${at}" cy="${y(high)}" r="4"/><circle class="dot low" cx="${at}" cy="${y(low)}" r="4"/>
<text class="name" x="${Number(at) - 7}" y="${y(high) - 6}" text-anchor="end">Kékestető ${f.number(high)}</text>
<text class="name" x="${Number(at) + 2}" y="${y(low) + 20}">Gyöngyös ${f.number(low)}</text>
</svg>`;
}

function mountain(f: Figures): string {
  return `<svg class="fig sketch" viewBox="0 0 400 250" role="img" aria-label="${f.mountain}">
<path class="warm" d="M0 0H400V150H0Z"/><path class="cold" d="M0 150H400V250H0Z"/>
<circle class="sun" cx="362" cy="34" r="13"/>
<path class="hill" d="M0 250V226C50 224 95 214 130 176C160 142 182 84 204 72C228 84 250 146 282 180C314 212 356 224 400 226V250Z"/>
<path class="lid" d="M0 150H154M253 150H400"/>
<path class="arrow" d="M44 62V104M39 98L44 105L49 98M84 62V104M79 98L84 105L89 98M106 190L88 206M97 205L87 207L89 197M292 194L310 210M301 209L311 211L309 201"/>
<text class="name" x="14" y="28">${f.sinking[0]}</text><text x="14" y="44">${f.sinking[1]}</text>
<text class="name" x="204" y="60" text-anchor="middle">${f.number(KEKESTETO[MARKED]!)}</text>
<text class="name" x="268" y="120">${f.warm[0]}</text><text x="268" y="136">${f.warm[1]}</text>
<text class="name" x="10" y="172">${f.pool[0]}</text><text x="10" y="188">${f.pool[1]}</text>
<text class="name" x="390" y="172" text-anchor="end">${f.number(GYONGYOS[MARKED]!)}</text><text x="390" y="188" text-anchor="end">${f.flow}</text>
</svg>`;
}

export const INVERSION: Article = {
  path: { hu: 'tudastar/inverzio', en: 'learn/temperature-inversion' },
  hu: {
    name: 'Inverzió és hidegpárna',
    title: 'Inverzió és hidegpárna: miért van a hegyen melegebb? | MeteoJoy',
    description:
      'Mi az az inverzió és a hidegpárna, hogyan alakul ki, és mire figyelj, ha ilyenkor mész ' +
      'túrázni? A Kékestetőn és Gyöngyösön mért adatokkal.',
    heading: 'Inverzió és hidegpárna: amikor a hegyen melegebb van, mint lent',
    main: `
<p>Inverzióról akkor beszélünk, ha fent melegebb van, mint lent. Derült, szélcsendes éjszakákon egész
évben kialakulhat, de télen a leggyakoribb, és olyankor napokig is eltarthat. A hideg levegő megül a
völgyekben és az alföldeken, a fölötte lévő melegebb levegő pedig lezárja, mint egy fedő. Ezt a lent
rekedt hideg levegőt hívják hidegpárnának vagy hideg légpárnának.</p>
<section>
<h2>Így volt ez december elején a Mátrában</h2>
<p>2026. december 3-án délután háromkor a Kékestetőn 1,6&nbsp;°C-ot mértek, a 850 méterrel lejjebb
fekvő Gyöngyösön −5,0&nbsp;°C-ot. Egyébként a Kékestetőn szokott hidegebb lenni, 2026-ban átlagosan
4,9 fokkal. Azon a héten viszont 64 órán keresztül végig ott volt melegebb.</p>
${chart(HU_FIGURES)}
<p class="note">Óránként mért hőmérséklet, °C, magyar idő szerint.</p>
<p>Lent közben borult volt az ég, fent sütött a nap: december 3-án délben a Kékestetőn hatszor annyi
napsugárzást mértek, mint Egerben.</p>
<p>2026 januárjában nagyjából minden negyedik órában melegebb volt a Kékestetőn, mint Gyöngyösön,
júniusban és júliusban csak minden ötvenedikben.</p>
</section>
<section>
<h2>Miért van általában hidegebb a hegyen?</h2>
<p>A nap elsősorban a talajt melegíti, a levegő pedig a talajtól melegszik fel. A meleg levegő
felszáll, és mivel odafent kisebb a nyomás, kitágul és lehűl. A száraz levegő 100 méterenként
nagyjából 1 fokot hűl, a felhőképződés viszont ezt lassítja. Ezért van a légkörben átlagosan csak
0,6–0,7 fokkal hidegebb 100 méterenként.</p>
</section>
<section>
<h2>Hogyan alakul ki az inverzió?</h2>
<p>Többféleképpen is kialakulhat. Télen legtöbbször az alábbi két ok áll mögötte, sokszor
egyszerre.</p>
${mountain(HU_FIGURES)}
<p class="note">Vázlat, nem méretarányos. A két hőmérséklet a december 3-i mérés.</p>
<p><strong>A talaj közelében lehűl a levegő.</strong> Éjszaka a talaj hőt sugároz ki, és ha nincs
felhő, gyorsan kihűl. Vele együtt hűl a fölötte lévő levegő is. A hideg levegő nehezebb, ezért
lefolyik a lejtőkön, és összegyűlik a völgyek, medencék alján.</p>
<p><strong>A magasban felmelegszik.</strong> Anticiklonban, vagyis magas légnyomás idején a levegő
nagy területen, lassan süllyed. Lejjebb nagyobb a nyomás, ez összenyomja a levegőt, és az
felmelegszik, ugyanúgy, mint a biciklipumpában. 100 méter süllyedés nagyjából 1 fokot jelent. A
völgyig viszont nem jut le, mert megáll a nehezebb, hideg levegő tetején. Az így felmelegedett levegő
nagyon száraz: december 3-án hajnali egykor a Kékestetőn 11% volt a relatív páratartalom, Gyöngyösön
95%.</p>
<p>A két réteg között éles lehet a határ. Ezen az éjszakán a Budapesten felengedett
meteorológiai ballon 550 méteres tengerszint feletti magasságban −9,1&nbsp;°C-ot mért, 300 méterrel
feljebb pedig már +0,3&nbsp;°C-ot.</p>
</section>
<section>
<h2>Miért tart néha napokig?</h2>
<p>A nehéz, hideg levegő van alul, a könnyebb, meleg felül, ezért maguktól nem keverednek össze.
Nyáron a nap délelőtt felmelegíti a talajt, és az inverzió hamar megszűnik. Télen ehhez gyenge a nap,
ráadásul a köd és az alacsony felhő a napfény jó részét vissza is veri. A felhőréteg teteje közben
tovább hűl, így a hideg akkor is megmarad, ha lent már napok óta borult az ég. A Kárpát-medencéből a
hegyek miatt kifolyni sem nagyon tud.</p>
</section>
<section>
<h2>Köd, zúzmara, szmog</h2>
<p>A hideg levegőben kevesebb vízgőz fér el. Ha a levegő eléggé lehűl, a pára egy része kicsapódik, és
köd vagy alacsony, szürke felhő lesz belőle. A ködcseppek fagyban is folyékonyak maradhatnak, és az
ágakhoz érve ráfagynak: így képződik a zúzmara. A füst és a kipufogógáz sem tud felszállni, ezért
ilyenkor a városokban és a völgyi falvakban is romlik a levegő minősége.</p>
</section>
<section>
<h2>Mitől szűnik meg?</h2>
<p>Többnyire a szél vagy egy hidegfront szünteti meg, mert átkeveri a levegőt. Tavasz felé már a nap
ereje is elég lehet. A melegfront először ronthat is a helyzeten, mert még melegebb levegőt hoz a
hideg fölé. Ha közben esik, és lent fagy, a cseppek a hideg levegőben fagypont alá hűlnek, de csak
akkor fagynak meg, amikor hozzáérnek valamihez. Ez az ónos eső.</p>
</section>
<section>
<h2>Tanácsok túrázóknak</h2>
<ul>
<li>Attól, hogy lent köd van, a csúcson még süthet a nap. Indulás előtt nézd meg a webkamerát.</li>
<li>Vigyél több réteg ruhát. Felfelé menet eleinte még hidegebb is lehet, mert sokszor a ködréteg
teteje alatt van a leghidegebb. December 3-án délután háromkor Gyöngyösön −5,0, a Bükkben, 748 méteren
−9,6, a Kékestetőn 1,6&nbsp;°C volt.</li>
<li>A gerincen fújhat a szél, ezért ott a hőmérőnél hidegebbnek érezheted az időt.</li>
<li>A ködös részen jeges, csúszós lehet az ösvény.</li>
<li>Visszafelé megint a hideg, ködös részen mész át. Úgy tervezz, hogy oda még világosban érj.</li>
</ul>
<p class="links"><a href="/hu/matra">Milyen idő lesz a Mátrában?</a> <a href="/hu/">Minden hegység
rangsora</a></p>
</section>`,
    source: `<p>Mérések: HungaroMet, Kékestető (1011 m) és Gyöngyös (159 m), valamint Eger és Szentlélek. A ballonos
mérés a <a href="https://weather.uwyo.edu/upperair/sounding.shtml">Wyomingi Egyetem</a> gyűjteményéből való (Budapest, 2026. december 3., 01 óra).
A jelenségről angolul:
<a href="https://weather.metoffice.gov.uk/learn-about/weather/types-of-weather/temperature/temperature-inversion">Met Office</a>,
<a href="https://avalanche.org/avalanche-encyclopedia/weather/temperature-inversion/">Avalanche.org</a>.</p>`,
  },
  en: {
    name: 'Temperature inversion',
    title: 'Temperature inversion: why it can be warmer on the summit | MeteoJoy',
    description:
      'What a temperature inversion is, how it forms, and what to expect on a hike during one. With ' +
      'measurements from a summit and a town in Hungary.',
    heading: 'Temperature inversion: when it is warmer on the summit than in the valley',
    main: `
<p>In a temperature inversion it is warmer higher up than down below. It can form on clear, calm nights
all year round, but it is most common in winter, when it can last for days. Cold air settles in the
valleys and lowlands, and the warmer air above closes it in like a lid. The trapped cold air is called
a cold pool.</p>
<section>
<h2>The Mátra mountains in early December</h2>
<p>At 3 pm on December 3, 2026, it was 1.6&nbsp;°C on Kékestető, the highest summit in Hungary, and
−5.0&nbsp;°C in Gyöngyös, a town 850 m below it. The summit is usually the colder of the two, by
4.9&nbsp;°C on average in 2026. That week, however, it was the warmer one for 64 hours in a row.</p>
${chart(EN_FIGURES)}
<p class="note">Temperature measured every hour, °C, local time.</p>
<p>The sky was overcast down below, while the sun was shining on the summit: at noon on December 3,
Kékestető received six times as much sunlight as the nearby town of Eger.</p>
<p>In January 2026 it was warmer on Kékestető than in Gyöngyös in about one hour out of four, in June
and July in only one out of fifty.</p>
</section>
<section>
<h2>Why is it usually colder on a mountain?</h2>
<p>The sun mostly heats the ground, and the ground heats the air. Warm air rises, and because the
pressure is lower higher up, it expands and cools. Dry air cools by about 1&nbsp;°C per 100 m, but
less while clouds are forming. This is why the air is on average only 0.6–0.7&nbsp;°C colder with
every 100 m.</p>
</section>
<section>
<h2>How does an inversion form?</h2>
<p>There are several ways. In winter one of these two is usually behind it, and often both.</p>
${mountain(EN_FIGURES)}
<p class="note">Sketch, not to scale. The two temperatures were measured on December 3.</p>
<p><strong>The air cools near the ground.</strong> At night the ground gives off heat, and without
clouds it cools down quickly, along with the air above it. Cold air is heavier, so it flows down the
slopes and collects at the bottom of valleys and basins.</p>
<p><strong>The air warms up higher above.</strong> In an anticyclone, an area of high pressure, the air
sinks slowly over a large region. The pressure is higher further down, so the air is compressed and
warms up, just like in a bicycle pump, by about 1&nbsp;°C for every 100 m. It does not get down to the
valley, because it stops on top of the heavier cold air. Air warmed this way is very dry: at 1 am on
December 3 the relative humidity was 11% on Kékestető and 95% in Gyöngyös.</p>
<p>The boundary between the two layers can be sharp. That night a weather balloon released in
Budapest measured −9.1&nbsp;°C at 550 m above sea level, and +0.3&nbsp;°C just 300 m higher.</p>
</section>
<section>
<h2>Why can it last for days?</h2>
<p>The heavy, cold air is at the bottom and the lighter, warm air is on top, so they do not mix by
themselves. In summer the sun warms the ground in the morning, and the inversion soon disappears. In
winter the sun is too weak for that, and fog and low clouds reflect much of its light. Meanwhile the
top of the cloud layer keeps cooling, so the cold stays even after days of overcast skies. In the
Carpathian Basin the surrounding mountains also keep the cold air from flowing out.</p>
</section>
<section>
<h2>Fog, rime and smog</h2>
<p>Cold air can hold less water vapour. When the air gets cold enough, some of the vapour condenses into
fog or low, grey clouds. Fog droplets can stay liquid even below freezing, and they freeze onto the
branches they touch: this is rime. Smoke and exhaust fumes cannot rise either, so the air gets worse in
towns and in the villages of the valleys.</p>
</section>
<section>
<h2>What ends it?</h2>
<p>Mostly wind or a cold front, because they mix the air. Towards spring the sun may be strong enough
too. A warm front can make things worse at first, as it brings even warmer air above the cold. If it
rains meanwhile and it is freezing down below, the drops cool below freezing point in the cold air, but
turn to ice only when they touch something. This is freezing rain.</p>
</section>
<section>
<h2>Tips for hikers</h2>
<ul>
<li>Even if there is fog in the valley, the sun may be shining on the summit. Check the webcam before
you set off.</li>
<li>Bring several layers. It can get even colder at first on the way up, because the coldest air is often
just below the top of the fog. At 3 pm on December 3 it was −5.0&nbsp;°C in Gyöngyös, −9.6&nbsp;°C at
748 m in the Bükk mountains, and 1.6&nbsp;°C on Kékestető.</li>
<li>It can be windy on the ridge, so it may feel colder there than the thermometer says.</li>
<li>The trail can be icy and slippery in the fog.</li>
<li>On the way back you walk through the cold, foggy part again. Plan to get there in daylight.</li>
</ul>
<p class="links"><a href="/en/matra">Weather in the Mátra</a> <a href="/en/">All ranges, ranked</a></p>
</section>`,
    source: `<p>Measurements: HungaroMet, Kékestető (1011 m) and Gyöngyös (159 m), also Eger and Szentlélek. The
balloon measurement is from the collection of the <a href="https://weather.uwyo.edu/upperair/sounding.shtml">University of Wyoming</a> (Budapest,
December 3, 2026, 1 am). More about inversions:
<a href="https://weather.metoffice.gov.uk/learn-about/weather/types-of-weather/temperature/temperature-inversion">Met Office</a>,
<a href="https://avalanche.org/avalanche-encyclopedia/weather/temperature-inversion/">Avalanche.org</a>.</p>`,
  },
};
