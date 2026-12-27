import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/map/map.page'),
    // a gyerek-útvonal panelként nyílik a térkép fölött; a térkép nem épül újra
    children: [
      { path: '', children: [] },
      { path: 'account', loadComponent: () => import('./features/account/account.page') },
      { path: 'observe', loadComponent: () => import('./features/account/observe.page') },
      { path: 'terms', loadComponent: () => import('./features/terms/terms.page') },
      { path: 'trips', loadComponent: () => import('./features/trips/trips.page') },
    ],
  },
  { path: '**', redirectTo: '' },
];
