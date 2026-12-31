import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';

import { emptyLedger } from '../../expenses/ledger';
import { CATALOG } from '../../stock/application/catalog.repository';
import { initialChoices } from '../../stock/domain/choices';
import type { Snapshot } from '../domain/archive';

import { DriveService } from './drive.service';

const key = 'livegreen-setup-complete';
export function finishSetup(): void {
  localStorage.setItem(key, 'yes');
}

// Even a shop with no products can have expenses, opening balances or custom lists.
export function isFresh(data: Snapshot): boolean {
  return (
    !data.items.length &&
    !data.sales.length &&
    JSON.stringify(data.choices) === JSON.stringify(initialChoices([])) &&
    JSON.stringify(data.ledger ?? emptyLedger()) === JSON.stringify(emptyLedger())
  );
}

export const firstLaunch: CanActivateFn = async (route) => {
  const router = inject(Router);
  const repo = inject(CATALOG);
  const recovery = route.routeConfig?.path === 'recover';
  let needed = false;
  if ('LiveGreenDrive' in window && !localStorage.getItem(key)) {
    const drive = inject(DriveService);
    if (!drive.enabled()) {
      try {
        needed = isFresh(await repo.snapshot());
      } catch {
        needed = true;
      }
    }
    if (!needed) finishSetup();
  }
  return needed === recovery || router.parseUrl(needed ? '/recover' : '/home');
};
