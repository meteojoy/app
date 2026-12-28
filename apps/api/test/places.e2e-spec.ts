import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { NestNodeApplication } from '@nestjs/platform-node';
import { PlaceNearestResponse, PlaceSearchResponse } from '@meteojoy/contracts';
import request from 'supertest';
import { inject } from 'vitest';
import { PlacesImporter } from '../src/places/places-importer.js';
import { createApp } from './app.js';
import { GOLDEN } from './places.golden.js';

const databaseUrl = inject('databaseUrl');
const FIXTURE = readFileSync(new URL('./fixtures/places.csv', import.meta.url));

describe.skipIf(!databaseUrl)('places', () => {
  let app: NestNodeApplication;
  let importer: PlacesImporter;
  let dir: string;
  let fixture: string;

  const gz = (name: string, csv: Buffer | string) => {
    const path = join(dir, name);
    writeFileSync(path, gzipSync(csv));
    return path;
  };
  const search = (query: Record<string, string | number>) =>
    request(app.getHttpServer()).get('/api/places/search').query(query);

  beforeAll(async () => {
    app = await createApp(databaseUrl);
    importer = app.get(PlacesImporter);
    dir = mkdtempSync(join(tmpdir(), 'places-'));
    fixture = gz('places.csv.gz', FIXTURE);
    await importer.run(fixture);
  });

  afterAll(async () => {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  });

  describe('GET /api/places/search', () => {
    it.each(GOLDEN)('$q ($lang) → $expected', async ({ q, near, lang, id, within }) => {
      const res = await search({ q, lang, ...near }).expect(200);
      const ids = PlaceSearchResponse.parse(res.body).places.map((p) => p.id);
      expect(ids.slice(0, within)).toContain(id);
    });

    it('answers in the language of the interface', async () => {
      const hu = await search({ q: 'kekes', lang: 'hu', lat: 47.5, lon: 19 }).expect(200);
      expect(hu.body.places[0]).toEqual({
        id: 'N26863355',
        name: 'Kékes',
        detail: 'Heves, Magyarország',
        lat: 47.8726,
        lon: 20.00798,
        kind: 'natural=peak',
      });
      const en = await search({ q: 'becs', lang: 'en' }).expect(200);
      expect(en.body.places[0]).toMatchObject({ name: 'Vienna', detail: 'Austria' });
    });

    it('may be cached for an hour and called from any origin', async () => {
      const res = await search({ q: 'matra' }).expect(200);
      expect(res.headers['cache-control']).toBe('public, max-age=3600');
      expect(res.headers['access-control-allow-origin']).toBe('*');
    });

    it('returns nothing for text without letters or digits', async () => {
      const res = await search({ q: '!?' }).expect(200);
      expect(res.body).toEqual({ places: [] });
    });

    it('rejects a short text, an unknown language and a lone coordinate', async () => {
      await search({ q: 'k' }).expect(400);
      await search({ q: 'kekes', lang: 'de' }).expect(400);
      await search({ q: 'kekes', lat: 47.5 }).expect(400);
    });
  });

  describe('GET /api/places/nearest', () => {
    const nearest = (query: Record<string, string | number>) =>
      request(app.getHttpServer()).get('/api/places/nearest').query(query);

    it.each([
      { at: 'edge of Budapest', lat: 47.5, lon: 18.96, name: 'Budapest', within: true },
      { at: 'south of Budapest', lat: 47.36, lon: 19.05, name: 'Budapest', within: false },
      { at: 'the summit of Kékes', lat: 47.873, lon: 20.008, name: 'Kékes', within: true },
    ])('$at → $name', async ({ lat, lon, name, within }) => {
      const res = await nearest({ lat, lon, lang: 'hu' }).expect(200);
      const body = PlaceNearestResponse.parse(res.body);
      expect(body).toMatchObject({ place: { name }, within });
      expect(res.headers['access-control-allow-origin']).toBe('*');
    });

    it('names a settlement on the side of a summit', async () => {
      const res = await nearest({ lat: 47.873, lon: 20.012 }).expect(200); // 300 m-re
      expect(res.body.place?.kind ?? '').not.toContain('natural=');
    });

    it('answers in the language of the interface', async () => {
      const res = await nearest({ lat: 48.2, lon: 16.37, lang: 'en' }).expect(200);
      expect(res.body.place).toMatchObject({ name: 'Vienna', detail: 'Austria' });
    });

    it('returns no place on the open sea and at the pole', async () => {
      const none = { place: null, within: false };
      expect((await nearest({ lat: 45, lon: -20 }).expect(200)).body).toEqual(none);
      expect((await nearest({ lat: 90, lon: 0 }).expect(200)).body).toEqual(none);
    });

    it('rejects a missing or an invalid coordinate', async () => {
      await nearest({ lat: 47.5 }).expect(400);
      await nearest({ lat: 91, lon: 19 }).expect(400);
    });
  });

  describe('import', () => {
    it('loads the names, words and vocabulary of every place', async () => {
      const lines = FIXTURE.toString('utf8').trim().split('\n').length - 1;
      const result = await importer.run(fixture);
      expect(result.places).toBe(lines);
      expect(result.names).toBeGreaterThan(result.places);
      expect(result.words).toBeGreaterThan(result.places);
      expect(result.vocab).toBeGreaterThan(0);
    });

    it('rejects a file with other columns and keeps the loaded places', async () => {
      const wrong = gz('wrong.csv.gz', 'id,name\nN1,X\n');
      await expect(importer.run(wrong)).rejects.toThrow(/header/i);
      const res = await search({ q: 'kekes' }).expect(200);
      expect(res.body.places.length).toBeGreaterThan(0);
    });

    it('refuses a much shorter list unless forced', async () => {
      const [header, first] = FIXTURE.toString('utf8').split('\n');
      const short = gz('short.csv.gz', `${header}\n${first}\n`);

      await expect(importer.run(short)).rejects.toThrow(/refusing/);
      expect((await importer.run(short, { force: true })).places).toBe(1);
      // a teljes lista utána újra betölthető (több hely, nincs őr)
      expect((await importer.run(fixture)).places).toBeGreaterThan(1);
    });
  });
});
