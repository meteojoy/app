/**
 * Tudásbázis: az ónos eső (`/hu/tudastar/onos-eso`, `/en/learn/freezing-rain`). Rögzített szöveg. A
 * számok forrása: a HungaroMet óránkénti mérései (Pestszentlőrinc, Nagy-Hideg-hegy), a ferihegyi
 * METAR-ok (2015–2026: 96 nap ónos esővel vagy szitálással, ebből 51 ónos esővel, 49 januárban) és a
 * budapesti ballonos mérés. Az index az ónos időszakok többségét nem jelzi előre, ezért a szöveg nem
 * állíthatja az ellenkezőjét.
 */
import type { Article } from './learn';

/** Budapest, 2014. december 1. 12 UTC: magasság a tengerszint felett (m) és hőmérséklet (°C). */
// prettier-ignore
export const SOUNDING: readonly (readonly [number, number])[] = [
  [139, 0.2], [425, -1.5], [433, -1.3], [534, 0.7], [645, 3], [758, 2.8], [1235, 1.6], [1310, 1.4],
  [1442, 4], [1490, 4.6], [1558, 4.8], [1655, 4.4], [1933, 3.1], [2107, 2.3], [2455, 0.8], [2531, 0.4],
  [2786, -0.7], [3011, -0.9], [3434, -3.7],
];

/** Ahol a hőmérséklet átlépi a 0 fokot, m: a hideg réteg alja és teteje, a meleg réteg teteje. */
export const FREEZING_LEVELS = SOUNDING.slice(1).flatMap(([height, t], i) => {
  const [below, tBelow] = SOUNDING[i]!;
  return t * tBelow < 0 ? [Math.round(below + ((height - below) * tBelow) / (tBelow - t))] : [];
});

interface Labels {
  chart: string;
  point: string;
  snow: [string, string];
  rain: [string, string];
  drops: string;
}

const HU_LABELS: Labels = {
  chart:
    'Hőmérséklet a magassággal Budapest fölött, 2014. december 1-jén délben. A talajnál 0,2 fok, 425 ' +
    'méteren mínusz 1,5, 1558 méteren plusz 4,8 fok, 2600 méter fölött újra fagy. Fent hó hullik, a ' +
    'meleg rétegben elolvad, az alsó hideg rétegben a cseppek fagypont alá hűlnek.',
  point: ',',
  snow: ['Hó', 'fagyos levegőben'],
  rain: ['Eső', 'a meleg rétegben elolvad a hó'],
  drops: 'Fagypont alá hűlt cseppek',
};
const EN_LABELS: Labels = {
  chart:
    'Temperature by height above Budapest at noon on December 1, 2014. It is 0.2 degrees at the ground, ' +
    'minus 1.5 at 425 metres and plus 4.8 at 1558 metres, and it is freezing again above 2600 metres. ' +
    'Snow falls at the top, melts in the warm layer, and the drops cool below freezing in the cold layer ' +
    'near the ground.',
  point: '.',
  snow: ['Snow', 'in freezing air'],
  rain: ['Rain', 'snow melts in the warm layer'],
  drops: 'Drops colder than 0 °C',
};

