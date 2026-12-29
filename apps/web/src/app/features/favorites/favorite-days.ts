import type { Manifest } from '@meteojoy/contracts';
import type { PeakSeries } from '../../core/data/peaks';
import type { PointSeries } from '../../core/data/points';
import { framesOf } from '../map/frames';
import { ratedView } from '../point/peak-view';

/** Egy kedvenc letöltött előrejelzése. */
export interface FavoriteForecast {
  /** `null`: a helyen nincs előrejelzés (tenger vagy a térképen kívül). */
  series: PointSeries | null;
  /** A listás csúcs a hely közelében; `null`: nincs ilyen. */
  peak: PeakSeries | null;
}

/** Napi értékek a kért napok sorrendjében. */
export interface FavoriteDays {
  index: (number | null)[];
  predictability: (number | null)[];
  /** Az index a csúcsé, nem a modell felszínéé. */
  summit: boolean;
}

/** Ugyanaz a szám minden napra, amit a hely buboréka napi nézetben kiír. */
export function favoriteDays(
  manifest: Manifest,
  { series, peak }: FavoriteForecast,
  activity: string,
  point: { lat: number; lon: number },
  days: readonly string[],
  timeZone?: string,
): FavoriteDays {
  const frames = framesOf(manifest, activity, 'day');
  const views = days.map((day) => {
    const frame = frames.find(({ time }) => time.type === 'day' && time.date === day);
    return series && frame
      ? ratedView(manifest, series, peak, frame, activity, point, timeZone)
      : null;
  });
  return {
    index: views.map((view) => {
      const value = view?.activities.find(({ id }) => id === activity)?.value ?? null;
      return value === null ? null : Math.round(value);
    }),
    predictability: views.map((view) =>
      view?.predictability == null ? null : Math.round(view.predictability),
    ),
    summit: views.some((view) => !!view?.summitAt),
  };
}
