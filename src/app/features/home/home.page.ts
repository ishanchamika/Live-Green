import { DecimalPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { addOutline, arrowForwardOutline, leaf, receiptOutline, timeOutline } from 'ionicons/icons';

import { CashComponent } from '../expenses/cash.component';
import { summary } from '../expenses/ledger';
import { CatalogService } from '../stock/application/catalog.service';
import { localToday } from '../stock/domain/item';

@Component({
  selector: 'app-home',
  imports: [CashComponent, IonContent, IonIcon, RouterLink, DecimalPipe, DatePipe],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage {
  readonly catalog = inject(CatalogService);
  readonly today = signal(new Date());
  readonly icons = { leaf, addOutline, arrowForwardOutline, receiptOutline, timeOutline };
  readonly cash = computed(() =>
    summary(this.catalog.ledger(), this.catalog.sales(), localToday(this.today()), localToday(this.today())),
  );
  readonly todaysSales = computed(() => this.catalog.sales().filter((s) => s.day === localToday(this.today())));
  readonly revenue = computed(() => this.todaysSales().reduce((sum, s) => sum + s.total, 0));
  readonly discounts = computed(() => this.todaysSales().reduce((sum, s) => sum + s.discountCents, 0));
  readonly units = computed(() =>
    this.todaysSales().reduce((sum, s) => sum + s.lines.reduce((n, l) => n + l.units, 0), 0),
  );
  readonly categories = computed(() => {
    const counts = new Map<string, number>();
    for (const item of this.catalog.items()) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    return Array.from(counts, ([name, count]) => ({ name, count })).sort(
      (a, b) => b.count - a.count || a.name.localeCompare(b.name),
    );
  });
  readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  constructor() {
    void this.refresh();
  }
  ionViewWillEnter(): void {
    this.today.set(new Date());
  }
  async refresh(): Promise<void> {
    this.status.set('loading');
    try {
      await this.catalog.load();
      this.status.set('ready');
    } catch {
      this.status.set('error');
    }
  }
}
