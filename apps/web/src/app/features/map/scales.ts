import type { View } from './frames';

/** A nyers időjárás rétegei: a manifest `raw` rétegeinek változója, a választó sorrendjében. */
export const RAW_VARIABLES = ['t2m', 'precip', 'wind10m', 'gust10m', 'cloud', 'cape'] as const;
export type RawVariable = (typeof RAW_VARIABLES)[number];

/** Az index helyett látszó réteg (`map-layers.ts`, `replacesIndex`). */
export const REPLACEMENTS = ['change', 'sunshine', 'certainty', ...RAW_VARIABLES] as const;
export type Replacement = (typeof REPLACEMENTS)[number];

/** Színskála: az öt színtokenhez (`--mj-{ramp}-0` … `-100`) tartozó érték, növekvő sorrendben. */
export interface Scale {
  ramp: string;
  stops: readonly number[];
}

/**
 * A napsütés-skála felső vége, óra. Nyáron ennél több is lehet, de 12 óra fölött már mindegy; télen
 * viszont a legfeljebb 8–9 óra így is a skála kétharmadát kitölti.
 */
export const FULL_SUN_HOURS = 12;

/** A változás-skála két vége, pont. Egy nap alatt ennél nagyobb változás a terület 1–5%-án van. */
export const FULL_CHANGE = 30;

/**
 * A megbízhatóság-skála alsó vége, %. Négy évszakon mérve a 3. napon a terület 95%-a e fölött van,
 * a medián 88%: a 0-tól induló skálán szinte minden egyszínű lenne. A 7–12. napon a terület
 * negyede-harmada ez alatt van, ott a skála alja telít.
 */
export const LEAST_CERTAIN = 50;

const even = (from: number, to: number) => [0, 1, 2, 3, 4].map((k) => from + (k * (to - from)) / 4);
const both = (ramp: string, stops: readonly number[]): Record<View, Scale> => {
  const scale = { ramp, stops };
  return { hour: scale, day: scale };
};

/** A hőmérséklet közepe a fagypont; a csapadéknál a gyenge eső is látszik, ezért nem egyenletes. */
export const SCALES: Record<Replacement, Record<View, Scale>> = {
  change: both('change', even(-FULL_CHANGE, FULL_CHANGE)),
  sunshine: both('sunshine', even(0, FULL_SUN_HOURS)),
  certainty: both('certainty', even(LEAST_CERTAIN, 100)),
  t2m: both('temperature', [-20, -10, 0, 20, 40]),
  precip: {
    hour: { ramp: 'rain', stops: [0, 0.5, 2, 5, 10] }, // mm/h
    day: { ramp: 'rain', stops: [0, 2, 10, 25, 50] }, // mm
  },
  wind10m: both('wind', even(0, 60)),
  gust10m: both('wind', even(0, 100)),
  cloud: both('cloud', even(0, 100)),
  cape: both('cape', [0, 250, 500, 1000, 2000]),
};

/** A skála két vége, a shadernek. */
export const domainOf = ({ stops }: Scale): [number, number] => [stops[0]!, stops.at(-1)!];

/** Az öt szín helye a skála két vége között, 0–1. */
export const positionsOf = (scale: Scale): number[] => {
  const [from, to] = domainOf(scale);
  return scale.stops.map((stop) => (stop - from) / (to - from));
};

/** A skála színtokenei. */
export const tokensOf = ({ ramp }: Scale): string[] =>
  [0, 25, 50, 75, 100].map((v) => `--mj-${ramp}-${v}`);

export const isRaw = (id: Replacement): id is RawVariable =>
  (RAW_VARIABLES as readonly string[]).includes(id);

/** A nyers réteg neve (fordítási kulcs): napi nézetben az is, hogy a nap melyik értéke. */
export const rawLabel = (variable: RawVariable, view: View): string =>
  view === 'day' ? `map.legend.day.${variable}` : `map.layers.${variable}`;
