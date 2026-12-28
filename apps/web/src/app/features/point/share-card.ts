import type { Manifest } from '@meteojoy/contracts';
import { LOGO_BOX, LOGO_SHAPES } from '../../core/brand/logo';
import type { PeakSeries } from '../../core/data/peaks';
import type { PointSeries } from '../../core/data/points';
import { clockFormat, wallClock } from '../../core/time/local-day';
import { cssColor, resolveColor } from '../map/css-color';
import type { IndexLayer } from '../map/frames';
import { indexColor } from '../map/legend';
import { modelNames } from '../map/sources';
import { THUNDER_FROM } from '../map/thunder';
import { formatValue, peakView } from './peak-view';
import { type LatLon, pointSubtitle } from './point-panel';
import {
  bestStart,
  inDarkness,
  pointView,
  sunshineHours,
  thunderChance,
  verdict,
} from './point-view';
import { sunTimes } from './sun';

/** Fordítás a `map` kulcsai alól. */
export type Translate = (key: string, params?: Record<string, unknown>) => string;

export interface CardSource {
  manifest: Manifest;
  point: LatLon;
  series: PointSeries;
  /** A listás csúcs a pontban, ha van. */
  peak: PeakSeries | null;
  frame: IndexLayer;
  activity: { id: string; name: string };
}

/** A kártya tartalma, kész szövegekkel; a `drawCard` csak rajzol. */
export interface ShareCard {
  /** `YYYY-MM-DD` */
  day: string;
  title: string;
  subtitle: string;
  when: string;
  /** A tevékenység; csúcson az is, hogy a szám a csúcsé és hány óráé. */
  activity: string;
  /** 0–100; `null`: nincs érték, vagy sötét van. */
  index: number | null;
  indexText: string;
  verdict: string;
  /** Megbízhatóság, legjobb idősáv, zivatar: csak ami az adott kockára van. */
  certainty: string | null;
  best: string | null;
  thunder: string | null;
  /** A nap órás indexe, a helyi nap óráiban (0–24); nappali tevékenységnél csak a világos órák. */
  hours: { title: string; bars: { from: number; to: number; value: number }[] };
  weather: { title: string; facts: { label: string; value: string }[] };
  sun: string;
  /** Kötelező jelölések: nem hiteles adat, nem veszélyjelzés, a források és az előrejelzés kelte. */
  notes: string[];
  /** A kép szöveges megfelelője. */
  alt: string;
}

const HOUR = 3_600_000;

/**
 * `null`: a kocka napja nincs az ingyenes csomagban.
 *
 * Csúcson, ha van saját indexe, a nagy szám, az órás oszlopok és a legjobb idősáv is a csúcsé, nem a
 * modell felszínéé: aki csak a képet kapja meg, a felszín „jó” értékét a csúcsra értené. A
 * megbízhatóság a felszín indexére szól, ezért ott kimarad.
 */
