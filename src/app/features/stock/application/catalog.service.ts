import { Injectable, computed, inject, signal } from '@angular/core';

import { DriveService } from '../../backup/application/drive.service';
import { emptyLedger, type Ledger } from '../../expenses/ledger';
import type { Sale } from '../../sell/domain/sale';
import { type Catalog, type Change } from '../domain/choices';
import { createItem, type Item, type ItemDraft } from '../domain/item';

import { CATALOG } from './catalog.repository';

@Injectable()
export class CatalogService {
  private readonly drive = inject(DriveService, { optional: true });
  private readonly repository = inject(CATALOG);
  private readonly state = signal<Catalog>({ items: [], choices: { category: [], variant: [] } });
  readonly items = computed(() => this.state().items);
  readonly choices = computed(() => this.state().choices);
  private readonly history = signal<Sale[]>([]);
  readonly sales = this.history.asReadonly();
  readonly ledger = signal(emptyLedger());
  async saveLedger(next: Ledger): Promise<void> {
    const previous = this.ledger();
    await this.write(async () => {
      await this.repository.saveLedger(next, previous);
      this.ledger.set(next);
      return this.state();
    });
  }
  async checkout(sale: Sale): Promise<void> {
    await this.write(() => this.repository.checkout(sale));
    this.history.update((history) => [sale, ...history]);
  }
  private loading?: Promise<void>;
  private queue = Promise.resolve();
  load(): Promise<void> {
    return (this.loading ??= Promise.all([this.repository.list(), this.repository.sales(), this.repository.ledger()])
      .then(([state, sales, ledger]) => {
        this.ledger.set(ledger);
        this.state.set(state);
        this.history.set(sales);
      })
      .catch((error) => {
        this.loading = undefined;
        throw error;
      }));
  }
  private write(action: () => Promise<Catalog>): Promise<void> {
    const operation = this.queue
      .then(() => this.load())
      .then(action)
      .then((state) => {
        this.state.set(state);
        this.drive?.changed();
      });
    this.queue = operation.catch(() => undefined);
    return operation;
  }
  change(change: Change): Promise<void> {
    return this.write(() => this.repository.change(change));
  }
  remove(original: Item): Promise<void> {
    return this.write(() => this.repository.remove(original));
  }
  async update(original: Item, input: ItemDraft): Promise<Item> {
    const item = createItem({ ...input, code: original.code });
    await this.write(() => this.repository.update(item, original));
    return item;
  }
  async add(input: ItemDraft): Promise<Item> {
    const item = createItem(input);
    await this.write(() => this.repository.add(item));
    return item;
  }
}
