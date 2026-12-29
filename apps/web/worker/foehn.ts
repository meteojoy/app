/**
 * Tudásbázis: a főn és a bóra (`/hu/tudastar/fon-es-bora`, `/en/learn/foehn-and-bora`). Rögzített
 * szöveg. A számok forrása: a GeoSphere Austria órás és tízperces mérései (Innsbruck, Lienz,
 * Patscherkofel), a horvát repülőterek METAR-jai és a HungaroMet óránkénti mérései. Az ösküi két
 * lökés a HungaroMet napijelentésében is az aznapi országos legnagyobb. Az északi és a déli szél
 * összevetése: 2026 azon órái, amikor Öskün vagy Pápán legalább 40 km/h-s volt a lökés, és mindkét
 * helyen abból az irányból fújt (300–30°: 1336 óra, 92%-ukban Öskün volt erősebb; 135–225°: 81 óra,
 * 79%-ukban Pápán).
 */
import { signed, twoLines } from './figures';
import type { Article } from './learn';

/** Óránként mért hőmérséklet, °C, 2026. december 18. 0 órától 19. 6 óráig, helyi idő szerint. */
// prettier-ignore
export const INNSBRUCK = [2.6, 2.9, 2.8, 2.8, 2.8, 2.4, 2.2, 2.1, 2, 2.4, 9.1, 12.2, 13.4, 14.1, 13.5, 12.9, 11.9, 10.9, 11.1, 11, 11.1, 10.7, 9.9, 9, 7.3, 9, 4.2, 3, 2.3, 1.9, 1.8];
// prettier-ignore
export const LIENZ = [-1.6, -0.3, -0.2, -0.1, -0.5, 0, -0.3, -0.1, 0.3, 0.7, 1.2, 1.7, 2.1, 2.6, 2.6, 2.7, 2.6, 2.2, 2.1, 2.1, 2, 1.8, 2, 1.7, 1.4, 1.4, 1.4, 1.3, 1.1, 1, 1.1];
/** Az ábrán megjelölt óra: 13 óra; ekkor a Patscherkofelen −2,6 °C volt. */
export const MARKED = 13;
export const PATSCHERKOFEL = -2.6;

interface Figures {
  chart: string;
  hour: (hour: number) => string;
  point: string;
  ridge: string;
  summit: string;
  sinking: [string, string];
  rain: string;
}

const HU_FIGURES: Figures = {
  chart:
    'Hőmérséklet december 18-án. Innsbruckban reggel 9-kor 2,4 fok van, 10-kor 9,1, 13 órakor pedig ' +
    '14,1. A főn éjfél utánig tart, hajnalra megint 2 fok körül van. Lienzben egész nap mínusz 1,6 és ' +
    'plusz 2,7 fok között marad.',
  hour: (hour) => `${hour} óra`,
  point: ',',
  ridge:
    'Hegység keresztmetszete főn idején. A bal oldalán hideg levegő, felhő és eső. A gerinc magasságában ' +
    'átáramló levegő a jobb oldalon leereszkedik a völgybe, és közben felmelegszik.',
  summit: 'A gerinc magasságában',
  sinking: ['Melegszik', '100 m: +1 fok'],
  rain: 'hideg, esős idő',
};
const EN_FIGURES: Figures = {
  chart:
    'Temperature on December 18. In Innsbruck it is 2.4 degrees at 09:00, 9.1 at 10:00 and 14.1 at ' +
    '13:00. The foehn lasts until after midnight, and by dawn it is about 2 degrees again. In Lienz it ' +
    'stays between minus 1.6 and plus 2.7 degrees all day.',
  hour: (hour) => `${String(hour).padStart(2, '0')}:00`,
  point: '.',
  ridge:
    'Cross-section of a mountain range during foehn. Cold air, clouds and rain on the left. The air ' +
    'crossing at the height of the ridge sinks into the valley on the right and warms on the way.',
  summit: 'At the height of the ridge',
  sinking: ['Warming', '100 m: +1 °C'],
  rain: 'cold and rainy',
};

