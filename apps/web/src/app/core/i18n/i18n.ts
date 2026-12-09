import { HttpClient } from '@angular/common/http';
import {
  DOCUMENT,
  type EnvironmentProviders,
  inject,
  isDevMode,
  makeEnvironmentProviders,
  provideAppInitializer,
  Service,
} from '@angular/core';
import {
  type Translation,
  type TranslocoLoader,
  TranslocoService,
  getBrowserLang,
  provideTransloco,
} from '@jsverse/transloco';

export const LANGS = ['hu', 'en'] as const;
export type Lang = (typeof LANGS)[number];

const isLang = (value: string | undefined): value is Lang => LANGS.includes(value as Lang);

@Service()
class JsonLoader implements TranslocoLoader {
  private readonly http = inject(HttpClient);
  getTranslation(lang: string) {
    return this.http.get<Translation>(`i18n/${lang}.json`);
  }
}

/** Fordítások a `public/i18n/{lang}.json` fájlokból; a `<html lang>` a nyelvvel együtt vált. */
export function provideI18n(): EnvironmentProviders {
  const browserLang = getBrowserLang();
  return makeEnvironmentProviders([
    provideTransloco({
      config: {
        availableLangs: [...LANGS],
        defaultLang: isLang(browserLang) ? browserLang : 'en',
        fallbackLang: 'en',
        missingHandler: { useFallbackTranslation: true, logMissingKey: isDevMode() },
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
      loader: JsonLoader,
    }),
    provideAppInitializer(() => {
      const html = inject(DOCUMENT).documentElement;
      inject(TranslocoService).langChanges$.subscribe((lang) => (html.lang = lang));
    }),
  ]);
}
