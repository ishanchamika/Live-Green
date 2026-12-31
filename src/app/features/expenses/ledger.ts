import type { Sale } from '../sell/domain/sale';

export const sources = ['Shop cash', 'Personal money', 'Bank account'] as const;
export interface Expense {
  id: string;
  day: string;
  category: string;
  cents: number;
  source: (typeof sources)[number];
  note: string;
}
export interface Ledger {
  expenses: Expense[];
  openings: Record<string, number>;
  categories: string[];
}
export function emptyLedger(): Ledger {
  return {
    expenses: [],
    openings: {},
    categories: [
      'Food',
      'Fuel',
      'Electricity',
      'Water',
      'Rent',
      'Transport',
      'Salaries',
      'Maintenance',
      'Communication',
      'Advertising',
      'Packaging',
      'Cleaning',
      'Other',
    ],
  };
}
export function money(value: string): number {
  const cents = Math.round(Number(value) * 100);
  if (!/^\d+(\.\d{1,2})?$/.test(value.trim()) || !Number.isSafeInteger(cents))
    throw new Error('Enter a valid rupee amount with up to two decimal places.');
  return cents;
}
export function summary(
  ledger: Ledger,
  sales: Pick<Sale, 'day' | 'total'>[],
  from: string,
  to: string,
): {
  expenses: Expense[];
  byCategory: [string, number][];
  revenue: number;
  total: number;
  cash: number;
  remaining: number;
  opening: number;
  expected: number;
} {
  const within = (row: { day: string }) => row.day >= from && row.day <= to;
  const expenses = ledger.expenses.filter(within);
  const revenue = sales.filter(within).reduce((n, s) => n + s.total, 0);
  const total = expenses.reduce((n, e) => n + e.cents, 0);
  const cash = expenses.reduce((n, e) => n + (e.source === 'Shop cash' ? e.cents : 0), 0);
  const remaining = revenue - cash;
  const opening = ledger.openings[from] ?? 0;
  const groups = new Map<string, number>();
  for (const row of expenses) groups.set(row.category, (groups.get(row.category) ?? 0) + row.cents);
  const byCategory = Array.from(groups.entries()).sort((a, b) => b[1] - a[1]);
  return { expenses, byCategory, revenue, total, cash, remaining, opening, expected: opening + remaining };
}
