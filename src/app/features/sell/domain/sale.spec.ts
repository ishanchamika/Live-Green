import { createItem } from '../../stock/domain/item';

import { calculate, deductStock, makeSale } from './sale';

describe('Cash sales', () => {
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
  const basket = [{ item, units: 2 }];
  it('rounds a percentage once per bill', () =>
    expect(calculate(basket, 'percent', '5')).toEqual({ subtotal: 2010, discountCents: 101, total: 1909 }));
  it('records a fixed discount and change without a customer', () => {
    const sale = makeSale(basket, 'amount', '1.10', '20', ' ');
    expect(sale).toMatchObject({
      payment: 'cash',
      customer: null,
      total: 1900,
      discountInput: '1.10',
      discountCents: 110,
      change: 100,
    });
    expect(sale.lines[0].buyingPriceCents).toBe(500);
    expect(deductStock([item], sale)[0].quantity).toBe(1);
    expect(() => deductStock([{ ...item, quantity: 1 }], sale)).toThrow();
  });
  it('rejects short payments', () => expect(() => makeSale(basket, 'none', '', '20', '')).toThrow());
  it('rejects excess discounts', () => {
    expect(() => calculate(basket, 'amount', '21')).toThrow();
    expect(() => calculate(basket, 'percent', '100.01')).toThrow();
  });
  it('checks quantities', () => {
    for (const units of [0, 4, 1.5]) expect(() => calculate([{ item, units }], 'none', '')).toThrow();
  });
});
