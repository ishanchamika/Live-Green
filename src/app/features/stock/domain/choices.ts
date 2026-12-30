import { categories, InvalidItem, type Item } from './item';

export type Field = 'category' | 'variant';
export type Choices = Record<Field, string[]>;
export interface Catalog {
  items: Item[];
  choices: Choices;
}
export interface Change {
  field: Field;
  previous: string;
  next: string | null;
}
export function initialChoices(items: Item[]): Choices {
  const variants = [
    'Small',
    'Medium',
    'Large',
    '6 inch',
    '8 inch',
    '10 inch',
    '12 inch',
    '1 kg',
    '5 kg',
    'Single stem',
  ];
  return {
    category: [...new Set([...categories, ...items.map((i) => i.category)])],
    variant: [...new Set([...variants, ...items.map((i) => i.variant).filter(Boolean)])],
  };
}
export function checkItem(item: Item, choices: Choices): void {
  if (!choices.category.includes(item.category) || (item.variant && !choices.variant.includes(item.variant)))
    throw new InvalidItem('Choose a saved category and a valid size or type.');
}
export function changeChoice(
  state: Catalog,
  { field, previous, next }: Change,
  modified = new Date().toISOString(),
): Catalog {
  const list = state.choices[field];
  const name = next?.trim() ?? '';
  if (previous && !list.includes(previous)) throw new InvalidItem('This entry has changed. Reload the page.');
  if (next !== null && !name) throw new InvalidItem('Enter a name.');
  if (next === null && (!previous || state.items.some((i) => i[field] === previous)))
    throw new InvalidItem('Products still use this entry.');
  if (name && list.some((v) => v !== previous && v.toLowerCase() === name.toLowerCase()))
    throw new InvalidItem('That name already exists.');
  const values = list.filter((v) => v !== previous);
  if (name) values.push(name);
  const items = state.items.map((i) =>
    previous && name !== previous && i[field] === previous
      ? { ...i, [field]: name, LastModifiedDateTime: modified }
      : i,
  );
  return { items, choices: { ...state.choices, [field]: values.sort((a, b) => a.localeCompare(b)) } };
}
