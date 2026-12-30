import { localToday, type Item } from '../../stock/domain/item';

export type Discount = 'none' | 'percent' | 'amount';
export interface BasketLine {
  item: Item;
  units: number;
}
export interface SaleLine {
  code: string;
  name: string;
  variant: string;
  category: string;
  units: number;
  priceCents: number;
  buyingPriceCents: number | null;
  lineTotal: number;
  stockBefore: number;
  stockAfter: number;
  revision: string | null;
}
export interface Sale {
  bill: string;
  created: string;
  day: string;
  payment: 'cash';
  customer: string | null;
  lines: SaleLine[];
  subtotal: number;
  discountMethod: Discount;
  discountInput: string;
  discountCents: number;
  total: number;
  received: number;
  change: number;
}
export class SaleError extends Error {}
function hundredths(text: string, label: string): number {
  const value = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(value)) throw new SaleError('Enter ' + label + ' with up to two decimal places.');
  const [whole, fraction = ''] = value.split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(amount) || amount > 999999999999) throw new SaleError('Amount is too large.');
  return amount;
}
export function calculate(
  lines: BasketLine[],
  method: Discount,
  input: string,
): Pick<Sale, 'subtotal' | 'discountCents' | 'total'> {
  let subtotal = 0;
  const seen = new Set<string>();
  for (const { item, units } of lines) {
    if (seen.has(item.code) || !Number.isSafeInteger(units) || units < 1 || units > (item.quantity ?? 0))
      throw new SaleError('Check the quantity for ' + item.code + '.');
    seen.add(item.code);
    subtotal += item.priceCents * units;
    if (!Number.isSafeInteger(subtotal) || subtotal > 999999999999) throw new SaleError('Bill is too large.');
  }
  const value = method === 'none' ? 0 : hundredths(input, 'a discount');
  if (method === 'percent' && value > 10000) throw new SaleError('Percentage cannot exceed 100%.');
  // Use basis points and round the discount once, on the whole bill.
  const discountCents = method === 'percent' ? Number((BigInt(subtotal) * BigInt(value) + 5000n) / 10000n) : value;
  if (discountCents > subtotal) throw new SaleError('Discount cannot exceed the subtotal.');
  return { subtotal, discountCents, total: subtotal - discountCents };
}
export function cashCents(text: string): number {
  return hundredths(text, 'cash received');
}
export function makeSale(basket: BasketLine[], method: Discount, input: string, cash: string, details: string): Sale {
  if (!basket.length) throw new SaleError('Add a product first.');
  const totals = calculate(basket, method, input);
  const received = cashCents(cash);
  if (received < totals.total) throw new SaleError('Cash received is below the total.');
  const now = new Date();
  const day = localToday(now);
  const bill =
    'LG-' +
    day.replaceAll('-', '') +
    '-' +
    Array.from(crypto.getRandomValues(new Uint8Array(6)), (n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  const lines = basket.map(({ item, units }) => {
    const stockBefore = item.quantity ?? 0;
    return {
      code: item.code,
      name: item.name,
      variant: item.variant,
      category: item.category,
      units,
      priceCents: item.priceCents,
      buyingPriceCents: item.buyingPriceCents,
      lineTotal: item.priceCents * units,
      stockBefore,
      stockAfter: stockBefore - units,
      revision: item.LastModifiedDateTime,
    };
  });
  return {
    bill,
    day,
    created: now.toISOString(),
    payment: 'cash',
    customer: details.trim() || null,
    lines,
    ...totals,
    discountMethod: method,
    discountInput: method === 'none' ? '' : input.trim(),
    received,
    change: received - totals.total,
  };
}
// Check the saved record immediately before the write, including other browser tabs.
export function deductStock(items: Item[], sale: Sale): Item[] {
  const byCode = new Map(items.map((item) => [item.code, item]));
  for (const line of sale.lines) {
    const item = byCode.get(line.code);
    if (
      !item ||
      item.LastModifiedDateTime !== line.revision ||
      item.quantity !== line.stockBefore ||
      item.priceCents !== line.priceCents ||
      item.buyingPriceCents !== line.buyingPriceCents ||
      item.name !== line.name ||
      item.variant !== line.variant ||
      line.units < 1 ||
      line.stockAfter < 0 ||
      line.stockAfter !== line.stockBefore - line.units
    )
      throw new SaleError(line.code + ' changed. Reload and rebuild the cart before taking payment.');
    byCode.set(item.code, { ...item, quantity: line.stockAfter, LastModifiedDateTime: sale.created });
  }
  return [...byCode.values()];
}
