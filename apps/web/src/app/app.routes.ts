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
      {
        path: 'privacy',
        loadComponent: () => import('./features/legal/legal.page'),
        data: { doc: 'privacy' },
      },
      {
        path: 'terms',
        loadComponent: () => import('./features/legal/legal.page'),
        data: { doc: 'terms' },
      },
      { path: 'extremes', loadComponent: () => import('./features/extremes/extremes.page') },
      {
        path: 'favorites',
        loadComponent: () => import('./features/favorites/favorites.page'),
      },
      { path: 'nearby', loadComponent: () => import('./features/trips/nearby.page') },
      { path: 'trips', loadComponent: () => import('./features/trips/trips.page') },
    ],
  },
  { path: '**', redirectTo: '' },
];