const chart = (f: Figures) =>
  twoLines({
    label: f.chart,
    high: { name: 'Innsbruck', values: INNSBRUCK },
    low: { name: 'Lienz', values: LIENZ },
    marked: MARKED,
    range: [-4, 16],
    levels: [16, 12, 8, 4, 0, -4],
    ticks: [0, 6, 12, 18, 24, 30].map((h) => [h, h, h % 30 ? f.hour(h % 24) : '']),
    number: (value) => signed(value, f.point),
  });

function ridge(f: Figures): string {
  const degrees = (value: number) => signed(value, f.point);
  return `<svg class="fig sketch" viewBox="0 0 400 250" role="img" aria-label="${f.ridge}">
<path class="cold" d="M0 128H190V250H0Z"/><path class="warm" d="M190 96H400V250H190Z"/>
<path class="cloud" d="M26 132C26 112 52 106 70 112C78 92 110 88 126 96C140 78 176 76 194 86C208 92 212 104 204 112L150 132Z"/>
<path class="gap" d="M48 140V172M68 140V180M88 140V174M108 140V168"/>
<path class="hill" d="M0 250V232C40 230 80 222 110 190C140 156 160 112 186 100C200 94 214 98 226 114C250 148 270 196 306 220C336 234 370 236 400 236V250Z"/>
<path class="arrow" d="M10 64C90 58 150 58 192 70C228 82 246 120 270 168M260 160L270 169L272 156M10 46C90 40 156 40 204 52C252 66 280 108 300 146M290 139L300 147L302 134"/>
<text class="name" x="200" y="16" text-anchor="middle">${f.summit}: ${degrees(PATSCHERKOFEL)}</text>
<text class="name" x="394" y="104" text-anchor="end">${f.sinking[0]}</text><text x="394" y="120" text-anchor="end">${f.sinking[1]}</text>
<text class="name" x="8" y="204">Lienz ${degrees(LIENZ[MARKED]!)}</text><text x="8" y="220">${f.rain}</text>
<text class="name" x="394" y="204" text-anchor="end">Innsbruck ${degrees(INNSBRUCK[MARKED]!)}</text>
</svg>`;
}

const GEOSPHERE = 'https://data.hub.geosphere.at/dataset/klima-v2-1h';
const AIRPORTS = 'https://mesonet.agron.iastate.edu/request/download.phtml?network=HR__ASOS';
const WARNINGS = 'https://meteoalarm.org';
const FOEHN_STUDY = 'https://doi.org/10.1127/metz/2015/0647';
const FOEHN_REVISITED = 'https://eprints.whiterose.ac.uk/99697/';
const FOEHN_INTERVIEW =
  'https://www.tt.com/artikel/15150961/im-winter-plagt-der-foehn-mehr-in-den-bergen-als-im-tal';
const BORA_CASE = 'https://hrcak.srce.hr/file/103790';
const BORA_SEASON = 'https://hrcak.srce.hr/file/103281';
const BAKONY_STUDY = 'https://real.mtak.hu/195933/';

