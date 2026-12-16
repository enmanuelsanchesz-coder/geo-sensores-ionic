import type { Routes } from '@angular/router';

import { TabsPage } from './tabs.page';

export const routes: Routes = [
  {
    path: 'tabs',
    component: TabsPage,
    children: [
      {
        path: 'ubicacion',
        loadComponent: () => import('../ubicacion/ubicacion.page').then((m) => m.UbicacionPage),
      },
      {
        path: 'mapa',
        loadComponent: () => import('../mapa/mapa.page').then((m) => m.MapaPage),
      },
      {
        path: 'geocerca',
        loadComponent: () => import('../geocerca/geocerca.page').then((m) => m.GeocercaPage),
      },
      {
        path: 'sensores',
        loadComponent: () => import('../sensores/sensores.page').then((m) => m.SensoresPage),
      },
      {
        path: '',
        redirectTo: '/tabs/ubicacion',
        pathMatch: 'full',
      },
    ],
  },
  {
    path: '',
    redirectTo: '/tabs/ubicacion',
    pathMatch: 'full',
  },
];
