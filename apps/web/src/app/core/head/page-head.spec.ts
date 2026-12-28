import { Component, DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import en from '../../../../public/i18n/en.json';
import hu from '../../../../public/i18n/hu.json';
import { providePageHead } from './page-head';

@Component({ template: '' })
class Page {}

describe('page head', () => {
  function head() {
    const document = TestBed.inject(DOCUMENT);
    const links = document.head.querySelectorAll<HTMLLinkElement>('link[rel=canonical]');
    return {
      title: document.title,
      description: document.head.querySelector<HTMLMetaElement>('meta[name=description]')?.content,
      canonical: [...links].map((link) => link.href),
    };
  }

  it('follows the page and the language, and leaves the map state out of the canonical', async () => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en, hu },
          translocoConfig: { availableLangs: ['en', 'hu'], defaultLang: 'hu' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideRouter([
          { path: '', component: Page },
          { path: 'terms', component: Page, data: { doc: 'terms' } },
        ]),
        providePageHead(),
      ],
    });
    const router = TestBed.inject(Router);

    await router.navigateByUrl('/?a=hiking&d=2026-12-09&lat=47.15');
    expect(head()).toEqual({
      title: hu.app.title,
      description: hu.app.description,
      canonical: ['https://meteojoy.com/'],
    });

    await router.navigateByUrl('/terms?lat=47.15');
    TestBed.inject(TranslocoService).setActiveLang('en');
    expect(head()).toEqual({
      title: 'Terms of use | MeteoJoy',
      description: en.app.description,
      canonical: ['https://meteojoy.com/terms'],
    });
  });
});
