import { changeChoice, initialChoices, checkItem } from './choices';

describe('Product options', () => {
  const item = {
    name: 'Mint',
    code: 'M',
    category: 'Legacy',
    variant: 'Bag',
    priceCents: 100,
    quantity: 5,
    boughtDate: null,
    buyingPriceCents: null,
    LastModifiedDateTime: null,
  };
  const state = { items: [item], choices: initialChoices([item]) };
  it('timestamps only products affected by an option rename', () => {
    const stamp = '2026-01-01T12:00:00.000Z';
    const other = { ...item, code: 'T', category: 'Tools' };
    const changed = changeChoice(
      { ...state, items: [item, other] },
      { field: 'category', previous: 'Legacy', next: 'Herbs' },
      stamp,
    );
    expect(changed.items.map((row) => row.LastModifiedDateTime)).toEqual([stamp, null]);
  });
  it('keeps existing values', () => {
    expect(state.choices.category).toContain('Legacy');
    expect(state.choices.variant).toContain('Bag');
  });
  it('blocks duplicate names', () =>
    expect(() => changeChoice(state, { field: 'variant', previous: '', next: ' bag ' })).toThrow());
  it('blocks deleting a linked value', () =>
    expect(() => changeChoice(state, { field: 'category', previous: 'Legacy', next: null })).toThrow());
  it('rejects unknown sizes', () => expect(() => checkItem({ ...item, variant: 'missing' }, state.choices)).toThrow());
  it('allows no size', () => expect(() => checkItem({ ...item, variant: '' }, state.choices)).not.toThrow());
});
