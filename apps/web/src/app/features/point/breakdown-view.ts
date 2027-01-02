import type { Manifest, PointField } from '@meteojoy/contracts';
import type { PointSeries } from '../../core/data/points';
import { localDay } from '../../core/time/local-day';
import { type IndexLayer, medianDays } from '../map/frames';
import { solarElevation } from './sun';

/** Ennél kisebb veszteséget (pont) nem nevezünk meg mondatban. */
export const NOTABLE = 5;

/** Egy szorzótényező (0–1) súlya a felbontásban; a 0-nak nincs logaritmusa, ezért van alsó korlát. */
const weight = (score: number) => -Math.log(Math.min(1, Math.max(1e-6, score)));

export interface LossStep {
  /** A lépés sorszáma a pontcsomagban. */
  k: number;
  at: number;
  day: string;
  index: number;
  /** Az index az ENS tagjainak mediánja, nem a részpontszámok szorzata. */
  median: boolean;
  /** Tételenként (`LossSeries.items`) hány pontot visz el az ideális 100-ból; a `members` adhat is. */
  losses: number[];
}

export interface LossSeries {
  factors: PointField[];
  /**
   * A tételek: a tényezők, a `cutoff` (kizárás), és ha van olyan nap, amelyen az index a tagok
   * mediánja, a `members`: ennyivel tér el a medián attól, ami az egyetlen futásból kijönne.
   */
  items: string[];
  /** Csak azok a lépések, amelyek a napi értékbe számítanak (nappali tevékenységnél a világosak). */
  steps: LossStep[];
}

export interface Breakdown {
  value: number;
  /** Tételenként egész pontok; az összegük pontosan 100 − a kerekített index. */
  points: number[];
  /** A legtöbbet elvivő tétel sorszáma, és a lépés, ahol a legtöbbet viszi. */
  worst: { item: number; step: LossStep };
  /** Miből áll: egy óra, vagy a nap számító órái. */
  steps: readonly LossStep[];
}

/** Egy magyarázó mondat tartalma. */
export interface Reason {
  /** A tétel sorszáma (`LossSeries.items`). */
  item: number;
  /** A legrosszabb órája. */
  step: LossStep;
  /** A nap mely részén húzza le; `null`: a boncolás egyetlen óráról szól. */
  when: 'all' | 'from' | 'until' | 'between' | 'at' | null;
  from: number;
  to: number;
}

const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0);

/**
 * Az index boncolása óránként. Az index a részpontszámok szorzata, ezért a veszteség (100 − index)
 * a logaritmusok arányában oszlik szét maradék nélkül (LMDI-felbontás, Ang 2004).
 */
export function indexLosses(
  manifest: Manifest,
  { pack, values }: PointSeries,
  activity: string,
  point: { lat: number; lon: number },
  timeZone?: string,
): LossSeries {
  const factors = (manifest.points?.fields ?? []).filter(
    (f) => f.kind === 'score' && f.activity === activity,
  );
  const median = medianDays(manifest, activity);
  const items = factors.map((f) => f.factor ?? f.id).concat('cutoff', median.size ? 'members' : []);
  const daylight = manifest.activities.find((a) => a.id === activity)?.daily?.hours === 'daylight';
  const steps = pack.steps.flatMap((step, k) => {
    const at = Date.parse(step);
    const day = localDay(at, timeZone);
    const index = values.get(`${activity}/index`)?.[k] ?? null;
    const scores = factors.map((f) => values.get(f.id)?.[k] ?? null).filter((s) => s !== null);
    if (index === null || scores.length < factors.length || !pack.days.includes(day)) return [];
    const weights = scores.map(weight);
    const cutoff = values.get(`${activity}/cutoff`)?.[k] === 1;
    const fromMembers = median.has(step.slice(0, 10));
    // a futás saját indexe; a mediánnál a részpontszámokból, kizárásnál kerekítve 0
    const own = !fromMembers ? index : cutoff ? 0 : 100 * Math.exp(-sum(weights));
    // a kizárás szorzója az, amit a részpontszámok nem magyaráznak meg az indexből
    weights.push(cutoff ? Math.max(0, weight(own / 100) - sum(weights)) : 0);
    const total = sum(weights);
    const losses = weights.map((w) => (total ? ((100 - own) * w) / total : 0));
    if (median.size) losses.push(own - index);
    const light = !daylight || solarElevation(new Date(at), point.lat, point.lon) > 0;
    return [{ k, at, day, index, median: fromMembers, losses, light }];
  });
  // sarki éjszakában minden óra számít, ahogy a pipeline napi értékében
  const lit = new Set(steps.filter((s) => s.light).map((s) => s.day));
  return { factors, items, steps: steps.filter((s) => s.light || !lit.has(s.day)) };
}

