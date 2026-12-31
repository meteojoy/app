import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Premium } from '../account/account';
import { DATA_URL, RunService } from './run.service';

const latest = (run: string) => ({
  schema_version: 1,
  run_id: run,
  manifest: `free/runs/${run}/manifest.json`,
  published_at: '2026-12-09T08:00:00Z',
});
const PAID = 'premium/runs/a/day.pmtiles';
const manifest = (run: string) => ({
  schema_version: 1,
  run: { id: run },
  layers: [{ access: 'premium', path: PAID }],
});

describe('RunService', () => {
  let http: HttpTestingController;
  let run: RunService;
  const until = signal<string | null>(null);

  /** A `resource` aszinkron veszi át a választ; a `whenStable` a következő kérésre is várna. */
  const settle = () => new Promise((done) => setTimeout(done));
  const answer = async (url: string, body: object | null) => {
    TestBed.tick();
    const request = http.expectOne(url.startsWith('/') ? url : `data/${url}`);
    if (body) request.flush(body);
    else request.error(new ProgressEvent('error'));
    await settle();
    TestBed.tick();
  };
  const refresh = () => dispatchEvent(new Event('online'));

  beforeEach(async () => {
    until.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DATA_URL, useValue: 'data/' },
        { provide: Premium, useValue: { until } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    run = TestBed.inject(RunService);
    await answer('free/latest.json', latest('a'));
  });

  it('keeps the manifest when a refresh finds the same run', async () => {
    await answer('free/runs/a/manifest.json', manifest('a'));
    const before = run.manifest();
    expect(before?.run.id).toBe('a');
    refresh();
    await answer('free/latest.json', latest('a'));
    http.verify(); // a manifestet nem kéri újra
    expect(run.manifest()).toBe(before);
  });

  it('shows the old run until the new one is loaded, also when that fails', async () => {
    await answer('free/runs/a/manifest.json', manifest('a'));
    expect(run.manifest()?.run.id).toBe('a');
    refresh();
    await answer('free/latest.json', latest('b'));
    expect(run.manifest()?.run.id).toBe('a');
    await answer('free/runs/b/manifest.json', null);
    expect(run.manifest()?.run.id).toBe('a');
    expect(run.error()).toBeUndefined();

    refresh(); // a változatlan mutató mellett is újrapróbálja
    TestBed.tick();
    http.expectOne('data/free/runs/b/manifest.json').flush(manifest('b'));
    await answer('free/latest.json', latest('b'));
    expect(run.manifest()?.run.id).toBe('b');
  });

  it('asks for the signed addresses again after a failure, though the run is the same', async () => {
    until.set('2027-12-31T00:00:00Z');
    await answer('free/runs/a/manifest.json', manifest('a'));
    await answer('/api/premium/urls', null);
    expect(run.unlocked()).toBe(false);
    refresh();
    await answer('/api/premium/urls', {
      urls: { [PAID]: 'signed' },
      expires: '2027-12-31T00:00:00Z',
    });
    expect(run.unlocked()).toBe(true);
    expect(run.urlOf(PAID)).toBe('signed');
  });

  it('reports an error when there is nothing to show', async () => {
    await answer('free/runs/a/manifest.json', null);
    expect(run.manifest()).toBeUndefined();
    expect(run.error()).toBeDefined();
  });
});
