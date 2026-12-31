import { sources, type Ledger } from '../../expenses/ledger';
import { calculate, type Sale } from '../../sell/domain/sale';
import type { Catalog } from '../../stock/domain/choices';
import type { Item } from '../../stock/domain/item';

export interface Snapshot extends Catalog {
  sales: Sale[];
  ledger?: Ledger;
}
export interface Archive {
  version: number;
  schema: number;
  appVersion: string;
  created: string;
  data: Snapshot;
}
export class BackupError extends Error {}
export function check(ok: unknown): asserts ok {
  if (!ok) throw new BackupError('Invalid or incompatible Live Green backup.');
}
const text = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
const count = (v: number) => Number.isSafeInteger(v) && v >= 0;
const unique = (values: string[]) =>
  Array.isArray(values) && values.every(text) && new Set(values).size === values.length;
const instant = (value: string) => text(value) && Number.isFinite(Date.parse(value));
function validDay(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
}
export function normalize(item: Item): Item {
  return {
    ...item,
    boughtDate: item.boughtDate ?? null,
    quantity: item.quantity ?? null,
    photo: item.photo ?? null,
    buyingPriceCents: item.buyingPriceCents ?? null,
    LastModifiedDateTime: item.LastModifiedDateTime ?? null,
  };
}
export function validate(data: Snapshot): void {
  if (data.ledger !== undefined) {
    const { expenses, categories, openings } = data.ledger;
    check(unique(categories) && categories.length > 0 && Array.isArray(expenses) && unique(expenses.map((e) => e.id)));
    check(openings && typeof openings === 'object' && !Array.isArray(openings));
    for (const [day, value] of Object.entries(openings)) check(validDay(day) && count(value));
    for (const e of expenses)
      check(
        validDay(e.day) &&
          count(e.cents) &&
          e.cents > 0 &&
          sources.includes(e.source) &&
          text(e.category) &&
          typeof e.note === 'string',
      );
  }
  const { items, choices, sales } = data;
  check(Array.isArray(items) && Array.isArray(sales) && unique(choices.category) && unique(choices.variant));
  check(unique(items.map((i) => i.code.toUpperCase())) && unique(sales.map((s) => s.bill)));
  for (const i of items) {
    check(
      /^[A-Z0-9][A-Z0-9-]{0,29}$/.test(i.code) &&
        text(i.name) &&
        choices.category.includes(i.category) &&
        (i.variant === '' || choices.variant.includes(i.variant)),
    );
    check(
      count(i.priceCents) &&
        (i.buyingPriceCents === null || count(i.buyingPriceCents)) &&
        (i.quantity === null || count(i.quantity)),
    );
    check(
      (i.boughtDate === null || validDay(i.boughtDate)) &&
        (i.LastModifiedDateTime === null || instant(i.LastModifiedDateTime)),
    );
    check(i.photo == null || /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+={0,2}$/.test(i.photo));
  }
  for (const sale of sales) {
    check(
      instant(sale.created) &&
        validDay(sale.day) &&
        sale.payment === 'cash' &&
        (sale.customer === null || typeof sale.customer === 'string'),
    );
    check(
      ['none', 'amount', 'percent'].includes(sale.discountMethod) &&
        typeof sale.discountInput === 'string' &&
        Array.isArray(sale.lines) &&
        sale.lines.length > 0,
    );
    const basket = sale.lines.map((l) => {
      check(
        text(l.code) &&
          text(l.name) &&
          typeof l.variant === 'string' &&
          text(l.category) &&
          count(l.priceCents) &&
          (l.buyingPriceCents === null || count(l.buyingPriceCents)),
      );
      check(
        count(l.stockBefore) &&
          count(l.stockAfter) &&
          l.stockBefore - l.units === l.stockAfter &&
          l.lineTotal === l.units * l.priceCents,
      );
      return {
        item: { ...l, quantity: l.stockBefore, boughtDate: null, LastModifiedDateTime: l.revision },
        units: l.units,
      };
    });
    const totals = calculate(basket, sale.discountMethod, sale.discountInput);
    check(
      totals.subtotal === sale.subtotal &&
        totals.discountCents === sale.discountCents &&
        totals.total === sale.total &&
        count(sale.received) &&
        count(sale.change) &&
        sale.received - sale.total === sale.change,
    );
  }
}
export function unchanged(current: Snapshot, expected: Snapshot): void {
  if (JSON.stringify(current) !== JSON.stringify(expected))
    throw new BackupError('Records changed during backup. Start again to protect your latest data.');
}
