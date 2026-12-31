import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  type TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { Observation, ObservationInput } from '@meteojoy/contracts';
import { Account } from './account';

const LIST = { method: 'GET', url: '/api/observations' };
const POST = { method: 'POST', url: '/api/observations' };
const seen = (id: string) => ({ id }) as Observation;

describe('Account', () => {
  let http: HttpTestingController;
  let account: Account;

  const answer = async (request: TestRequest, body: object | null) => {
    if (body) request.flush(body);
    else request.error(new ProgressEvent('error'));
    await new Promise((done) => setTimeout(done));
    TestBed.tick();
  };
  const save = async (id: string) => {
    const saved = account.observe({} as ObservationInput);
    http.expectOne(POST).flush(seen(id));
    await saved;
    TestBed.tick();
  };
  const ids = () => account.observations()?.map((o) => o.id);

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    account = TestBed.inject(Account);
    TestBed.tick();
    await answer(http.expectOne('/api/auth/get-session'), { user: { id: '1' } });
  });

  it('puts a saved observation at the top of the list', async () => {
    await answer(http.expectOne(LIST), { observations: [seen('a')] });
    await save('b');
    expect(ids()).toEqual(['b', 'a']);
  });

  it('does not report a saved observation as failed when the list could not be loaded', async () => {
    await answer(http.expectOne(LIST), null);
    await save('b');
    await answer(http.expectOne(LIST), { observations: [seen('b'), seen('a')] });
    expect(ids()).toEqual(['b', 'a']);
  });

  it('asks for the list again when it was still loading', async () => {
    const stale = http.expectOne(LIST);
    await save('b');
    expect(stale.cancelled).toBe(true);
    await answer(http.expectOne(LIST), { observations: [seen('b'), seen('a')] });
    expect(ids()).toEqual(['b', 'a']);
  });
});
