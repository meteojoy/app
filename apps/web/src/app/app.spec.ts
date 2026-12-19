import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../public/i18n/en.json';
import hu from '../../public/i18n/hu.json';
import { App } from './app';

describe('App', () => {
  it('labels the logo with the brand name from translations', async () => {
    TestBed.configureTestingModule({
      imports: [
        App,
        TranslocoTestingModule.forRoot({
          langs: { hu },
          translocoConfig: { availableLangs: ['hu'], defaultLang: 'hu' },
          preloadLangs: true,
        }),
      ],
      providers: [provideRouter([])],
    });
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector('.brand svg')
        ?.getAttribute('aria-label'),
    ).toBe(hu.app.name);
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
});
