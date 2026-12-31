import type { Routes } from '@angular/router';
import { Capacitor } from '@capacitor/core';

import { DriveService } from './features/backup/application/drive.service';
import { firstLaunch } from './features/backup/application/first-launch';
import { CATALOG } from './features/stock/application/catalog.repository';
import { CatalogService } from './features/stock/application/catalog.service';
import { BrowserCatalog } from './features/stock/data/browser-catalog';
import { SqliteCatalog } from './features/stock/data/sqlite-catalog';
import { MorePage, moreLinks } from './shell/more.page';
import { protectChanges } from './shell/page-bar.component';
import { PlannedPage } from './shell/planned.page';
import { TabsPage } from './shell/tabs.page';

export const routes: Routes = [
  {
    path: '',

    providers: [
      CatalogService,
      DriveService,
      {
        provide: CATALOG,
        useFactory: () => (Capacitor.isNativePlatform() ? new SqliteCatalog() : new BrowserCatalog()),
      },
    ],
    children: [
      {
        path: 'recover',
        canActivate: [firstLaunch],
        loadComponent: () => import('./features/backup/recovery.page').then((m) => m.RecoveryPage),
      },
      {
        path: '',
        component: TabsPage,
        canActivate: [firstLaunch],
        children: [
          { path: 'home', loadComponent: () => import('./features/home/home.page').then((m) => m.HomePage) },
          {
            path: 'stock',
            canDeactivate: [protectChanges],
            loadComponent: () => import('./features/stock/stock.page').then((m) => m.StockPage),
          },
          { path: 'sell', loadComponent: () => import('./features/sell/sell.page').then((m) => m.SellPage) },
          {
            path: 'more/options',
            canDeactivate: [protectChanges],
            loadComponent: () => import('./features/stock/choices.page').then((m) => m.ChoicesPage),
          },
          {
            path: 'more/backup',
            canDeactivate: [protectChanges],
            loadComponent: () => import('./features/backup/backup.page').then((m) => m.BackupPage),
          },
          {
            path: 'more/expenses',
            canDeactivate: [protectChanges],
            loadComponent: () => import('./features/expenses/expenses.page').then((m) => m.ExpensesPage),
          },
          { path: 'more', component: MorePage },
          ...moreLinks.map((link) => ({ path: 'more/' + link.path, component: PlannedPage, data: link })),
          { path: 'purchase', redirectTo: 'more/purchase' },
          { path: 'expenses', redirectTo: 'more/expenses' },
          {
            path: 'reports',
            component: PlannedPage,
            data: { title: 'Reports', description: 'Review sales, wastage and profit.' },
          },
          { path: '', pathMatch: 'full', redirectTo: 'home' },
          { path: '**', redirectTo: 'home' },
        ],
      },
    ],
  },
];
