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

const isLang = (value: string | null | undefined): value is Lang => LANGS.includes(value as Lang);

/** A böngésző nyelve, ha van rá fordítás, különben angol. */
export function browserLang(): Lang {
  const lang = getBrowserLang();
  return isLang(lang) ? lang : 'en';
}

/** A felület nyelve induláskor: a `?lang=`, ennek híján a böngészőé. Mást nem tárolunk (ADR-0016). */
export function startLang(search: string): Lang {
  const wanted = new URLSearchParams(search).get('lang');
  return isLang(wanted) ? wanted : browserLang();
}

@Service()
class JsonLoader implements TranslocoLoader {
  private readonly http = inject(HttpClient);
  getTranslation(lang: string) {
    return this.http.get<Translation>(`i18n/${lang}.json`);
  }
}

/** Fordítások a `public/i18n/{lang}.json` fájlokból; a `<html lang>` a nyelvvel együtt vált. */
export function provideI18n(): EnvironmentProviders {
  return makeEnvironmentProviders([
    provideTransloco({
      config: {
        availableLangs: [...LANGS],
        defaultLang: startLang(location.search),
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
