import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite';

import { schemaV1 } from './schema-v1';

export async function openDatabase(): Promise<SQLiteDBConnection> {
  const sqlite = new SQLiteConnection(CapacitorSQLite);
  const db = await sqlite.createConnection('livegreen', false, 'no-encryption', 1, false);
  await db.open();
  await db.execute(schemaV1);
  await db.execute('CREATE TABLE IF NOT EXISTS catalog_options(id INTEGER PRIMARY KEY,lists TEXT NOT NULL);');
  const columns = await db.query('PRAGMA table_info(items)');
  if (!columns.values?.some((column) => column.name === 'quantity')) {
    await db.execute('ALTER TABLE items ADD COLUMN quantity INTEGER CHECK(quantity IS NULL OR quantity >= 0);');
  }
  if (!columns.values?.some((column) => column.name === 'photo'))
    await db.execute('ALTER TABLE items ADD COLUMN photo TEXT;');
  if (!columns.values?.some((column) => column.name === 'boughtDate'))
    await db.execute('ALTER TABLE items ADD COLUMN boughtDate TEXT;');
  if (!columns.values?.some((column) => column.name === 'buyingPriceCents'))
    await db.execute('ALTER TABLE items ADD COLUMN buyingPriceCents INTEGER CHECK(buyingPriceCents>=0);');
  if (!columns.values?.some((column) => column.name === 'LastModifiedDateTime'))
    await db.execute('ALTER TABLE items ADD COLUMN LastModifiedDateTime TEXT;');
  await db.execute(`CREATE TABLE IF NOT EXISTS sales (
 bill TEXT PRIMARY KEY NOT NULL, created TEXT NOT NULL, day TEXT NOT NULL, payment TEXT NOT NULL CHECK(payment='cash'),
 customer TEXT, subtotal INTEGER NOT NULL, discountMethod TEXT NOT NULL, discountInput TEXT NOT NULL, discountCents INTEGER NOT NULL, total INTEGER NOT NULL, received INTEGER NOT NULL, changeCents INTEGER NOT NULL, lines TEXT NOT NULL
 );`);
  await db.execute('CREATE TABLE IF NOT EXISTS expense_ledger(id INTEGER PRIMARY KEY, body TEXT NOT NULL);');
  return db;
}
