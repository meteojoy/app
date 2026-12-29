import { type Map as MapLibre, Marker } from 'maplibre-gl';
import { indexColor } from '../map/legend';

export interface RankedPlace {
  lat: number;
  lon: number;
  /** Az index, ettől színes a jelölő gyűrűje; nélküle semleges. */
  score?: number;
  label: string;
  pick: () => void;
}

/** Számozott jelölők a rangsor helyein; a visszaadott függvény leveszi őket. */
export function addRankMarkers(map: MapLibre, places: readonly RankedPlace[]): () => void {
  const markers = places.map(({ lat, lon, score, label, pick }, i) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'mj-trip-marker';
    element.textContent = String(i + 1);
    element.style.setProperty(
      '--ring',
      score === undefined ? 'var(--mj-accent)' : indexColor(score),
    );
    element.setAttribute('aria-label', label);
    element.addEventListener('click', (event) => {
      event.stopPropagation(); // a térkép saját kattintása ne válasszon pontot alatta
      pick();
    });
    return new Marker({ element }).setLngLat([lon, lat]).addTo(map);
  });
  return () => markers.forEach((m) => m.remove());
}
