import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent } from '@ionic/angular';

import { PageBarComponent } from '../../shell/page-bar.component';
import { PeriodComponent } from '../home/period.component';
import { CatalogService } from '../stock/application/catalog.service';
import { localToday, type Item } from '../stock/domain/item';

import { calculate, cashCents, makeSale, SaleError, type BasketLine, type Discount, type Sale } from './domain/sale';

@Component({
  selector: 'app-sell',
  imports: [PageBarComponent, PeriodComponent, FormsModule, IonContent, DatePipe, DecimalPipe],
  templateUrl: './sell.page.html',
  styleUrl: './sell.page.scss',
})
export class SellPage {
  readonly catalog = inject(CatalogService);
  readonly query = signal('');
  readonly category = signal('');
  readonly categories = computed(() => [...new Set(this.catalog.items().map((i) => i.category))].sort());
  readonly products = computed(() =>
    this.catalog
      .items()
      .filter(
        (i) =>
          (!this.category() || i.category === this.category()) &&
          [i.name, i.code, i.variant].join(' ').toLowerCase().includes(this.query().trim().toLowerCase()),
      ),
  );
  readonly basket = signal<BasketLine[]>([]);
  readonly count = computed(() => this.basket().reduce((n, l) => n + l.units, 0));
  readonly subtotal = computed(() => this.basket().reduce((n, l) => n + l.item.priceCents * l.units, 0));
  readonly method = signal<Discount>('none');
  readonly discount = signal('');
  readonly cash = signal('');
  readonly customer = signal('');
  readonly totals = computed(() => {
    try {
      return { ...calculate(this.basket(), this.method(), this.discount()), error: '' };
    } catch (error) {
      return {
        error: error instanceof SaleError ? error.message : 'Check the bill.',
        total: 0,
        discountCents: 0,
        subtotal: this.subtotal(),
      };
    }
  });
  readonly balance = computed(() => {
    try {
      return cashCents(this.cash()) - this.totals().total;
    } catch {
      return null;
    }
  });
  readonly stale = computed(() =>
    this.basket().some(
      (l) =>
        !this.catalog
          .items()
          .some(
            (i) =>
              i.code === l.item.code &&
              i.LastModifiedDateTime === l.item.LastModifiedDateTime &&
              i.quantity === l.item.quantity,
          ),
    ),
  );
  readonly saving = signal(false);
  readonly message = signal('');
  readonly loaded = signal(false);
  readonly screen = signal<'products' | 'cart' | 'history' | 'receipt'>('products');
  readonly receipt = signal<Sale | null>(null);
  readonly today = signal(localToday());
  readonly earliest = computed(() =>
    this.catalog.sales().reduce((first, s) => (s.day < first ? s.day : first), this.today()),
  );
  private readonly dates = viewChild(PeriodComponent);
  readonly bills = computed(() => {
    const dates = this.dates();
    if (!dates?.valid()) return [];
    const { from, to } = dates.range();
    return this.catalog.sales().filter((s) => s.day >= from && s.day <= to);
  });
  private readonly content = viewChild(IonContent);
  constructor() {
    void this.catalog
      .load()
      .then(() => this.loaded.set(true))
      .catch(() => this.message.set('Could not load stock. Reload the app.'));
  }
  show(screen: 'products' | 'cart' | 'history' | 'receipt'): void {
    this.message.set('');
    if (screen === 'history') this.today.set(localToday());
    this.screen.set(screen);
    void this.content()?.scrollToTop();
  }
  inCart(item: Item): number {
    return this.basket().find((l) => l.item.code === item.code)?.units ?? 0;
  }
  setUnits(item: Item, units: number): void {
    if (!Number.isSafeInteger(units) || units < 0 || units > (item.quantity ?? 0)) {
      this.message.set('Enter a whole quantity within available stock.');
      return;
    }
    this.message.set('');
    const current = this.basket();
    if (!units) this.basket.set(current.filter((l) => l.item.code !== item.code));
    else if (this.inCart(item)) this.basket.set(current.map((l) => (l.item.code === item.code ? { ...l, units } : l)));
    else this.basket.set([...current, { item, units }]);
    this.cash.set('');
    if (!this.basket().length) this.reset();
  }
  enterUnits(line: BasketLine, input: HTMLInputElement): void {
    if (!/^\d+$/.test(input.value) || Number(input.value) < 1 || Number(input.value) > (line.item.quantity ?? 0)) {
      input.value = String(line.units);
      this.message.set('Choose 1 to ' + line.item.quantity + ' units.');
      return;
    }
    this.setUnits(line.item, Number(input.value));
  }
  setDiscount(method: Discount): void {
    this.method.set(method);
    this.discount.set('');
    this.cash.set('');
  }
  private reset(): void {
    this.basket.set([]);
    this.customer.set('');
    this.setDiscount('none');
    this.category.set('');
    this.query.set('');
  }
  clear(): void {
    this.reset();
    this.show('products');
  }
  exact(): void {
    this.cash.set((this.totals().total / 100).toFixed(2));
  }
  readonly fromHistory = signal(false);
  back(): void {
    if (!this.saving()) this.show(this.screen() === 'receipt' && this.fromHistory() ? 'history' : 'products');
  }
  openBill(sale: Sale): void {
    this.fromHistory.set(this.screen() === 'history');
    this.receipt.set(sale);
    this.show('receipt');
  }
  async complete(): Promise<void> {
    if (this.saving() || this.stale() || this.screen() !== 'cart') return;
    this.saving.set(true);
    try {
      const sale = makeSale(this.basket(), this.method(), this.discount(), this.cash(), this.customer());
      await this.catalog.checkout(sale);
      this.reset();
      this.openBill(sale);
    } catch (e) {
      this.message.set(
        e instanceof SaleError ? e.message : 'Sale could not be saved. Reload and check bills before retrying.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
