import type { ElementRef, Signal } from '@angular/core';
import type { Manifest } from '@meteojoy/contracts';
import type { Map as MapLibre } from 'maplibre-gl';
import type { LatLon } from '../point/point-panel';

/**
 * A térképoldal, ahogy a fölötte nyíló gyerek-útvonalak (pl. az utazástervező) látják. A `MapPage`
 * adja; a panel a térképet nem építi újra, csak jelölőket tesz rá, és pontot mutat.
 */
export abstract class MapHost {
  abstract readonly manifest: Signal<Manifest | undefined>;
  abstract readonly activity: Signal<string | undefined>;
  abstract readonly activityName: Signal<string>;
  abstract readonly activities: Signal<readonly { id: string; name: string }[]>;
  /** A kiválasztott pont, a kiírt nevével. */
  abstract readonly point: Signal<LatLon | null>;
  /** A térkép napja (`YYYY-MM-DD`). */
  abstract readonly day: Signal<string | undefined>;
  abstract readonly lang: Signal<string>;
  abstract readonly desktop: Signal<boolean>;
  /** A térkép közepe; a térkép létrejötte előtt `undefined`. */
  abstract readonly mapCenter: Signal<{ lat: number; lon: number } | undefined>;
  /** A MapLibre-térkép a saját jelölőkhöz; a létrejötte előtt `undefined`. */
  abstract readonly mapInstance: Signal<MapLibre | undefined>;
  /** Kiválaszt egy pontot a buborékkal, és odarepül; a nappal a térképet is arra a napra állítja. */
  abstract show(point: LatLon, day?: string): void;
  /** A térkép napja; a nézet első kockájára áll azon a napon. */
  abstract pickDay(date: string): void;
  /** A pontok a térkép szabadon látszó részébe kerülnek (a panelek és a vezérlők nem takarják). */
  abstract fit(points: readonly { lat: number; lon: number }[]): void;
  /**
   * A panel saját URL-paraméterei (`undefined`: törlés). Az URL-t csak a térképoldal írja, így a
   * két navigáció nem üti ki egymást.
   */
  abstract setParams(params: Record<string, string | undefined>): void;
}

/** A gyerek-útvonal panelje: a térkép ennyit takar, ezt a részt nem tekinti szabadnak. */
export interface MapPanel {
  readonly host: ElementRef<HTMLElement>;
}