export const FOEHN: Article = {
  path: { hu: 'tudastar/fon-es-bora', en: 'learn/foehn-and-bora' },
  hu: {
    name: 'Főn és bóra',
    title: 'Főn és bóra: miért meleg az egyik, és hideg a másik? | MeteoJoy',
    description:
      'Mi a főn és mi a bóra, hogyan alakulnak ki, és mire figyelj túrán, ha ilyen szél jön? ' +
      'Innsbrucki, horvát és bakonyi mérésekkel.',
    heading: 'Főn és bóra: miért meleg az egyik szél, és miért hideg a másik?',
    main: `
<p>A főn és a bóra is átkel egy hegységen, majd a túloldalon lezúdul a völgybe vagy a partra. Ereszkedés
közben mindkettő melegszik. A főn mégis meleg szél, a bóra pedig hideg, mert a bóra levegője olyan
hidegen indul, hogy hiába melegszik útközben, a parton még mindig hideg. Mindkettő percek alatt viharossá erősödhet.</p>
<section>
<h2>Tíz perc alatt 5 fok: főn Innsbruckban</h2>
<p>2026. december 18-án reggel 2 fok volt Innsbruckban. Délelőtt tíz óra körül megérkezett a főn, és tíz
perc alatt 3,9-ről 9,1&nbsp;°C-ra ugrott a hőmérséklet. Délután egykor már 14,1&nbsp;°C volt. Lienzben,
amely az Alpok déli oldalán, hasonló magasságban fekszik, ugyanekkor 2,6&nbsp;°C-ot mértek, és reggeltől
estig gyengén esett.</p>
${chart(HU_FIGURES)}
<p class="note">Óránként mért hőmérséklet, °C, 2026. december 18-án és 19-én hajnalban.</p>
<p>Éjfél után a főn leállt, és negyven perc alatt 5 fokkal hidegebb lett.</p>
</section>
<section>
<h2>Miért melegszik az ereszkedő levegő?</h2>
<p>Lejjebb nagyobb a légnyomás, ezért az ereszkedő levegő összenyomódik, és 100 méterenként nagyjából 1
fokot melegszik. December 18-án délután egykor az Innsbruck fölötti Patscherkofelen, 2251 méteren
−2,6&nbsp;°C volt. A város majdnem 1700 méterrel lejjebb van, ezért a csúcs magasságából érkező levegő
16–17 fokot melegszik, mire leér. Ez 14 fok körüli hőmérsékletet jelent, és valóban ennyit mértek.</p>
<p>A főn száraz is. Nagyjából ugyanannyi vízgőz van benne, mint fent a hegyen, de a melegebb levegőben jóval több
is elférne: a hegyen 95%, a városban 40% volt a relatív páratartalom.</p>
${ridge(HU_FIGURES)}
<p class="note">Vázlat, nem méretarányos. A hőmérsékleteket december 18-án délután egykor mérték.</p>
<p>Gyakran olvasni, hogy a főn azért meleg, mert a túloldalon eső hullik belőle. Amikor a vízgőz
kicsapódik, tényleg hő szabadul fel, és ez a svájci völgyekben hozzá is járulhat a meleghez. A legtöbbet
azonban ott is az ereszkedés számít. Az osztrák völgyekbe a levegő többnyire eleve magasról, a gerinc
közeléből érkezik, a hideg, párás levegő pedig a déli oldalon marad.</p>
</section>
<section>
<h2>Miért ilyen erős, és miért jön hirtelen?</h2>
<p>A levegőt a hegység két oldala közötti nyomáskülönbség hajtja át a gerincen. A gerinc fölött sokszor
melegebb levegő fekszik, ezért az áramlás nem tud felfelé kitérni. Elvékonyodik, felgyorsul, és úgy zúdul
le a lejtőn, mint a gáton átbukó víz. Ezért a szél sokszor nem a gerincen, hanem a lejtőn a legerősebb.
Lejjebb örvényekre bomlik, ettől olyan lökéses.</p>
<p>Télen a völgyben gyakran <a href="/hu/tudastar/inverzio">hidegpárna</a> ül, és a főn eleinte csak
fölötte fúj. Amikor végül elsodorja, percek alatt megjön a meleg. Az innsbrucki völgyben ezért télen
ritkább a főn, mint tavasszal és ősszel, de olyankor nagyobbat ugrik a hőmérséklet.</p>
</section>
<section>
<h2>Miért hideg a bóra?</h2>
<p>A bóra, horvátul bura, az Adria keleti partján fúj, a szárazföld felől. A Dinári-hegység mögött
összegyűlik a hideg levegő, majd a hágókon és a gerincen át a tengerre zúdul. Ez is melegszik, csak nem
eleget, mert hidegebben indul, és kevesebbet ereszkedik. Ha például egy 700 méteres hágón 0 fok van, a
partra 7 fokos levegő érkezik. Ott viszont előtte akár 15 fok is lehetett.</p>
<p>Hasonló történt 2026. november 13-án. A pulai repülőtéren délelőtt fél 12-kor még 15 fok volt.
Délután háromkor, 67&nbsp;km/h-s lökések mellett már csak 9, este hatkor pedig 7, és a lökések elérték a
76&nbsp;km/h-t. A lehűlésben az eső is közrejátszott. Zágrábban délután négykor alig fújt a szél.</p>
<p>A bóra ennél sokkal erősebb is lehet. 1982 áprilisában Senjben 138 órán át fújt, a Krkre vezető hídon
pedig 158&nbsp;km/h-s lökést mértek. Senjben 1957 és 1986 között januárban átlagosan hét napból egyen fújt viharos bóra,
júniusban szinte soha. Derült időben is feltámadhat.</p>
</section>
<section>
<h2>A Bakony bórája</h2>
<p>Nálunk is van ilyen szél, a balatoni halászok bakonyi főszélnek hívták. 2026. február 15-én Öskün, a
Bakony délkeleti lábánál 136&nbsp;km/h-s lökést mértek, aznap ez volt az ország legerősebb széllökése.
Pápán, a hegység északi oldalán 78&nbsp;km/h volt a legnagyobb. Öskü különösen szeles hely:
Szentkirályszabadján, amely szintén a Bakony déli oldalán van, aznap szintén csak 78&nbsp;km/h-t mértek.
November 13-án, néhány órával az adriai bóra előtt megint Öskün volt az ország legerősebb lökése,
118&nbsp;km/h.</p>
<p>2026-ban, amikor északról fújt, tízből kilencszer Öskün voltak erősebbek a lökések, amikor délről,
akkor többnyire Pápán. Vagyis rendszerint a hegység túlsó, szél alatti oldalán fújt erősebben. Ez arra
utal, hogy a Bakony erősíti fel a szelet. A HungaroMet kutatói
szerint a hegység a Balatonnál akár 30–40&nbsp;km/h-val is megnövelheti a széllökéseket.</p>
<p>A Kárpátokban is fúj hasonló szél: a Magas-Tátrában a halny, a Keleti-Kárpátokban a nemere.</p>
</section>
<section>
<h2>Tanácsok túrázóknak</h2>
<ul>
<li>Erős főnben ne menj fel a gerincre, akkor sem, ha a völgyben meleg és nyugodt az idő. December 18-án, amikor Innsbruckban 14 fok volt, a
Patscherkofelen 120&nbsp;km/h fölötti lökések voltak.</li>
<li>Figyeld az eget. A gerincen ülő felhőpad és a lencse alakú felhők azt jelzik, hogy fent erős a
szél.</li>
<li>A főn sokszor hidegfront előtt fúj. Amikor leáll, hamar jöhet a lehűlés, az eső vagy
a hó, ezért jóval a front várható ideje előtt érj le.</li>
<li>Télen olvasd el a lavinajelentést is. A szél a szélárnyékos lejtőkre hordja a havat, a hirtelen meleg
pedig meggyengítheti a hótakarót.</li>
<li>Ha erős bórát jeleznek, ne menj fel a Velebitre vagy a Biokovóra. A tenger felőli lejtőkön és lent a
parton is ugyanolyan viharos lehet, mint a gerincen. A tengerre se evezz ki: a szél a part felől fúj,
ezért a nyílt víz felé sodor.</li>
<li>Viharos északi szélben a Bakony erdeit is kerüld el, mert ágak törhetnek le. A balatoni
viharjelzés csak áprilistól októberig működik, télen a HungaroMet veszélyjelzését nézd meg.</li>
<li>Indulás előtt nézd meg a veszélyjelzéseket, a <a href="${WARNINGS}">Meteoalarm</a> oldalán Európa
legtöbb országára megtalálod őket. A túrázás index nem veszélyjelzés.</li>
</ul>
<p class="links"><a href="/hu/bakony">Milyen idő lesz a Bakonyban?</a> <a href="/hu/">Minden hegység
rangsora</a></p>
</section>`,
    source: `<p>Mérések: HungaroMet, Öskü (230 m), Pápa (144 m) és Szentkirályszabadja (281 m); <a href="${GEOSPHERE}">GeoSphere Austria</a> (CC BY
4.0), Innsbruck (578 m), Lienz (661 m) és Patscherkofel (2251 m). A horvát repülőterek észlelései az <a
href="${AIRPORTS}">Iowai Állami Egyetem</a> gyűjteményéből valók. A főnről: <a href="${FOEHN_STUDY}">Würsch és Sprenger,
2015</a>, <a href="${FOEHN_REVISITED}">Miltenberger és munkatársai, 2016</a>, <a href="${FOEHN_INTERVIEW}">interjú Alexander Gohm innsbrucki
főnkutatóval</a> (Tiroler Tageszeitung). A bóráról: <a href="${BORA_CASE}">Vučetić, 1988</a>,
<a href="${BORA_SEASON}">Bajić, 1989</a>. A bakonyi szélről: <a href="${BAKONY_STUDY}">Kurcsics és munkatársai, 2024</a>.</p>`,
  },
  en: {
    name: 'Foehn and bora',
    title: 'Foehn and bora: why one wind is warm and the other cold | MeteoJoy',
    description:
      'What the foehn and the bora are, how they form, and what to watch out for on a hike when they ' +
      'blow. With measurements from Innsbruck, the Adriatic and Hungary.',
    heading: 'Foehn and bora: why is one wind warm and the other cold?',
    main: `
<p>Both the foehn and the bora cross a mountain range, then rush down into the valley or to the coast on
the other side. Both get warmer as they sink. Still, the foehn is a warm wind and the bora a cold one,
because bora air is so cold at
the start that it is still cold when it reaches the coast, even though it warms on the way. Both can
reach gale force within minutes.</p>
<section>
<h2>5 degrees in ten minutes: foehn in Innsbruck</h2>
<p>On the morning of December 18, 2026, it was 2 degrees in Innsbruck, Austria. The foehn arrived around
10:00, and the temperature jumped from 3.9 to 9.1&nbsp;°C in ten minutes. By 13:00 it was 14.1&nbsp;°C.
At the same time it was 2.6&nbsp;°C in Lienz, which lies at a similar height on the southern side of the
Alps, with light rain from morning to evening.</p>
${chart(EN_FIGURES)}
<p class="note">Temperature measured every hour, °C, on December 18 and early on December 19, 2026.</p>
<p>After midnight the foehn stopped, and the temperature fell by 5 degrees in forty minutes.</p>
</section>
<section>
<h2>Why does sinking air get warmer?</h2>
<p>The pressure is higher further down, so sinking air is compressed, and it warms by about 1 degree every
100 metres. At 13:00 on December 18 it was −2.6&nbsp;°C on Patscherkofel, a summit above Innsbruck, at
2251 m. The city lies almost 1700 m lower, so air coming from the height of the summit warms by 16 to 17
degrees on its way down. That makes about 14 degrees, and this is what was measured.</p>
<p>The foehn is dry, too. It holds about as much water vapour as it did higher up, but warmer air could
hold much more: the relative humidity was 95% on the summit and 40% in the city.</p>
${ridge(EN_FIGURES)}
<p class="note">Sketch, not to scale. The temperatures were measured at 13:00 on December 18.</p>
<p>You will often read that the foehn is warm because its rain falls on the other side of the mountains.
Condensing water vapour does release heat, and in the Swiss valleys this can add to the warmth, but even
there the descent matters most. In the Austrian valleys most of the air usually comes from high up, near
the height of the ridge, to begin with, and the cold, humid air stays on the southern side.</p>
</section>
<section>
<h2>Why is it so strong, and why does it come suddenly?</h2>
<p>The air is driven across the mountains by the difference in pressure between the two sides. Above the
ridge there is often a layer of warmer air, so the flow cannot escape upwards. It gets thinner, speeds up
and rushes down the slope like water over a weir. This is why the wind is often strongest on the slope,
not on the ridge. Further down it breaks into eddies, which makes it so gusty.</p>
<p>In winter there is often a <a href="/en/learn/temperature-inversion">cold pool</a> in the valley, and at
first the foehn only blows above it. When it finally sweeps the cold air away, the warmth arrives within
minutes. This is why foehn is rarer in the valley of Innsbruck in winter than in spring and autumn, but
the temperature jumps by more when it comes.</p>
</section>
<section>
<h2>Why is the bora cold?</h2>
<p>The bora, called bura in Croatian, blows on the eastern coast of the Adriatic, from the land. Cold air
gathers behind the Dinaric Alps, then rushes to the sea through the passes and over the ridge. It warms
too, just not enough, because it is colder at the start and descends less. If it is 0 degrees on a pass at 700 m, for example, the air is 7 degrees when it
gets to the coast. But it may have been 15 degrees there before.</p>
<p>Something similar happened on November 13, 2026. At Pula Airport it was still 15 degrees at 11:30. By
15:00, with gusts of 67&nbsp;km/h, it was only 9 degrees, and by 18:00 it was 7, with gusts of up to
76&nbsp;km/h. Rain also helped to cool the air. In Zagreb there was hardly any wind at 16:00.</p>
<p>The bora can be much stronger than that. In April 1982 it blew for 138 hours in Senj, and a gust of
158&nbsp;km/h was measured on the bridge to Krk. Between 1957 and 1986 there was a severe
bora in Senj on one day in seven on average in January, and almost never in June. It can also strike in
clear weather.</p>
</section>
<section>
<h2>The bora of the Bakony</h2>
<p>Hungary has a wind like this as well, on the southern side of the Bakony mountains, near Lake Balaton.
On February 15, 2026, a gust of 136&nbsp;km/h was measured in Öskü, at the southeastern foot of the Bakony,
the strongest in the country that day. In Pápa, on the northern side, the strongest was 78&nbsp;km/h. Öskü is
an especially windy spot: in Szentkirályszabadja, which is also south of the Bakony, the strongest gust
that day was only 78&nbsp;km/h as well. On November 13, a few hours before the bora on the Adriatic, Öskü
had the strongest gust in the country again, with 118&nbsp;km/h.</p>
<p>In 2026 the gusts were stronger in Öskü nine times out of ten when the wind blew from the north, and
mostly stronger in Pápa when it blew from the south. So it usually blew harder on the far, lee side of
the mountains. This suggests that it is the Bakony that makes the wind stronger. According to researchers at HungaroMet, the Hungarian weather service, the mountains can add as
much as 30–40&nbsp;km/h to the gusts at Lake Balaton.</p>
<p>There are similar winds in the Carpathians: the halny in the High Tatras and the nemere in the Eastern
Carpathians.</p>
</section>
<section>
<h2>Tips for hikers</h2>
<ul>
<li>In a strong foehn, stay off the ridges, even if it is warm and calm in the valley. On December 18, when it was 14 degrees in
Innsbruck, there were gusts of more than 120&nbsp;km/h on Patscherkofel.</li>
<li>Watch the sky. A bank of clouds sitting on the ridge and lens-shaped clouds show that the wind is
strong higher up.</li>
<li>Foehn often blows ahead of a cold front. When it stops, colder weather, rain or snow can follow soon,
so be down well before the front is due.</li>
<li>In winter, read the avalanche report as well. The wind carries snow to the sheltered slopes, and
the sudden warmth can weaken the snowpack.</li>
<li>If a strong bora is forecast, stay off Velebit and Biokovo altogether: it can be just as violent on
the seaward slopes and on the coast as on the ridge. Do not paddle out to sea either. The wind blows from
the land, so it pushes you towards open water.</li>
<li>In a northerly gale, stay out of the forests of the Bakony too, because branches can break off. The
storm signals of Lake Balaton only work from April to October; in winter, check the warnings of
HungaroMet.</li>
<li>Check the official warnings before you set off; <a href="${WARNINGS}">Meteoalarm</a> has them for most of
Europe. The hiking index is not a warning.</li>
</ul>
<p class="links"><a href="/en/bakony">Weather in the Bakony</a> <a href="/en/">All ranges, ranked</a></p>
</section>`,
    source: `<p>Measurements: HungaroMet, Öskü (230 m), Pápa (144 m) and Szentkirályszabadja (281 m); <a href="${GEOSPHERE}">GeoSphere Austria</a> (CC BY
4.0), Innsbruck (578 m), Lienz (661 m) and Patscherkofel (2251 m). The reports of the Croatian airports are
from the collection of <a href="${AIRPORTS}">Iowa State University</a>. About the foehn: <a href="${FOEHN_STUDY}">Würsch and
Sprenger, 2015</a>, <a href="${FOEHN_REVISITED}">Miltenberger et al., 2016</a>, <a href="${FOEHN_INTERVIEW}">interview with Alexander Gohm, foehn
researcher in Innsbruck</a> (Tiroler Tageszeitung, in German). About the
bora: <a href="${BORA_CASE}">Vučetić, 1988</a>, <a href="${BORA_SEASON}">Bajić, 1989</a>. About the wind of the Bakony: <a
href="${BAKONY_STUDY}">Kurcsics et al., 2024</a> (in Hungarian).</p>`,
  },
};
