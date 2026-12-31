import { normalize, type Snapshot, unchanged } from '../../backup/domain/archive';
import { emptyLedger, type Ledger } from '../../expenses/ledger';
import { deductStock, type Sale } from '../../sell/domain/sale';
import { type CatalogRepository, DuplicateCode, StaleItem } from '../application/catalog.repository';
import { type Catalog, type Change, initialChoices, changeChoice, checkItem } from '../domain/choices';
import type { Item } from '../domain/item';

export class BrowserCatalog implements CatalogRepository {
  private database?: Promise<IDBDatabase>;
  private open() {
    return (this.database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('live-green', 3);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: 'code' });
        if (!db.objectStoreNames.contains('choices')) db.createObjectStore('choices');
        db.createObjectStore('sales', { keyPath: 'bill' });
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
      request.onerror = () => reject(request.error);
    }));
  }
  async ledger(): Promise<Ledger> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const request = db.transaction('choices').objectStore('choices').get('ledger');
      request.onsuccess = () => resolve(request.result ?? emptyLedger());
      request.onerror = () => reject(request.error);
    });
  }
  async saveLedger(next: Ledger, previous: Ledger): Promise<void> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('choices', 'readwrite');
      const store = tx.objectStore('choices');
      const read = store.get('ledger');
      read.onsuccess = () => {
        if (JSON.stringify(read.result ?? emptyLedger()) !== JSON.stringify(previous)) tx.abort();
        else store.put(next, 'ledger');
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
    });
  }
  async snapshot(): Promise<Snapshot> {
    return this.archive();
  }
  async replace(data: Snapshot, expected: Snapshot): Promise<void> {
    await this.archive({ data, expected });
  }
  // Compare and replace within one transaction. A failed write rolls back all three stores.
  private async archive(replace?: { data: Snapshot; expected: Snapshot }): Promise<Snapshot> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['items', 'choices', 'sales'], replace ? 'readwrite' : 'readonly');
      const items = tx.objectStore('items'),
        options = tx.objectStore('choices'),
        sales = tx.objectStore('sales');
      const rows = items.getAll(),
        choices = options.get('lists'),
        ledger = options.get('ledger'),
        bills = sales.getAll();
      let current: Snapshot;
      tx.oncomplete = () => resolve(current);
      tx.onabort = () => reject(tx.error);
      bills.onsuccess = () => {
        try {
          current = {
            items: rows.result.map(normalize),
            choices: choices.result ?? initialChoices(rows.result),
            sales: bills.result,
            ledger: ledger.result ?? emptyLedger(),
          };
          if (!replace) return;
          unchanged(current, replace.expected);
          items.clear();
          options.clear();
          options.put(replace.data.ledger ?? emptyLedger(), 'ledger');
          sales.clear();
          for (const row of replace.data.items) items.add(row);
          options.add(replace.data.choices, 'lists');
          for (const bill of replace.data.sales) sales.add(bill);
        } catch (error) {
          reject(error);
          tx.abort();
        }
      };
    });
  }
  // Read and validate inside the same transaction, including across browser tabs.
  private async transact(change?: Change, item?: Item, original?: Item, sale?: Sale): Promise<Catalog> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(sale ? ['items', 'choices', 'sales'] : ['items', 'choices'], 'readwrite');
      const items = tx.objectStore('items');
      const options = tx.objectStore('choices');
      const rows = items.getAll();
      const saved = options.get('lists');
      let result: Catalog;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(!sale && tx.error?.name === 'ConstraintError' ? new DuplicateCode() : tx.error);
      saved.onsuccess = () => {
        try {
          const state: Catalog = {
            items: rows.result.map((row: Item) => ({
              ...row,
              quantity: row.quantity ?? null,
              boughtDate: row.boughtDate ?? null,
              buyingPriceCents: row.buyingPriceCents ?? null,
              LastModifiedDateTime: row.LastModifiedDateTime ?? null,
            })),
            choices: saved.result ?? initialChoices(rows.result),
          };
          result = change ? changeChoice(state, change) : state;
          if (!saved.result || change) options.put(result.choices, 'lists');
          if (change)
            result.items.forEach((row, index) => {
              if (row !== state.items[index]) items.put(row);
            });
          if (sale) {
            const updated = deductStock(state.items, sale);
            updated.forEach((row, index) => {
              if (row !== state.items[index]) items.put(row);
            });
            result.items = updated;
            tx.objectStore('sales').add(sale);
          }
          if (item) checkItem(item, result.choices);
          if (original) {
            const index = result.items.findIndex((row) => row.code === original.code);
            const current = result.items[index];
            if (
              !current ||
              current.code !== original.code ||
              current.name !== original.name ||
              current.category !== original.category ||
              current.variant !== original.variant ||
              current.quantity !== original.quantity ||
              current.buyingPriceCents !== original.buyingPriceCents ||
              current.LastModifiedDateTime !== original.LastModifiedDateTime ||
              current.boughtDate !== original.boughtDate ||
              (current.photo ?? null) !== (original.photo ?? null) ||
              current.priceCents !== original.priceCents
            )
              throw new StaleItem();
            if (item) {
              items.put(item);
              result.items[index] = item;
            } else {
              items.delete(original.code);
              result.items.splice(index, 1);
            }
          } else if (item) {
            items.add(item);
            result.items.push(item);
          }
        } catch (error) {
          reject(error);
          tx.abort();
        }
      };
    });
  }
  async sales(): Promise<Sale[]> {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const request = db.transaction('sales').objectStore('sales').getAll();
      request.onsuccess = () => resolve((request.result as Sale[]).sort((a, b) => b.created.localeCompare(a.created)));
      request.onerror = () => reject(request.error);
    });
  }
  checkout(sale: Sale): Promise<Catalog> {
    return this.transact(undefined, undefined, undefined, sale);
  }
  list(): Promise<Catalog> {
    return this.transact();
  }
  remove(original: Item): Promise<Catalog> {
    return this.transact(undefined, undefined, original);
  }
  update(item: Item, original: Item): Promise<Catalog> {
    return this.transact(undefined, item, original);
  }
  add(item: Item): Promise<Catalog> {
    return this.transact(undefined, item);
  }
  change(change: Change): Promise<Catalog> {
    return this.transact(change);
  }
}
