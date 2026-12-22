import type { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/map/map.page'),
    // a gyerek-útvonal panelként nyílik a térkép fölött; a térkép nem épül újra
    children: [
      { path: '', children: [] },
      { path: 'trips', loadComponent: () => import('./features/trips/trips.page') },
    ],
  },
  { path: '**', redirectTo: '' },
];
