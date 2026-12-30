export class InvalidItem extends Error {}
export interface Item {
  code: string;
  name: string;
  category: string;
  variant: string;
  priceCents: number;
  buyingPriceCents: number | null;
  LastModifiedDateTime: string | null;
  quantity: number | null;
  boughtDate: string | null;
  photo?: string | null;
}
export const categories = ['Flowers', 'Plants', 'Vegetable plants', 'Pots and grow bags', 'Fertilizers', 'Tools'];
export type ItemDraft = Omit<
  Item,
  'priceCents' | 'buyingPriceCents' | 'LastModifiedDateTime' | 'quantity' | 'boughtDate'
> & {
  boughtDate: string;
  price: string;
  buyingPrice: string;
  quantity: string;
};
export function localToday(now = new Date()): string {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join(
    '-',
  );
}
function parsePrice(raw: string, label: string): number {
  const text = raw.trim();
  const cents = Math.round(Number(text) * 100);
  if (!/^\d+(\.\d{1,2})?$/.test(text) || !Number.isSafeInteger(cents) || cents > 99999999999)
    throw new InvalidItem('Enter a ' + label + ' from 0 to 999999999.99 with up to two decimals.');
  return cents;
}
export function createItem(input: ItemDraft, now = new Date()): Item {
  const boughtDate = input.boughtDate;
  if (!boughtDate) throw new InvalidItem('Choose the date you bought this product.');
  const parsed = new Date(boughtDate + 'T00:00:00Z');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(boughtDate) ||
    !Number.isFinite(parsed.getTime()) ||
    parsed.getUTCFullYear() < 1 ||
    parsed.toISOString().slice(0, 10) !== boughtDate
  )
    throw new InvalidItem('Choose a valid purchase date.');
  if (boughtDate > localToday(now)) throw new InvalidItem('The bought date cannot be in the future.');
  const text = input.quantity.trim();
  const quantity = Number(text);
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(quantity))
    throw new InvalidItem('Enter a whole quantity of zero or more.');
  const code = input.code.trim().toUpperCase();
  const name = input.name.trim();
  const category = input.category.trim();
  const variant = input.variant.trim();
  if (!/^[A-Z0-9][A-Z0-9-]{0,29}$/.test(code)) throw new InvalidItem('Use letters, digits and hyphens for the code.');
  if (!name || !category) throw new InvalidItem('Enter a product name and category.');
  const priceCents = parsePrice(input.price, 'selling price');
  const buyingPriceCents = input.buyingPrice.trim() ? parsePrice(input.buyingPrice, 'buying price') : null;
  return {
    buyingPriceCents,
    LastModifiedDateTime: now.toISOString(),
    code,
    name,
    category,
    variant,
    priceCents,
    quantity,
    boughtDate,
    photo: input.photo ?? null,
  };
}
