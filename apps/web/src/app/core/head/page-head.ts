import { DOCUMENT, type EnvironmentProviders, inject, provideAppInitializer } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { NavigationEnd, Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { combineLatest, filter } from 'rxjs';

const SITE = 'https://meteojoy.com';

/**
 * A lap címe, leírása és kanonikus címe, a felület nyelvén. A térkép állapota (hely, nap) az
 * URL-ben van, ezért a keresőknek minden változat a kezdőlap; csak a jogi oldalaknak (az útvonal
 * `doc` adata) van saját címük.
 */
export function providePageHead(): EnvironmentProviders {
  return provideAppInitializer(() => {
    const router = inject(Router);
    const transloco = inject(TranslocoService);
    const title = inject(Title);
    const meta = inject(Meta);
    const document = inject(DOCUMENT);
    const t = (key: string) => transloco.translate<string>(key);
    const canonical = document.createElement('link');
    canonical.rel = 'canonical';

    combineLatest([
      transloco.selectTranslation(),
      router.events.pipe(filter((event) => event instanceof NavigationEnd)),
    ]).subscribe(() => {
      let route = router.routerState.snapshot.root;
      while (route.firstChild) route = route.firstChild;
      const doc = route.data['doc'] as string | undefined;
      title.setTitle(doc ? `${t(`legal.${doc}`)} | ${t('app.name')}` : t('app.title'));
      meta.updateTag({ name: 'description', content: t('app.description') });
      canonical.href = `${SITE}/${doc ?? ''}`;
      document.head.append(canonical);
    });
  });
}
