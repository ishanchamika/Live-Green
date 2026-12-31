import { openDatabase } from '../../../core/database/open-database';
import { normalize, type Snapshot, unchanged } from '../../backup/domain/archive';
import { emptyLedger, type Ledger } from '../../expenses/ledger';
import { deductStock, type Sale } from '../../sell/domain/sale';
import { type CatalogRepository, DuplicateCode, StaleItem } from '../application/catalog.repository';
import { type Catalog, type Change, initialChoices, changeChoice, checkItem } from '../domain/choices';
import type { Item } from '../domain/item';

export class SqliteCatalog implements CatalogRepository {
  private readonly database = openDatabase();
  async ledger(): Promise<Ledger> {
    const db = await this.database;
    const body = (await db.query('SELECT body FROM expense_ledger WHERE id=1')).values?.[0]?.body;
    return body ? JSON.parse(body) : emptyLedger();
  }
  async saveLedger(next: Ledger, previous: Ledger): Promise<void> {
    const db = await this.database;
    await db.beginTransaction();
    try {
      if (JSON.stringify(await this.ledger()) !== JSON.stringify(previous)) throw new Error('Stale ledger');
      await db.run('INSERT OR REPLACE INTO expense_ledger(id,body) VALUES(1,?)', [JSON.stringify(next)], false);
      await db.commitTransaction();
    } catch (error) {
      await db.rollbackTransaction();
      throw error;
    }
  }
  async snapshot(): Promise<Snapshot> {
    const state = await this.list();
    return {
      items: state.items.map(normalize).sort((a, b) => a.code.localeCompare(b.code)),
      choices: state.choices,
      ledger: await this.ledger(),
      sales: (await this.sales()).sort((a, b) => a.bill.localeCompare(b.bill)),
    };
  }
  async replace(data: Snapshot, expected: Snapshot): Promise<void> {
    const db = await this.database;
    await db.beginTransaction();
    try {
      unchanged(await this.snapshot(), expected);
      await db.run(
        'INSERT OR REPLACE INTO expense_ledger(id,body) VALUES(1,?)',
        [JSON.stringify(data.ledger ?? emptyLedger())],
        false,
      );
      for (const table of ['items', 'sales', 'catalog_options']) await db.run('DELETE FROM ' + table, [], false);
      await db.run('INSERT INTO catalog_options(id,lists) VALUES(1,?)', [JSON.stringify(data.choices)], false);
      for (const i of data.items)
        await db.run(
          'INSERT INTO items(code,name,category,variant,priceCents,quantity,photo,boughtDate,buyingPriceCents,LastModifiedDateTime) VALUES(?,?,?,?,?,?,?,?,?,?)',
          [
            i.code,
            i.name,
            i.category,
            i.variant,
            i.priceCents,
            i.quantity,
            i.photo ?? null,
            i.boughtDate,
            i.buyingPriceCents,
            i.LastModifiedDateTime,
          ],
          false,
        );
      for (const s of data.sales)
        await db.run(
          'INSERT INTO sales(bill,created,day,payment,customer,subtotal,discountMethod,discountInput,discountCents,total,received,changeCents,lines) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
          [
            s.bill,
            s.created,
            s.day,
            s.payment,
            s.customer,
            s.subtotal,
            s.discountMethod,
            s.discountInput,
            s.discountCents,
            s.total,
            s.received,
            s.change,
            JSON.stringify(s.lines),
          ],
          false,
        );
      await db.commitTransaction();
    } catch (error) {
      await db.rollbackTransaction();
      throw error;
    }
  }
  async sales(): Promise<Sale[]> {
    const db = await this.database;
    const rows = (await db.query('SELECT *, changeCents AS cashChange FROM sales ORDER BY created DESC')).values ?? [];
    return rows.map((row) => ({ ...row, change: row.cashChange, lines: JSON.parse(row.lines) }));
  }
  async checkout(sale: Sale): Promise<Catalog> {
    const db = await this.database;
    const state = await this.list();
    const items = deductStock(state.items, sale);
    await db.beginTransaction();
    try {
      for (const line of sale.lines) {
        const result = await db.run(
          'UPDATE items SET quantity=?, LastModifiedDateTime=? WHERE code=? AND quantity=? AND LastModifiedDateTime IS ? AND priceCents=?',
          [line.stockAfter, sale.created, line.code, line.stockBefore, line.revision, line.priceCents],
          false,
        );
        if (result.changes?.changes !== 1) throw new StaleItem();
      }
      await db.run(
        'INSERT INTO sales(bill,created,day,payment,customer,subtotal,discountMethod,discountInput,discountCents,total,received,changeCents,lines) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [
          sale.bill,
          sale.created,
          sale.day,
          sale.payment,
          sale.customer,
          sale.subtotal,
          sale.discountMethod,
          sale.discountInput,
          sale.discountCents,
          sale.total,
          sale.received,
          sale.change,
          JSON.stringify(sale.lines),
        ],
        false,
      );
      await db.commitTransaction();
      return { ...state, items };
    } catch (error) {
      await db.rollbackTransaction();
      throw error;
    }
  }
  async list(): Promise<Catalog> {
    const db = await this.database;
    const items: Item[] =
      (
        await db.query(
          'SELECT code,name,category,variant,priceCents,quantity,photo,boughtDate,buyingPriceCents,LastModifiedDateTime FROM items',
        )
      ).values ?? [];
    const data = (await db.query('SELECT lists FROM catalog_options WHERE id=1')).values?.[0]?.lists;
    const choices = data ? JSON.parse(data) : initialChoices(items);
    if (!data) await db.run('INSERT OR IGNORE INTO catalog_options(id,lists) VALUES(1,?)', [JSON.stringify(choices)]);
    return { items, choices };
  }
  async add(item: Item): Promise<Catalog> {
    const state = await this.list();
    checkItem(item, state.choices);
    const db = await this.database;
    const result = await db.run(
      'INSERT INTO items(code,name,category,variant,priceCents,quantity,photo,boughtDate,buyingPriceCents,LastModifiedDateTime) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(code) DO NOTHING',
      [
        item.code,
        item.name,
        item.category,
        item.variant,
        item.priceCents,
        item.quantity,
        item.photo ?? null,
        item.boughtDate,
        item.buyingPriceCents,
        item.LastModifiedDateTime,
      ],
    );
    if (result.changes?.changes === 0) throw new DuplicateCode();
    state.items.push(item);
    return state;
  }
  async remove(original: Item): Promise<Catalog> {
    const db = await this.database;
    const state = await this.list();
    const result = await db.run(
      'DELETE FROM items WHERE code=? AND name=? AND category=? AND variant=? AND priceCents=? AND quantity IS ? AND photo IS ? AND boughtDate IS ? AND buyingPriceCents IS ? AND LastModifiedDateTime IS ?',
      [
        original.code,
        original.name,
        original.category,
        original.variant,
        original.priceCents,
        original.quantity,
        original.photo ?? null,
        original.boughtDate,
        original.buyingPriceCents,
        original.LastModifiedDateTime,
      ],
    );
    if (result.changes?.changes !== 1) throw new StaleItem();
    state.items = state.items.filter((row) => row.code !== original.code);
    return state;
  }
  async update(item: Item, original: Item): Promise<Catalog> {
    const state = await this.list();
    checkItem(item, state.choices);
    const db = await this.database;
    const result = await db.run(
      'UPDATE items SET name=?,category=?,variant=?,priceCents=?,quantity=?,photo=?,boughtDate=?,buyingPriceCents=?,LastModifiedDateTime=? WHERE code=? AND name=? AND category=? AND variant=? AND priceCents=? AND quantity IS ? AND photo IS ? AND boughtDate IS ? AND buyingPriceCents IS ? AND LastModifiedDateTime IS ?',
      [
        item.name,
        item.category,
        item.variant,
        item.priceCents,
        item.quantity,
        item.photo ?? null,
        item.boughtDate,
        item.buyingPriceCents,
        item.LastModifiedDateTime,
        original.code,
        original.name,
        original.category,
        original.variant,
        original.priceCents,
        original.quantity,
        original.photo ?? null,
        original.boughtDate,
        original.buyingPriceCents,
        original.LastModifiedDateTime,
      ],
    );
    if (result.changes?.changes !== 1) throw new StaleItem();
    state.items = state.items.map((row) => (row.code === original.code ? item : row));
    return state;
  }
  async change(change: Change): Promise<Catalog> {
    const db = await this.database;
    const modified = new Date().toISOString();
    const state = changeChoice(await this.list(), change, modified);
    const statements = [
      { statement: 'UPDATE catalog_options SET lists=? WHERE id=1', values: [JSON.stringify(state.choices)] },
    ];
    if (change.previous && change.next && change.next.trim() !== change.previous) {
      const column = change.field === 'category' ? 'category' : 'variant';
      statements.push({
        statement: `UPDATE items SET ${column}=?,LastModifiedDateTime=? WHERE ${column}=?`,
        values: [change.next.trim(), modified, change.previous],
      });
    }
    await db.executeSet(statements, true);
    return state;
  }
}
