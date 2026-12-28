/**
 * A helykereső terhelési tesztje (k6): gépelés közbeni keresések és a pont neve, növekvő ütemben.
 * Csak helyi API ellen, mert az éles és a staging egy gépen fut. Az `apps/api` mappából, teljes
 * helylistával töltött adatbázison:
 *
 *   docker run --rm -v "$PWD:/api" -e API=http://host.docker.internal:3000 grafana/k6 run /api/load/places.js
 */
import http from 'k6/http';
import { check } from 'k6';
import { GOLDEN } from '../test/places.golden.ts';

const API = __ENV.API || 'http://localhost:3000';
/** Kérés másodpercenként a csúcson; egy gépelő felhasználó kb. 1–2 kérés másodpercenként. */
const PEAK = Number(__ENV.PEAK || 10);

const load = (exec, share) => ({
  executor: 'ramping-arrival-rate',
  exec,
  startRate: 1,
  timeUnit: '1s',
  preAllocatedVUs: 50,
  maxVUs: 500,
  stages: [
    { duration: '10s', target: Math.ceil(PEAK * share) },
    { duration: '25s', target: Math.ceil(PEAK * share) },
  ],
});

export const options = {
  scenarios: { typing: load('typing', 0.8), naming: load('naming', 0.2) },
  summaryTrendStats: ['med', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    dropped_iterations: ['count<1'],
    // egy magra rögzített API és adatbázis mellett, 10 kérés/s-nál
    'http_req_duration{name:search}': ['p(95)<300'],
    'http_req_duration{name:nearest}': ['p(95)<100'],
  },
};

const random = (from, to) => from + Math.random() * (to - from);

function get(name, params) {
  const query = Object.entries(params)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
  const response = http.get(`${API}/api/places/${name}?${query}`, { tags: { name } });
  check(response, { 'status is 200': (r) => r.status === 200 });
}

/** Egy arany keresés a gépelés egy pillanatában: legalább két betű, a térkép közepe változó. */
export function typing() {
  const { q, lang, near } = GOLDEN[Math.floor(Math.random() * GOLDEN.length)];
  const typed = q.slice(0, Math.floor(random(2, q.length + 1)));
  if (typed.trim().length < 2) return;
  get('search', {
    q: typed,
    lang,
    lat: (near.lat + random(-2, 2)).toFixed(2),
    lon: (near.lon + random(-2, 2)).toFixed(2),
  });
}

/** Egy pont a Kárpát-medencében vagy az Alpokban. */
export function naming() {
  get('nearest', { lang: 'hu', lat: random(45.5, 49).toFixed(3), lon: random(7, 25).toFixed(3) });
}
