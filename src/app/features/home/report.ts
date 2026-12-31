import { summary, type Ledger } from '../expenses/ledger';
import type { Sale } from '../sell/domain/sale';
import { localToday } from '../stock/domain/item';

export const periods = [
  'Today',
  'Yesterday',
  'This week',
  'Last week',
  'This month',
  'Last month',
  'This year',
  'Custom range',
] as const;
export type Period = (typeof periods)[number];
export interface Range {
  from: string;
  to: string;
}
export function shiftDay(day: string, offset: number): string {
  const date = new Date(day + 'T12:00:00');
  date.setDate(date.getDate() + offset);
  return localToday(date);
}
export function periodRange(period: Period, today: string, custom: Range): Range {
  const date = new Date(today + 'T12:00:00');
  const monday = shiftDay(today, -((date.getDay() + 6) % 7));
  const month = today.slice(0, 8) + '01';
  const yesterday = shiftDay(today, -1);
  switch (period) {
    case 'Today':
      return { from: today, to: today };
    case 'Yesterday':
      return { from: yesterday, to: yesterday };
    case 'This week':
      return { from: monday, to: today };
    case 'Last week':
      return { from: shiftDay(monday, -7), to: shiftDay(monday, -1) };
    case 'This month':
      return { from: month, to: today };
    case 'Last month': {
      const end = shiftDay(month, -1);
      return { from: end.slice(0, 8) + '01', to: end };
    }
    case 'This year':
      return { from: today.slice(0, 4) + '-01-01', to: today };
    case 'Custom range':
      return custom;
  }
}
interface ProductSales {
  code: string;
  name: string;
  units: number;
  missing: number;
}
export interface Report {
  cash: ReturnType<typeof summary>;
  bills: Sale[];
  units: number;
  discounts: number;
  products: ProductSales[];
  cost: number;
  missing: number;
  profitLimit: number;
}
export function report(sales: Sale[], ledger: Ledger, { from, to }: Range): Report {
  const bills = sales.filter((s) => s.day >= from && s.day <= to);
  const cash = summary(ledger, bills, from, to);
  const groups = new Map<string, ProductSales>();
  let units = 0,
    discounts = 0,
    cost = 0,
    missing = 0;
  for (const bill of bills) {
    discounts += bill.discountCents;
    for (const line of bill.lines) {
      const group = groups.get(line.code) ?? {
        code: line.code,
        name: (line.name + ' ' + line.variant).trim(),
        units: 0,
        missing: 0,
      };
      units += line.units;
      group.units += line.units;
      if (line.buyingPriceCents == null) {
        missing += line.units;
        group.missing += line.units;
      } else cost += line.buyingPriceCents * line.units;
      groups.set(line.code, group);
    }
  }
  return {
    cash,
    bills,
    units,
    discounts,
    cost,
    missing,
    profitLimit: cash.revenue - cost - cash.total,
    products: [...groups.values()].sort((a, b) => b.units - a.units),
  };
}
