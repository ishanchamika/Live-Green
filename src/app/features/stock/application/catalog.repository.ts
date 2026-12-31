import { InjectionToken } from '@angular/core';

import type { Snapshot } from '../../backup/domain/archive';
import type { Ledger } from '../../expenses/ledger';
import type { Sale } from '../../sell/domain/sale';
import type { Catalog, Change } from '../domain/choices';
import type { Item } from '../domain/item';

export interface CatalogRepository {
  ledger(): Promise<Ledger>;
  saveLedger(next: Ledger, previous: Ledger): Promise<void>;
  sales(): Promise<Sale[]>;
  checkout(sale: Sale): Promise<Catalog>;
  snapshot(): Promise<Snapshot>;
  replace(data: Snapshot, expected: Snapshot): Promise<void>;
  list(): Promise<Catalog>;
  change(change: Change): Promise<Catalog>;
  remove(original: Item): Promise<Catalog>;
  update(item: Item, original: Item): Promise<Catalog>;
  add(item: Item): Promise<Catalog>;
}
export const CATALOG = new InjectionToken<CatalogRepository>('Catalog');
export class StaleItem extends Error {
  constructor() {
    super('This product changed. Reload Stock before editing it again.');
  }
}
export class DuplicateCode extends Error {
  constructor() {
    super('This code is already in use. Choose another code.');
  }
}