export function shareCard(
  { manifest, point, series, peak, frame, activity }: CardSource,
  lang: string,
  t: Translate,
  timeZone?: string,
): ShareCard | null {
  const view = pointView(manifest, series, frame, activity.id, timeZone);
  if (view.premium) return null;
  const number = (value: number | null, digits = 0) => formatValue(value, lang, digits);
  const clock = (at: Date | null) =>
    at ? clockFormat(lang, { hour: '2-digit', minute: '2-digit', timeZone }).format(at) : '–';

  const forecast = peak && peakView(manifest, peak, frame, timeZone);
  const top = forecast?.levels[0];
  const onSummit =
    forecast && t('point.peak.summit', { time: clock(forecast.times[forecast.current]!) });
  const summitIndex = (forecast && top?.index[forecast.current]) ?? null;
  const ofSummit = summitIndex !== null;
  const hours =
    forecast && top && ofSummit
      ? forecast.times.map((at, k) => ({ at, value: top.index[k] ?? null }))
      : view.hours;

  const night = inDarkness(manifest, activity.id, frame, point);
  const surfaceIndex = view.activities.find((a) => a.id === activity.id)?.value ?? null;
  const index = night ? null : (summitIndex ?? surfaceIndex);
  const label = ofSummit ? `${activity.name} · ${onSummit}` : activity.name;
  const rating = night
    ? t('point.night')
    : index === null
      ? ''
      : t(`point.verdict.${verdict(index)}`);
  const title =
    point.name ?? (point.near ? t('point.near', { name: point.near }) : t('point.title'));
  const date = new Intl.DateTimeFormat(lang, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(Date.parse(view.day));
  const when = frame.time.type === 'hour' ? `${date}, ${clock(new Date(frame.time.valid))}` : date;

  const best = view.best && ofSummit ? summitWindow() : view.best;
  const window = best && { from: clock(best.start), value: number(best.value) };
  const chance = thunderChance(series, frame, point, timeZone);

  return {
    day: view.day,
    title,
    subtitle: pointSubtitle(point, lang),
    when,
    activity: label,
    index,
    indexText: number(index),
    verdict: rating,
    certainty:
      view.predictability === null || ofSummit
        ? null
        : t('point.predictability', { value: number(view.predictability) }),
    best:
      window &&
      (best.end
        ? t('point.bestWindow', { ...window, to: clock(best.end) })
        : t('point.best', { ...window, time: window.from })),
    thunder:
      chance && chance.value >= THUNDER_FROM
        ? t(`point.thunder.${chance.at ? 'day' : 'hour'}`, {
            value: number(chance.value),
            time: clock(chance.at),
          })
        : null,
    hours: { title: t('share.hours'), bars: bars() },
    weather: summit() ?? surface(),
    sun: sun(),
    notes: [
      `${t('uncertified')}. ${t('legend.notWarning')}`,
      `${t('sources', { names: modelNames(manifest.attribution) })}, CC BY 4.0`,
      t('share.issued', {
        time: clockFormat(lang, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          timeZone,
        }).format(Date.parse(manifest.run.published_at)),
      }),
    ],
    alt: `${title}, ${when}. ${label}: ${number(index)}${rating && ` (${rating})`}`,
  };

  /** A nap legjobb idősávja a csúcs órás indexéből, ugyanolyan hosszú, mint a felszíné. */
  function summitWindow() {
    const length = manifest.activities.find((a) => a.id === activity.id)?.daily?.best_window_hours;
    if (!peak || !length) return null;
    const own: PointSeries = {
      pack: { ...peak.pack, steps: hours.map((h) => h.at.toISOString()) },
      values: new Map([[`${activity.id}/index`, hours.map((h) => h.value)]]),
    };
    return bestStart(manifest, own, activity.id, view.day, length, point, 0, timeZone);
  }

  function bars() {
    const midnight = Date.parse(view.day);
    const at = hours.map((h) => (wallClock(h.at.getTime(), timeZone) - midnight) / HOUR);
    return hours.flatMap(({ at: time, value }, k) => {
      const valid = time.toISOString();
      if (value === null) return [];
      if (inDarkness(manifest, activity.id, { time: { type: 'hour', valid } }, point)) return [];
      // a szomszédos lépésekig tartó idő feléig ér: a sűrű napokon 1, később 3 óra széles
      const here = at[k]!;
      const before = here - (at[k - 1] ?? 2 * here - (at[k + 1] ?? here + 1));
      const after = (at[k + 1] ?? here + before) - here;
      return [{ from: Math.max(0, here - before / 2), to: Math.min(24, here + after / 2), value }];
    });
  }

  /** A pont rácsértékei a „miért” időpontjában, a manifest sorrendjében. */
  function surface(): ShareCard['weather'] {
    const factors = view.why?.factors ?? [];
    const order = (manifest.points?.fields ?? []).map((f) => f.factor);
    return {
      title: view.why ? t('share.weather', { time: clock(view.why.at) }) : '',
      facts: [...factors]
        .sort((a, b) => order.indexOf(a.factor) - order.indexOf(b.factor))
        .map((f) => ({
          label: t(`point.factors.${f.factor}`),
          value: `${number(f.value, f.unit === 'mm/h' ? 1 : 0)} ${f.unit}`,
        })),
    };
  }

  /** Csúcson a csúcs időjárása: a rács felszíne több száz méterrel lejjebb lehet. */
  function summit(): ShareCard['weather'] | null {
    if (!forecast || !top) return null;
    const k = forecast.current;
    const fact = (label: string, value: number | null | undefined, unit: string) => ({
      label: t(label),
      value: `${number(value ?? null)} ${forecast.units[unit] ?? ''}`,
    });
    return {
      title: onSummit ?? '',
      facts: [
        fact('meteogram.temperature', top.t[k], 't'),
        fact('point.factors.temperature', top.feelsLike[k], 'feels_like'),
        fact('point.factors.gust', top.gust[k], 'gust'),
        fact('point.peak.freezing_level', forecast.freezingLevel[k], 'freezing_level'),
      ],
    };
  }

  function sun(): string {
    const times = sunTimes(view.day, point.lat, point.lon, timeZone);
    if (!times.sunrise && !times.sunset) {
      return t(times.daylightMinutes > 0 ? 'point.polarDay' : 'point.polarNight');
    }
    const hours = sunshineHours(series, view.day, point, timeZone);
    return [
      `${t('point.sunrise')} ${clock(times.sunrise)}`,
      `${t('point.sunset')} ${clock(times.sunset)}`,
      ...(hours === null ? [] : [t('point.sunshine', { hours: number(hours) })]),
    ].join(' · ');
  }
}

