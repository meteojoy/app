/**
 * A tudásbázis: rögzített szövegű cikkek arról, miért alakulnak ki az időjárási jelenségek. Új cikk:
 * egy fájl a szöveggel és az ábrákkal, és egy sor az `ARTICLES`-ben; a címét, a gyűjtőoldalt és a
 * sitemapet a pages.ts innen veszi.
 */
import type { Lang } from './format';
import { FOEHN } from './foehn';
import { FREEZING_RAIN } from './freezing-rain';
import { INVERSION } from './inversion';
import { MOUNTAIN_WEATHER } from './mountain-weather';

/** Ekkor jelenik meg a tudásbázis, a nyitással együtt; addig 404, és semmi nem hivatkozik rá. */
export const PUBLISHED = '2027-01-03T11:00:00Z';
export const isPublished = (now: number) => now >= Date.parse(PUBLISHED);

interface ArticleText {
  /** A morzsamenüben és a gyűjtőoldalon. */
  name: string;
  title: string;
  description: string;
  heading: string;
  main: string;
  /** A mérések és a források, a láblécbe. */
  source: string;
}

export type Article = Record<Lang, ArticleText> & { path: Record<Lang, string> };

/** A gyűjtőoldal sorrendjében. */
export const ARTICLES: Record<string, Article> = {
  inversion: INVERSION,
  'freezing-rain': FREEZING_RAIN,
  foehn: FOEHN,
  'mountain-weather': MOUNTAIN_WEATHER,
};

export const LEARN = {
  path: { hu: 'tudastar', en: 'learn' },
  hu: {
    name: 'Tudástár',
    title: 'Tudástár: miért ilyen az idő a hegyen? | MeteoJoy',
    description:
      'Hogyan alakulnak ki azok az időjárási helyzetek, amelyekkel túra közben találkozhatsz? ' +
      'Közérthető cikkek valódi mérésekkel és tanácsokkal.',
    heading: 'Tudástár: miért ilyen az idő?',
    lead:
      'Hogyan alakulnak ki azok az időjárási helyzetek, amelyekkel túra közben találkozhatsz? ' +
      'Mindegyik cikk valódi mérésekből indul ki.',
    /** Az oldalak jelölése; a modellekről szóló itt nem lenne igaz, mert mérések vannak rajtuk. */
    notice: 'Tájékoztató adatok. Nem hiteles adat, nem veszélyjelzés.',
  },
  en: {
    name: 'Weather explained',
    title: 'Weather explained for hikers | MeteoJoy',
    description:
      'How do the weather situations form that you may meet on a hike? Easy-to-read articles with ' +
      'real measurements and tips.',
    heading: 'Weather explained for hikers',
    lead:
      'How do the weather situations form that you may meet on a hike? Every article starts from ' +
      'real measurements.',
    notice: 'For information only. Not certified data, not a weather warning.',
  },
};

/** Az ábrák stílusa; a színek a `pages.ts` változóin túl a két vonalé. */
export const FIGURE_CSS = `
:root{--low:light-dark(#2a78d6,#3987e5);--high:#d95926}
.fig{display:block;width:100%;max-width:32rem;height:auto;margin:.75rem 0}
.fig text{font-size:12px;fill:var(--muted)}
.fig .name,.fig .on,.sketch text{fill:var(--text)}
.name{font-weight:600}
.grid,.zero,.gap,.line,.arrow{fill:none}
.grid{stroke:var(--line)}
.zero,.gap{stroke:var(--muted)}
.gap{stroke-dasharray:2 3}
.line{stroke-width:2;stroke-linejoin:round}
.line.low{stroke:var(--low)}
.line.high{stroke:var(--high)}
.dot{stroke:light-dark(#f3f4f5,#0e1216);stroke-width:2}
.dot.low,.cold{fill:var(--low)}
.dot.high,.warm,.sun{fill:var(--high)}
.warm{opacity:.14}
.cold{opacity:.24}
.temp{stroke:var(--text)}
.soil{fill:none;stroke:var(--text);stroke-width:3}
.hill{fill:light-dark(#b4bbc3,#3a444e)}
.cloud{fill:light-dark(#d3d8dd,#56626e)}
.arrow,.lid{stroke:var(--text);stroke-width:1.5}
.lid{stroke-dasharray:5 4}
`;