/** A ballonos mérés görbéje; mellette, mi történik a csapadékkal az egyes rétegekben. */
function chart(l: Labels): string {
  const [left, right, top, bottom, text] = [50, 200, 12, 262, 230];
  const [ground, highest] = [SOUNDING[0]![0], SOUNDING.at(-1)![0]];
  const round = (value: number) => Number(value.toFixed(1));
  const x = (t: number) => round(left + ((right - left) * (t + 5)) / 11);
  const y = (height: number) =>
    round(bottom - ((bottom - top) * (height - ground)) / (highest - ground));
  const [low, middle, high] = FREEZING_LEVELS as [number, number, number];
  const band = (css: string, from: number, to: number) =>
    `<path class="${css}" d="M${left} ${y(to)}H400V${y(from)}H${left}Z"/>`;
  const label = (height: number, [name, note]: [string, string]) =>
    `<text class="name" x="${text}" y="${y(height)}">${name}</text>` +
    `<text class="on" x="${text}" y="${y(height) + 16}">${note}</text>`;
  const heights = [1000, 2000, 3000].map(
    (h) =>
      `<path class="grid" d="M${left} ${y(h)}H${right}"/>` +
      `<text x="${left - 5}" y="${y(h) + 4}" text-anchor="end">${h} m</text>`,
  );
  const degrees = ['−4', '0', '+4'].map(
    (t, i) => `<text x="${x(4 * i - 4)}" y="${bottom + 17}" text-anchor="middle">${t}°</text>`,
  );
  return `<svg class="fig" viewBox="0 0 400 290" role="img" aria-label="${l.chart}">
${band('cold', high, highest)}${band('warm', middle, high)}${band('cold', low, middle)}${band('warm', ground, low)}
${heights.join('')}${degrees.join('')}
<path class="zero" d="M${x(0)} ${top}V${bottom}"/><path class="soil" d="M${left} ${bottom}H400"/>
<path class="line temp" d="M${SOUNDING.map(([h, t]) => `${x(t)} ${y(h)}`).join('L')}"/>
<circle class="dot high" cx="${x(4.8)}" cy="${y(1558)}" r="4"/><circle class="dot low" cx="${x(-1.5)}" cy="${y(425)}" r="4"/>
<text class="name" x="${x(4.8) + 8}" y="${y(1558) + 4}">+4${l.point}8°</text>
<text class="name" x="${x(-1.5) - 8}" y="${y(425) + 4}" text-anchor="end">−1${l.point}5°</text>
${label(3040, l.snow)}${label(2050, l.rain)}
<text class="name" x="${text}" y="${y((low + middle) / 2) + 4}">${l.drops}</text>
</svg>`;
}

const SOUNDINGS = 'https://weather.uwyo.edu/upperair/sounding.shtml';
const AIRPORTS = 'https://mesonet.agron.iastate.edu/request/download.phtml?network=HU__ASOS';
const WARNINGS = 'https://www.met.hu/idojaras/veszelyjelzes/';
const STUDY = 'https://www.met.hu/doc/ismeret-tar/Szelsoseges_idojarasi_helyzetek.pdf';
const FORESTS =
  'https://erdorezervatum.hu/sites/default/files/CSEPANYI_esmtsai_2017_A_2014_decemberi_jegkar_okai_es_kovetkezmenyei_a_Pilisi_Parkerdo_altal_kezelt_erdoallomanyokra.pdf';