/** Álló, 4:5 arányú kép: ezt a közösségi oldalak és az üzenetküldők vágás nélkül mutatják. */
export const CARD = { width: 1080, height: 1350 };
const MARGIN = 80;
const RIGHT = CARD.width - MARGIN;
const INNER = RIGHT - MARGIN;
const SANS = '"IBM Plex Sans", system-ui, sans-serif';
const TITLE = '600 condensed';

/**
 * A kártya PNG-ként, a felület témájának színeivel. Vászonra rajzolva, mert a képként betöltött SVG
 * vagy HTML nem látja a lap betűit.
 */
export async function drawCard(card: ShareCard): Promise<Blob> {
  // a betű hibája (pl. kapcsolat nélkül) nem akadály: a rendszer betűjével rajzol
  const letters = JSON.stringify(card);
  await Promise.allSettled(
    [`400 40px ${SANS}`, `${TITLE} 40px ${SANS}`].map((font) => document.fonts.load(font, letters)),
  );
  const canvas = Object.assign(document.createElement('canvas'), CARD);
  const ctx = canvas.getContext('2d')!;
  const ink = cssColor('--mj-text');
  const muted = cssColor('--mj-text-muted');
  const line = cssColor('--mj-chart-grid');
  const sun = cssColor('--mj-brand-sun');

  /** Egy sor szöveg; ami `max`-nál hosszabb, azt a vászon összenyomja. */
  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    { color = ink, weight = '400', align = 'left' as CanvasTextAlign, max = INNER } = {},
  ) => {
    ctx.font = `${weight} ${size}px ${SANS}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(value, x, y, max);
  };
  const box = (color: string, x: number, y: number, width: number, height: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };

  box(cssColor('--mj-surface-raised'), 0, 0, CARD.width, CARD.height);
  drawLogo(ctx, MARGIN, 60, 76);

  // hosszú névnél előbb a betű kisebb, csak utána nyomódik össze
  ctx.font = `${TITLE} 100px ${SANS}`;
  const size = Math.max(60, Math.min(92, (100 * INNER) / ctx.measureText(card.title).width));
  text(card.title, MARGIN, 250, size, { weight: TITLE });
  text(card.when, MARGIN, 306, 40);
  text(card.subtitle, RIGHT, 306, 32, { color: muted, align: 'right', max: 260 });
  box(line, MARGIN, 344, INNER, 2);

  // az index gyűrűje és az értékelés
  const ring = { x: MARGIN + 104, y: 484, r: 92 };
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  const arc = (color: string, share: number) => {
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r, -Math.PI / 2, (share * 2 - 0.5) * Math.PI);
    ctx.strokeStyle = color;
    ctx.stroke();
  };
  arc(line, 1);
  if (card.index) arc(resolveColor(indexColor(card.index)), card.index / 100);
  text(card.indexText, ring.x, ring.y + 28, 80, { weight: TITLE, align: 'center' });
  const beside = { x: MARGIN + 250, max: INNER - 250 };
  text(card.activity, beside.x, 436, 36, { color: muted, max: beside.max });
  text(card.verdict, beside.x, 508, 72, { weight: TITLE, max: beside.max });
  if (card.certainty) text(card.certainty, beside.x, 562, 32, { color: muted, max: beside.max });

  let y = 612;
  if (card.best) {
    y += 48;
    ctx.beginPath();
    ctx.arc(MARGIN + 12, y - 12, 12, 0, 2 * Math.PI);
    ctx.fillStyle = sun;
    ctx.fill();
    text(card.best, MARGIN + 44, y, 36, { max: INNER - 44 });
  }
  if (card.thunder) {
    y += 48;
    box(cssColor('--mj-thunder'), MARGIN + 8, y - 28, 8, 34);
    text(card.thunder, MARGIN + 44, y, 36, { max: INNER - 44 });
  }

  // az órás index oszlopai a maradék helyen
  const chart = { top: y + 84, bottom: 950 };
  const x = (hour: number) => MARGIN + (hour / 24) * INNER;
  text(card.hours.title, MARGIN, y + 60, 26, { color: muted });
  text('100', RIGHT, y + 60, 26, { color: muted, align: 'right' });
  box(line, MARGIN, chart.top, INNER, 2);
  for (const { from, to, value } of card.hours.bars) {
    const height = Math.max(6, (value / 100) * (chart.bottom - chart.top));
    box(
      resolveColor(indexColor(value)),
      x(from),
      chart.bottom - height,
      x(to) - x(from) - 2,
      height,
    );
  }
  box(muted, MARGIN, chart.bottom, INNER, 2);
  for (const hour of [0, 6, 12, 18, 24]) {
    const align = hour === 0 ? 'left' : hour === 24 ? 'right' : 'center';
    text(String(hour), x(hour), chart.bottom + 34, 26, { color: muted, align });
  }

  // az időjárás négy száma
  text(card.weather.title, MARGIN, 1042, 30, { weight: '600' });
  const column = INNER / Math.max(1, card.weather.facts.length);
  card.weather.facts.forEach(({ label, value }, k) => {
    const left = MARGIN + k * column;
    text(value, left, 1100, 50, { weight: TITLE, max: column - 20 });
    text(label, left, 1136, 28, { color: muted, max: column - 20 });
  });
  text(card.sun, MARGIN, 1192, 30);

  box(line, MARGIN, 1222, INNER, 2);
  text('meteojoy.com', MARGIN, 1280, 44, { weight: TITLE });
  card.notes.forEach((note, k) =>
    text(note, RIGHT, 1254 + k * 32, 24, { color: muted, align: 'right', max: INNER - 280 }),
  );

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Empty card image')))),
  );
}

function drawLogo(ctx: CanvasRenderingContext2D, x: number, y: number, height: number): void {
  const scale = height / LOGO_BOX.height;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.translate(-LOGO_BOX.x, -LOGO_BOX.y);
  for (const { d, fill, stroke, width = 0, round } of LOGO_SHAPES) {
    const path = new Path2D(d);
    if (fill) {
      ctx.fillStyle = resolveColor(fill);
      ctx.fill(path);
    }
    if (stroke) {
      ctx.strokeStyle = resolveColor(stroke);
      ctx.lineWidth = width;
      ctx.lineCap = round ? 'round' : 'butt';
      ctx.stroke(path);
    }
  }
  ctx.restore();
}
