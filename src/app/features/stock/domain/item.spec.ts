import { createItem } from './item';

describe('Catalog item', () => {
  const draft = {
    code: ' pt001 ',
    name: ' Clay pot ',
    variant: '6 inch',
    category: 'Pots',
    price: '12.30',
    buyingPrice: '7.50',
    quantity: '12',
    boughtDate: '2024-02-29',
  };
  it('normalizes codes and stores integer cents', () => {
    expect(createItem(draft, new Date('2025-01-02T12:30:00Z'))).toEqual({
      buyingPriceCents: 750,
      LastModifiedDateTime: '2025-01-02T12:30:00.000Z',
      code: 'PT001',
      name: 'Clay pot',
      variant: '6 inch',
      category: 'Pots',
      priceCents: 1230,
      photo: null,
      quantity: 12,
      boughtDate: '2024-02-29',
    });
  });
  it('distinguishes missing and zero buying prices', () => {
    expect(createItem({ ...draft, buyingPrice: '' }).buyingPriceCents).toBeNull();
    expect(createItem({ ...draft, buyingPrice: '0' }).buyingPriceCents).toBe(0);
  });
  for (const buyingPrice of ['-1', '1.123', '1e2'])
    it('rejects buying price ' + buyingPrice, () => expect(() => createItem({ ...draft, buyingPrice })).toThrow());
  for (const boughtDate of ['', '2023-02-29', '2024-13-01', '9999-12-31'])
    it('rejects bought date ' + boughtDate, () => expect(() => createItem({ ...draft, boughtDate })).toThrow());
  for (const price of ['', '-1', '1.001', '1e3', 'Infinity'])
    it('rejects ' + price, () => {
      expect(() => createItem({ ...draft, price })).toThrow();
    });
  for (const quantity of ['', '-1', '2.1', '1e2', '9007199254740992'])
    it('rejects quantity ' + quantity, () => expect(() => createItem({ ...draft, quantity })).toThrow());
  it('allows zero stock', () => expect(createItem({ ...draft, quantity: '0' }).quantity).toBe(0));
  it('requires a category', () => expect(() => createItem({ ...draft, category: ' ' })).toThrow());
});
