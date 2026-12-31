import { emptyLedger, money, summary } from './ledger';

describe('Expense ledger', () => {
  it('keeps opening cash out of net sales and counts only shop payments against the drawer', () => {
    const ledger = emptyLedger();
    const day = '2026-06-02';
    ledger.openings[day] = 500000;
    ledger.expenses = [
      { id: '1', day, category: 'Fuel', source: 'Shop cash', note: '', cents: 330000 },
      { id: '2', day, category: 'Electricity', source: 'Bank account', note: '', cents: 450000 },
      { id: '3', day, category: 'Water', source: 'Personal money', note: '', cents: 150000 },
      { id: '4', day: '2026-06-01', category: 'Food', source: 'Shop cash', note: '', cents: 10000 },
    ];
    const sales = [
      { day, total: 2000000 },
      { day: '2026-06-03', total: 1000 },
    ];
    expect(summary(ledger, sales, day, day)).toMatchObject({ total: 930000, remaining: 1670000, expected: 2170000 });
    expect(summary(ledger, sales, '2026-06-01', day).remaining).toBe(1660000);
    expect(summary(ledger, sales, '2026-06-01', '2026-06-01').expected).toBe(-10000);
  });
  it('rejects invalid rupee inputs', () => {
    expect(money('10.05')).toBe(1005);
    for (const raw of ['', '-1', '1.001', 'Infinity', '1e3']) expect(() => money(raw)).toThrow();
  });
});
