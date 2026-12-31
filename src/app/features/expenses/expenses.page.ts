import { DecimalPipe } from '@angular/common';
import { Component, inject, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { IonContent } from '@ionic/angular';

import { discardChanges, PageBarComponent } from '../../shell/page-bar.component';
import { CatalogService } from '../stock/application/catalog.service';
import { localToday } from '../stock/domain/item';

import { CashComponent } from './cash.component';
import { type Expense, type Ledger, money, sources, summary } from './ledger';

@Component({
  selector: 'app-expenses',
  imports: [PageBarComponent, DecimalPipe, FormsModule, IonContent, CashComponent],
  templateUrl: './expenses.page.html',
  styles: `
    .quiet {
      background: #e1ecdf;
      color: #164932;
    }
    .danger,
    [role='alert'] {
      color: #a22222;
    }
    .danger {
      background: #fff1ec;
    }
    .grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    label,
    input,
    select {
      min-width: 0;
    }
    article {
      font-size: 14px;
    }
    .total {
      background: #164932;
      color: white;
      padding: 20px;
      border-radius: 16px;
      margin-top: 16px;
    }
    strong {
      display: block;
      font-size: 26px;
      margin-top: 6px;
    }
    details {
      margin: 18px 0;
    }
    summary {
      color: #176447;
      font-weight: 600;
      cursor: pointer;
      padding: 8px 0;
    }
    section {
      flex-wrap: wrap;
    }
    .entry {
      width: 100%;
      background: white;
      color: #164932;
      display: flex;
      justify-content: space-between;
      text-align: left;
      gap: 10px;
      margin: 8px 0;
      overflow-wrap: anywhere;
    }
  `,
})
export class ExpensesPage {
  private readonly change = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  readonly catalog = inject(CatalogService);
  readonly sources = sources;
  today = localToday();
  from = this.today;
  to = this.today;
  period = 'Today';
  filter = '';
  source = '';
  search = '';
  savedOpening = false;
  opening = '';
  categoryName = '';
  rename = '';
  draft?: Expense;
  amount = '';
  error = '';
  busy = false;
  ready = false;
  get ledger(): Ledger {
    return this.catalog.ledger();
  }
  get totals(): ReturnType<typeof summary> {
    return summary(this.ledger, this.catalog.sales(), this.from, this.to);
  }
  get filtered(): Expense[] {
    return this.totals.expenses
      .filter(
        (e) =>
          (!this.filter || this.filter === e.category) &&
          (!this.source || this.source === e.source) &&
          (e.category + ' ' + e.note).toLowerCase().includes(this.search.trim().toLowerCase()),
      )
      .sort((a, b) => b.day.localeCompare(a.day));
  }
  get categories(): string[] {
    return Array.from(new Set([...this.ledger.categories, ...this.ledger.expenses.map((e) => e.category)]));
  }
  async ionViewWillEnter(): Promise<void> {
    this.today = localToday();
    try {
      await this.catalog.load();
      this.ready = true;
      const params = this.route.snapshot.queryParamMap;
      const from = params.get('from'),
        to = params.get('to');
      if (
        from &&
        to &&
        /^\d{4}-\d{2}-\d{2}$/.test(from) &&
        /^\d{4}-\d{2}-\d{2}$/.test(to) &&
        from <= to &&
        to <= this.today
      ) {
        this.from = from;
        this.to = to;
        this.search = this.filter = this.source = '';
        this.range(from === this.today ? 'Today' : 'Custom');
      } else this.range(this.period);
      this.change.markForCheck();
    } catch {
      this.error = 'Cannot load expenses. Reload the app.';
      this.change.markForCheck();
    }
  }
  range(period: string): void {
    this.savedOpening = false;
    this.period = period;
    const date = new Date();
    if (period === 'This week') date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    if (period === 'This month') date.setDate(1);
    if (period === 'This year') date.setMonth(0, 1);
    if (period !== 'Custom') {
      this.from = localToday(date);
      this.to = this.today;
    }
    this.initialOpening = this.opening = ((this.ledger.openings[this.from] ?? 0) / 100).toFixed(2);
    this.error = '';
  }
  private baseline = '';
  get destination(): string {
    return this.route.snapshot.queryParamMap.has('from') ? '/home' : '/more';
  }
  private get dirty(): boolean {
    return !!this.draft && this.baseline !== JSON.stringify([this.draft, this.amount]);
  }
  cancelEdit(): void {
    if (!this.busy && discardChanges(this.dirty)) {
      this.draft = undefined;
      this.error = '';
    }
  }
  canLeave(): boolean {
    const openingChanged = this.ready && this.from === this.to && this.opening !== this.initialOpening;
    if (this.busy || !discardChanges(this.dirty || openingChanged || this.categoryName !== this.rename)) return false;
    this.draft = undefined;
    this.rename = this.categoryName = '';
    return true;
  }
  private initialOpening = '';
  edit(e?: Expense): void {
    this.error = '';
    this.draft = e
      ? { ...e }
      : {
          id: '',
          day: this.from === this.to ? this.from : this.today,
          source: 'Shop cash',
          category: this.ledger.categories[0],
          note: '',
          cents: 0,
        };
    this.amount = e ? (e.cents / 100).toFixed(2) : '';
    this.baseline = JSON.stringify([this.draft, this.amount]);
  }
  private async persist(next: Ledger) {
    if (this.busy) return false;
    this.busy = true;
    this.error = '';
    try {
      await this.catalog.saveLedger(next);
      return true;
    } catch {
      this.error = 'Could not save. Reload to check for changes and try again.';
      return false;
    } finally {
      this.busy = false;
      this.change.markForCheck();
    }
  }
  private parse(value: string) {
    try {
      return money(value);
    } catch {
      this.error = 'Enter a valid amount with up to two decimal places.';
      return undefined;
    }
  }
  async save(): Promise<void> {
    const e = this.draft;
    if (!e) return;
    const cents = this.parse(this.amount);
    if (!cents) {
      this.error = 'Enter an amount above zero with up to two decimal places.';
      return;
    }
    if (!e.day || e.day > localToday() || !/^\d{4}-\d{2}-\d{2}$/.test(e.day)) {
      this.error = 'Choose today or an earlier date.';
      return;
    }
    const row = {
      ...e,
      cents,
      id:
        e.id ||
        Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join(''),
      note: e.note.trim(),
    };
    if (
      await this.persist({
        ...this.ledger,
        expenses: [row, ...this.ledger.expenses.filter((item) => item.id !== row.id)],
      })
    ) {
      this.draft = undefined;
      this.filter = this.source = this.search = '';
      if (row.day < this.from || row.day > this.to) {
        this.from = this.to = row.day;
        this.range('Custom');
      }
    }
  }
  async remove(e: Expense): Promise<void> {
    if (
      confirm('Delete this ' + e.category + ' expense dated ' + e.day + '?') &&
      (await this.persist({ ...this.ledger, expenses: this.ledger.expenses.filter((item) => item.id !== e.id) }))
    )
      this.draft = undefined;
  }
  async setOpening(): Promise<void> {
    const input = this.opening;
    const amount = this.parse(this.opening);
    if (amount !== undefined)
      this.savedOpening = await this.persist({
        ...this.ledger,
        openings: { ...this.ledger.openings, [this.from]: amount },
      });
    if (this.savedOpening) this.initialOpening = input;
  }
  async category(disable = false): Promise<void> {
    const name = this.categoryName.trim();
    const old = this.rename;
    const list = this.ledger.categories;
    if (disable) {
      if (!old || list.length === 1) {
        this.error = 'Keep at least one active category.';
        return;
      }
      if (!confirm('Deactivate ' + old + '? Existing records will be kept.')) return;
    } else if (!name || list.some((c) => c !== old && c.toLowerCase() === name.toLowerCase())) {
      this.error = 'Enter a unique category name.';
      return;
    }
    const categories = disable
      ? list.filter((c) => c !== old)
      : old
        ? list.map((c) => (c === old ? name : c))
        : [...list, name];
    const expenses =
      old && !disable
        ? this.ledger.expenses.map((e) => (e.category === old ? { ...e, category: name } : e))
        : this.ledger.expenses;
    if (await this.persist({ ...this.ledger, categories, expenses }))
      this.rename = this.categoryName = this.filter = '';
  }
}
