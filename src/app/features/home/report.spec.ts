import { emptyLedger } from '../expenses/ledger';
import { makeSale } from '../sell/domain/sale';
import { createItem } from '../stock/domain/item';

import { periodRange, report } from './report';

describe('Dashboard periods and profit', () => {
  const day = '2024-03-01';
  const range = { from: day, to: day };
  it('uses complete previous months and Monday-based weeks across years', () => {
    expect(periodRange('Last month', day, range)).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(periodRange('Last week', '2024-01-01', range)).toEqual({ from: '2023-12-25', to: '2023-12-31' });
    expect(periodRange('This week', day, range)).toEqual({ from: '2024-02-26', to: day });
    expect(periodRange('Yesterday', '2025-01-01', range).from).toBe('2024-12-31');
  });
  const item = createItem({
    name: 'Rose',
    category: 'Flowers',
    variant: '',
    code: 'F1',
    price: '10.05',
    quantity: '3',
    buyingPrice: '5',
    boughtDate: '2024-02-29',
  });
  const sale = { ...makeSale([{ item, units: 2 }], 'amount', '1.10', '20', ''), day };
  it('counts net receipts once, subtracts recorded costs and all expense sources, and ignores opening cash', () => {
    const ledger = emptyLedger();
    ledger.openings[day] = 50000;
    ledger.expenses = [{ day, cents: 1000, source: 'Bank account', id: 'a', category: 'Rent', note: '' }];
    const result = report([sale, { ...sale, day: '2024-02-29' }], ledger, range);
    expect(result).toMatchObject({
      cost: 1000,
      profitLimit: -100,
      units: 2,
      missing: 0,
      discounts: 110,
      cash: { remaining: 1900 },
    });
  });
  it('distinguishes missing buying prices from zero and groups repeated sales', () => {
    const bills = [null, 0].map((buyingPriceCents) => ({
      ...sale,
      lines: sale.lines.map((l) => ({ ...l, buyingPriceCents })),
    }));
    expect(report(bills, emptyLedger(), range)).toMatchObject({
      units: 4,
      missing: 2,
      products: [{ code: 'F1', units: 4, missing: 2 }],
    });
  });
});
