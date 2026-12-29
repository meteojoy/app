import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../public/i18n/en.json';
import hu from '../../public/i18n/hu.json';
import privacyEn from '../../public/i18n/privacy/en.json';
import privacyHu from '../../public/i18n/privacy/hu.json';
import termsEn from '../../public/i18n/terms/en.json';
import termsHu from '../../public/i18n/terms/hu.json';
import { App } from './app';

/** Az app, miután az API megadta a belépési módokat. */
async function render(methods: string[]): Promise<HTMLElement> {
  TestBed.configureTestingModule({
    imports: [
      App,
      TranslocoTestingModule.forRoot({
        langs: { hu },
        translocoConfig: { availableLangs: ['hu'], defaultLang: 'hu' },
        preloadLangs: true,
      }),
    ],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
  });
  const fixture = TestBed.createComponent(App);
  fixture.detectChanges();
  TestBed.inject(HttpTestingController).expectOne('/api/account/methods').flush({ methods });
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
}

describe('App', () => {
  it('labels the logo with the brand name from translations', async () => {
    const app = await render([]);
    expect(app.querySelector('.brand svg')?.getAttribute('aria-label')).toBe(hu.app.name);
  });

  it('shows the account button only when accounts are switched on', async () => {
    const button = `button[aria-label="${hu.account.open}"]`;
    expect((await render([])).querySelector(button)).toBeNull();
    TestBed.resetTestingModule();
    expect((await render(['email'])).querySelector(button)).not.toBeNull();
  });
});

describe('the menu', () => {
  it('names every item in words', async () => {
    const app = await render([]);
    const items = [...app.querySelectorAll('#mj-menu > *')].map((e) => e.textContent?.trim());
    expect(items).toEqual([
      hu.trips.title,
      hu.favorites.title,
      hu.extremes.open,
      hu.app.rangePages,
      hu.app.method,
      hu.legal.open,
    ]);
  });
});

describe('translation files', () => {
  const keys = (obj: object, prefix = ''): string[] =>
    Object.entries(obj).flatMap(([k, v]) =>
      typeof v === 'object' && v !== null ? keys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
    );

  it('en and hu have the same keys', () => {
    expect(keys(en).sort()).toEqual(keys(hu).sort());
  });

  it('the legal texts have the same structure in en and hu', () => {
    expect(keys(termsEn)).toEqual(keys(termsHu));
    expect(keys(privacyEn)).toEqual(keys(privacyHu));
  });
});