export const FREEZING_RAIN: Article = {
  path: { hu: 'tudastar/onos-eso', en: 'learn/freezing-rain' },
  hu: {
    name: 'Ónos eső',
    title: 'Ónos eső: hogyan alakul ki, és miért veszélyes? | MeteoJoy',
    description:
      'Mi az ónos eső, hogyan alakul ki, miben más, mint a fagyott eső és az ónos szitálás, és mit ' +
      'tegyél, ha túrán kap el? A 2014-es nagy jegesedés méréseivel.',
    heading: 'Ónos eső: hogyan alakul ki, és miért fagy rá mindenre?',
    main: `
<p>Az ónos eső folyékonyan hullik, de ráfagy mindenre, amihez hozzáér. Többnyire akkor alakul ki, amikor
a talaj közelében fagy, néhány száz méterrel feljebb viszont fagypont fölött van a hőmérséklet. Az
esőcseppek az alsó, hideg rétegben fagypont alá hűlnek, de csak akkor fagynak meg, amikor útnak, ágnak
vagy kabátnak ütköznek. Már néhány tized milliméter is tükörjéggé fagyhat az úton.</p>
<section>
<h2>Amikor eljegesedett a Börzsöny és a Pilis</h2>
<p>2014. december 1-jén Budapest sík részén, Pestszentlőrincen 0,1 és 0,8&nbsp;°C között volt a
hőmérséklet, a közeli Ferihegyen hol sima, hol ónos eső esett. A Börzsönyben, a Nagy-Hideg-hegyen egész
nap fagypont alatt maradt a hőmérséklet (−2,1 és −0,8&nbsp;°C között), és 26&nbsp;mm csapadék hullott.</p>
<p>Összesen nagyjából 40 ezer hektár erdő károsodott, főleg 400 méter fölött, a Pilisi Parkerdő
területén több mint 9 ezer hektár súlyosan. Az alacsonyabb Gödöllői-dombságban nagyfeszültségű oszlopok
roskadtak össze a jég súlya alatt. A HungaroMet tanulmánya szerint az elmúlt száz évben valószínűleg ez
volt a legpusztítóbb ilyen eset.</p>
</section>
<section>
<h2>Hogyan lesz a hóból ónos eső?</h2>
<p>Télen a csapadék a magasban többnyire hóként indul. Ha esés közben meleg rétegbe ér, elolvad, és eső
lesz belőle. Ha lejjebb megint fagyos levegőbe kerül, a csepp fagypont alá hűl, de nem fagy meg rögtön.
A fagyáshoz egy apró szemcse is kell, amelyen megindul a jégképződés, ilyen pedig enyhe fagyban ritkán
akad a cseppben.</p>
<p>Az ilyen cseppet túlhűltnek nevezik. Amikor nekiütközik valaminek, szétterül és ráfagy. Ezért vonja be
sima, átlátszó jég az utat és az ágakat.</p>
${chart(HU_LABELS)}
<p class="note">A levegő hőmérséklete Budapest fölött, 2014. december 1-jén délben, ballonos mérés
szerint. Magasság a tengerszint felett.</p>
<p>A ballon 425 méteres magasságban −1,5&nbsp;°C-ot mért, 220 méterrel feljebb már +3,0&nbsp;°C-ot. A
talajnál 0,2 fok volt, de a cseppek a fölötte lévő fagyos rétegben túlhűltek, ezért a hideg tárgyakra a
városban is ráfagyhattak. Észak felé vastagabb volt a hideg réteg: a 854 méteres Nagy-Hideg-hegyen akkor
is fagyott, amikor Budapest fölött ugyanebben a magasságban már 2-3 fok volt.</p>
<p>Hosszabb fagy után a sima eső is jéggé fagyhat a kihűlt talajon, akkor is, ha a levegő már nem
fagyos.</p>
</section>
<section>
<h2>Hó, eső vagy fagyott eső?</h2>
<p>Azon múlik, hol és milyen vastag a meleg és a hideg réteg.</p>
<ul>
<li>Ha végig fagyos a levegő, hó esik.</li>
<li>Ha a meleg a talajig leér, sima eső esik.</li>
<li>Ha a talaj fölött marad egy vékony hideg réteg, ónos eső esik.</li>
<li>Ha ez a hideg réteg vastag és elég hideg, a cseppek már a levegőben megfagynak, és apró jégszemek
kopognak a kabátodon. Ez a fagyott eső.</li>
</ul>
<p>2014. december 1-jén háromféle csapadék is hullott egyszerre: nyugaton és a síkvidéken jórészt sima
eső, a középső országrész magasabb részein ónos eső, északkeleten fagyott eső. Néhány száz méter vagy
egy-két fok is eldöntheti, melyik hullik, ezért nehéz pontosan előre jelezni.</p>
</section>
<section>
<h2>Honnan jön a meleg levegő a hideg fölé?</h2>
<p>Legtöbbször melegfronttal érkezik. A meleg levegő könnyebb, ezért felsiklik a hideg fölé, és nem
szorítja ki azonnal. Ónos esőre különösen akkor számíthatsz, ha előtte napokig <a
href="/hu/tudastar/inverzio">hidegpárna</a> ült a medencében. 2014 decemberében a magasban dél felől
enyhe, nedves levegő érkezett, a talaj közelében pedig kelet felől fagyos.</p>
</section>
<section>
<h2>Ónos szitálás</h2>
<p>Az ónos szitáláshoz nem kell meleg réteg. A hidegpárna alacsony felhőiben a cseppek néhány fokkal
fagypont alatt is folyékonyak maradnak. Ha elég nagyra nőnek, finom szitálásként hullanak ki, és
ugyanolyan jeget hagynak maguk után. 2026. december 3-án délben a Kékestetőn sütött a nap, Ferihegyen
pedig egy órakor szemcsés hóval kevert ónos szitálást észleltek.</p>
</section>
<section>
<h2>Milyen gyakori?</h2>
<p>Ferihegyen 2015 és 2026 között évente átlagosan 8 napon jegyeztek fel ónos esőt vagy ónos szitálást,
a felét januárban. Ónos eső ezek közül csak 4 napon esett. A repülőtér síkságon van, a hegyekre ebből
nem lehet következtetni.</p>
</section>
<section>
<h2>Tanácsok túrázóknak</h2>
<ul>
<li>Indulás előtt nézd meg a HungaroMet <a href="${WARNINGS}">veszélyjelzését</a>. Ha ónos eső várható,
halaszd el a túrát: az út odafelé és hazafelé is veszélyes.</li>
<li>Egyetlen hőmérsékletből ne indulj ki. Lehet, hogy a városban és a csúcson is plusz fokok vannak, a
kettő között viszont jeges az ösvény.</li>
<li>Ha útközben ered el, fordulj vissza, amíg vékony a jég. A legkevésbé meredek úton menj, lassan, a
legközelebbi házig vagy fedett helyig. Ha nem tudsz biztonságosan továbbmenni, hívd a 112-t.</li>
<li>Az erdőben ne várd ki a végét. A jég súlya alatt ágak törhetnek le, és egész fák dőlhetnek ki, akár
napokkal később is. A leszakadt vezetéket messziről kerüld el.</li>
<li>Legyen nálad csúszásgátló, vízálló kabát és száraz váltóruha, mert az ónos eső átáztat.</li>
</ul>
<p>A túrázás index nem veszélyjelzés, az ónos esőt sokszor nem látja előre.</p>
<p class="links"><a href="/hu/borzsony">Milyen idő lesz a Börzsönyben?</a> <a href="/hu/">Minden hegység
rangsora</a></p>
</section>`,
    source: `<p>Mérések: HungaroMet, Budapest-Pestszentlőrinc (138 m), Nagy-Hideg-hegy (854 m) és Kékestető. A repülőtéri
észlelések az <a href="${AIRPORTS}">Iowai Állami Egyetem</a>, a ballonos mérés a <a
href="${SOUNDINGS}">Wyomingi Egyetem</a> gyűjteményéből valók. A 2014-es esetről: <a href="${STUDY}">HungaroMet</a>,
<a href="${FORESTS}">Csépányi és munkatársai, 2017</a>.</p>`,
  },
  en: {
    name: 'Freezing rain',
    title: 'Freezing rain: how it forms and why it is dangerous | MeteoJoy',
    description:
      'What freezing rain is, how it forms, how it differs from ice pellets and freezing drizzle, and ' +
      'what to do if it catches you on a hike. With measurements from the 2014 ice storm in Hungary.',
    heading: 'Freezing rain: how it forms, and why it freezes onto everything',
    main: `
<p>Freezing rain falls as a liquid but freezes onto everything it touches. It mostly forms when it is
freezing near the ground, while a few hundred metres higher the temperature is above zero. The raindrops
cool below freezing point in the cold layer at the bottom, but turn to ice only when they hit a road, a
branch or your jacket. Even a few tenths of a millimetre can turn a road into a sheet of ice.</p>
<section>
<h2>The ice storm of 2014 in Hungary</h2>
<p>On December 1, 2014, the temperature was between 0.1 and 0.8&nbsp;°C in Pestszentlőrinc, in the flat
part of Budapest, and the airport nearby had plain rain at times and freezing rain at others. On
Nagy-Hideg-hegy, a summit in the Börzsöny mountains, it stayed below freezing all day (between −2.1 and
−0.8&nbsp;°C), with 26&nbsp;mm of precipitation.</p>
<p>About 40,000 hectares of forest were damaged in all, mainly above 400 m, and more than 9,000 hectares
severely in the forests of the Pilis Park alone. In the lower Gödöllő Hills, high-voltage pylons
collapsed under the weight of the ice. According to a study by HungaroMet, the Hungarian weather service,
it was probably the most destructive event of its kind in a hundred years.</p>
</section>
<section>
<h2>How does snow turn into freezing rain?</h2>
<p>In winter, precipitation mostly starts as snow high up. If it falls into a warm layer, it melts and
becomes rain. If the air is freezing again further down, the drop cools below freezing point but does not
turn to ice at once. For that it also needs a tiny particle on which ice can start to form, and in light
frost few drops contain one.</p>
<p>Such a drop is called supercooled. When it hits something, it spreads out and freezes. This is why
roads and branches get a coat of smooth, clear ice.</p>
${chart(EN_LABELS)}
<p class="note">Air temperature above Budapest at noon on December 1, 2014, measured by a weather balloon.
Heights are above sea level.</p>
<p>The balloon measured −1.5&nbsp;°C at 425 m, and +3.0&nbsp;°C just 220 m higher. It was 0.2&nbsp;°C at
the ground, but the drops had been supercooled in the freezing layer above, so they could freeze onto cold
objects in the city too. The cold layer was thicker to the north: on Nagy-Hideg-hegy, at 854 m, it was
still freezing when it was already 2–3&nbsp;°C at the same height above Budapest.</p>
<p>After a longer cold spell, plain rain can also turn to ice on the cold ground, even if the air is no
longer freezing.</p>
</section>
<section>
<h2>Snow, rain or ice pellets?</h2>
<p>It depends on where the warm and the cold layers are, and how thick they are.</p>
<ul>
<li>If the air is freezing all the way down, it snows.</li>
<li>If the warm air reaches the ground, it rains.</li>
<li>If a thin cold layer remains above the ground, there is freezing rain.</li>
<li>If this cold layer is thick and cold enough, the drops freeze while still in the air, and small grains
of ice bounce off your jacket. These are ice pellets.</li>
</ul>
<p>On December 1, 2014, Hungary had three kinds at the same time: mostly plain rain in the west and in the
lowlands, freezing rain on the higher ground of the central regions, and ice pellets in the northeast. A
few hundred metres or a degree or two can decide which one falls, so it is hard to forecast precisely.</p>
</section>
<section>
<h2>How does warm air get above the cold?</h2>
<p>It mostly arrives with a warm front. Warm air is lighter, so it slides up over the cold air instead of
pushing it out at once. Freezing rain is especially likely after a <a
href="/en/learn/temperature-inversion">cold pool</a> has been sitting in the basin for days. In December
2014, mild and moist air came from the south higher up, and freezing air from the east near the
ground.</p>
</section>
<section>
<h2>Freezing drizzle</h2>
<p>Freezing drizzle does not need a warm layer. In the low clouds of a cold pool, the droplets stay liquid
even a few degrees below freezing. When they grow large enough, they fall as fine drizzle and leave the
same kind of ice behind. At noon on December 3, 2026, the sun was shining on Kékestető, the highest summit
in Hungary, while Budapest Airport reported freezing drizzle mixed with snow grains at 13:00.</p>
</section>
<section>
<h2>How often does it happen?</h2>
<p>Between 2015 and 2026, freezing rain or freezing drizzle was reported at Budapest Airport on 8 days a
year on average, half of them in January. Only 4 of these days had freezing rain. The airport lies on a
plain, so this says little about the mountains.</p>
</section>
<section>
<h2>Tips for hikers</h2>
<ul>
<li>Check the official weather warnings before you set off; in Hungary they are issued by <a
href="${WARNINGS}">HungaroMet</a>. If freezing rain is expected, postpone the hike: the drive there and
back is dangerous too.</li>
<li>Do not rely on a single temperature. It may be above zero both in the city and on the summit, while
the trail in between is icy.</li>
<li>If it starts while you are out, turn back while the ice is still thin. Take the least steep way,
slowly, to the nearest house or shelter. If you cannot go on safely, call 112.</li>
<li>Do not wait for it to end in the forest. Branches can break off and whole trees can fall under the
weight of the ice, even days later. Keep well away from fallen power lines.</li>
<li>Carry microspikes, a waterproof jacket and dry spare clothes, because freezing rain soaks you.</li>
</ul>
<p>The hiking index is not a warning: it often misses freezing rain.</p>
<p class="links"><a href="/en/borzsony">Weather in the Börzsöny</a> <a href="/en/">All ranges, ranked</a></p>
</section>`,
    source: `<p>Measurements: HungaroMet, Budapest-Pestszentlőrinc (138 m), Nagy-Hideg-hegy (854 m) and Kékestető. The
airport reports are from the collection of <a href="${AIRPORTS}">Iowa State University</a>, the balloon
measurement from that of the <a href="${SOUNDINGS}">University of Wyoming</a>. About the 2014 event, in
Hungarian: <a href="${STUDY}">HungaroMet</a>, <a href="${FORESTS}">Csépányi et al., 2017</a>.</p>`,
  },
};