/** A kocka boncolása: órás nézetben a lépésé, napiban a nap óráinak átlaga; `null`: éjszaka. */
export function frameBreakdown(
  { steps }: LossSeries,
  { pack, values }: PointSeries,
  { time }: IndexLayer,
  activity: string,
): Breakdown | null {
  if (time.type === 'hour') {
    const step = steps.find((s) => s.at === Date.parse(time.valid));
    return step ? breakdown([step], step.index) : null;
  }
  const mean = values.get(`${activity}/day_mean`)?.[pack.days.indexOf(time.date)] ?? null;
  // nem minden tevékenységnél számít minden világos lépés; ahol nem, ott a futás jelöli őket
  const counted = values.get(`${activity}/counted`);
  const lit = steps.filter((s) => s.day === time.date);
  const high = lit.filter((s) => counted?.[s.k] !== 0);
  const hours = high.length ? high : lit;
  return mean === null || !hours.length ? null : breakdown(hours, mean);
}

/**
 * Több lépés közös boncolása úgy, hogy a `value` indexet adja ki. A napi értéket a pipeline a
 * teljes órás sorból számolja, a csomagban viszont 3 órás lépések is vannak: a különbséget a
 * tételek arányosan viselik. A tagok mediánjánál a tényezők vesztesége a futásé marad, és a többi
 * előrejelzésé az, ami a `value`-ig hiányzik.
 */
export function breakdown(steps: readonly LossStep[], value: number): Breakdown {
  const totals = steps[0]!.losses.map((_, item) => sum(steps.map((s) => s.losses[item]!)));
  const all = sum(totals);
  const exact = totals.map((t) => (all ? (t * (100 - value)) / all : 0));
  if (steps[0]!.median) {
    const own = totals.slice(0, -1).map((t) => t / steps.length);
    exact.splice(0, exact.length, ...own, 100 - value - sum(own));
  }
  const item = exact.indexOf(Math.max(...exact));
  const step = steps.reduce((a, b) => (b.losses[item]! > a.losses[item]! ? b : a));
  return {
    value,
    points: exact.some(Boolean) ? wholePoints(exact, value) : exact,
    worst: { item, step },
    steps,
  };
}

/**
 * Mi húzza le az indexet: a legtöbbet elvivő (legfeljebb két) tétel, és az a legrosszabb órája
 * körüli összefüggő idősáv, ahol a veszteség legalább a fele a legrosszabbénak.
 */
export function reasons({ points, steps }: Breakdown): Reason[] {
  return points
    .map((lost, item) => ({ lost, item }))
    .filter(({ lost }) => lost >= NOTABLE)
    .sort((a, b) => b.lost - a.lost)
    .slice(0, 2)
    .map(({ item }) => {
      const losses = steps.map((s) => s.losses[item]!);
      const peak = losses.indexOf(Math.max(...losses));
      const bad = (k: number) => k >= 0 && k < losses.length && losses[k]! >= losses[peak]! / 2;
      let first = peak;
      let last = peak;
      while (bad(first - 1)) first--;
      while (bad(last + 1)) last++;
      const [starts, ends] = [first === 0, last === losses.length - 1];
      const members = steps[peak]!.median && item === points.length - 1;
      const when =
        losses.length === 1 || members
          ? null
          : starts && ends
            ? 'all'
            : first === last
              ? 'at'
              : starts
                ? 'until'
                : ends
                  ? 'from'
                  : 'between';
      return { item, step: steps[peak]!, when, from: steps[first]!.at, to: steps[last]!.at };
    });
}

/** Egészre kerekítés a legnagyobb maradékok szerint, hogy a kiírt számok összege is kijöjjön. */
function wholePoints(exact: readonly number[], value: number): number[] {
  const points = exact.map(Math.floor);
  const missing = 100 - Math.round(value) - sum(points);
  exact
    .map((x, item) => ({ item, rest: x - Math.floor(x) }))
    .sort((a, b) => b.rest - a.rest)
    .slice(0, Math.max(0, missing))
    .forEach(({ item }) => points[item]!++);
  return points;
}
