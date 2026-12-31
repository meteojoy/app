import type {
  AirportDays,
  AirportIndex,
  Route,
  RouteNetwork,
  TripCategory,
} from '@meteojoy/contracts';

export interface TripQuery {
  /** Kiinduló reptér (IATA). */
  from: string;
  nights: number;
  /** Csak az ennél a napnál (`YYYY-MM-DD`) későbbi indulások jöhetnek szóba. */
  after?: string;
  /** Csak az ezekkel a címkékkel (mindegyikkel) jelölt célpontok jöhetnek szóba. */
  tags?: readonly TripCategory[];
}

/** Egy célpont a legjobb indulási nappal. */
export interface Trip {
  to: string;
  depart: string;
  back: string;
  /** A tartózkodás súlyozott átlagindexe, 0–100. */
  score: number;
  /** A tartózkodás napjainak indexe, az indulástól a hazaútig. */
  days: number[];
  /** A napok predictability-je (0–100, a körzet átlaga); `null`: nincs ENS a futáshoz. */
  predictability: (number | null)[] | null;
  /** Légitársaságok, amelyek az indulás napján repülnek (IATA). */
  airlines: string[];
  /** A körzet legjobb pontja a tartózkodás legjobb napján: [lat, lon]. */
  best: [number, number] | null;
  /** A járatnapokat a menetrend igazolja; különben csak az útvonal ismert. */
  confirmed: boolean;
  seasonal: boolean;
}

/**
 * Az index a később kezdődő fájl napjaival folytatva; a reptér, amely csak az egyikben van, a másik
 * napjain adat nélkül marad.
 */
export function joinDays(first: AirportIndex, later: AirportIndex | undefined): AirportIndex {
  if (!later) return first;
  const codes = new Set([...Object.keys(first.airports), ...Object.keys(later.airports)]);
  const both = [first, later];
  const airports = [...codes].map((code) => {
    const parts = both.map(({ days, airports }) => {
      const none = days.map(() => null);
      const own: AirportDays | undefined = airports[code];
      return {
        index: own?.index ?? none,
        best: own?.best ?? none,
        predictability: own?.predictability ?? none,
      };
    });
    const joined: AirportDays = {
      index: parts.flatMap((p) => p.index),
      best: parts.flatMap((p) => p.best),
      predictability: parts.flatMap((p) => p.predictability),
    };
    return [code, joined] as const;
  });
  return {
    ...first,
    days: both.flatMap(({ days }) => days),
    airports: Object.fromEntries(airports),
  };
}

/** ISO hét napja (1 = hétfő) egy `YYYY-MM-DD` napra. */
export function isoWeekday(date: string): number {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return day === 0 ? 7 : day;
}

/** A tartózkodás pontszáma: a napok átlaga, az érkezés és a hazaút napja fél súllyal. */
export function stayScore(values: readonly number[]): number {
  if (values.length < 2) return values[0] ?? 0;
  const inner = values.slice(1, -1).reduce((sum, v) => sum + v, 0);
  return (inner + (values[0]! + values.at(-1)!) / 2) / (values.length - 1);
}

/**
 * A tartózkodás predictability-je a pontszám súlyozásával (az érkezés és a hazaút napja fél
 * súllyal); az ENS által nem fedett nap kimarad. `null`, ha egy nap sincs fedve.
 */
export function stayPredictability(values: readonly (number | null)[]): number | null {
  let sum = 0;
  let weight = 0;
  values.forEach((v, i) => {
    if (v === null) return;
    const w = values.length > 1 && (i === 0 || i === values.length - 1) ? 0.5 : 1;
    sum += w * v;
    weight += w;
  });
  return weight ? sum / weight : null;
}

/**
 * Az útvonal mindkét napon használható-e. A visszautat a fapados gép jellemzően ugyanazon a napon
 * repüli, mint az odautat, ezért az odaút napjai a hazaútra is érvényesek.
 */
function flies(route: Route, depart: string, back: string, originHasDays: boolean): boolean {
  if (route.begins && depart < route.begins) return false;
  if (route.ends && back > route.ends) return false;
  if (route.days) {
    return route.days.includes(isoWeekday(depart)) && route.days.includes(isoWeekday(back));
  }
  // ha a reptérről ismert a menetrend, a benne nem szereplő szezonális útvonal most nem repül
  return !(originHasDays && route.seasonal);
}

/**
 * A célpontok rangsora: célpontonként a legjobb indulási nap a reptéri index napjain belül
 * (az indulás és a hazaút is az előrejelzésen belül van), a legjobbtól a legrosszabbig.
 */
export function rankTrips(network: RouteNetwork, index: AirportIndex, query: TripQuery): Trip[] {
  const routes = network.routes[query.from] ?? [];
  const originHasDays = routes.some((r) => r.days);
  const byDestination = new Map<string, Route[]>();
  for (const r of routes) byDestination.set(r.to, [...(byDestination.get(r.to) ?? []), r]);
  const n = query.nights;
  const trips: Trip[] = [];

  const tags = query.tags ?? [];
  for (const [to, options] of byDestination) {
    const area = index.airports[to];
    const own = network.airports[to]?.tags ?? [];
    if (!area || n < 1 || !tags.every((t) => own.includes(t))) continue;
    let found: Trip | undefined;
    for (let i = 0; i + n < index.days.length; i++) {
      const depart = index.days[i]!;
      const back = index.days[i + n]!;
      if (query.after && depart <= query.after) continue;
      const usable = options.filter((r) => flies(r, depart, back, originHasDays));
      const days = area.index.slice(i, i + n + 1);
      if (!usable.length || days.some((v) => v === null)) continue;
      const values = days as number[];
      const score = stayScore(values);
      if (found && score <= found.score) continue; // egyenlőségnél a korábbi indulás marad
      const bestDay = i + values.indexOf(Math.max(...values));
      found = {
        to,
        depart,
        back,
        score,
        days: values,
        predictability: area.predictability?.slice(i, i + n + 1) ?? null,
        airlines: [...new Set(usable.map((r) => r.airline))],
        best: area.best[bestDay] ?? null,
        confirmed: usable.some((r) => r.days),
        seasonal: usable.every((r) => r.seasonal),
      };
    }
    if (found) trips.push(found);
  }
  return trips.sort((a, b) => b.score - a.score || a.to.localeCompare(b.to));
}
