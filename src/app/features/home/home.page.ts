import { DecimalPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { addOutline, arrowForwardOutline, leaf, receiptOutline } from 'ionicons/icons';

import { CashComponent } from '../expenses/cash.component';
import { CatalogService } from '../stock/application/catalog.service';
import { localToday } from '../stock/domain/item';

import { BreakdownComponent } from './breakdown.component';
import { PeriodComponent } from './period.component';
import { report } from './report';

@Component({
  selector: 'app-home',
  imports: [PeriodComponent, BreakdownComponent, CashComponent, IonContent, IonIcon, RouterLink, DecimalPipe, DatePipe],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage {
  readonly catalog = inject(CatalogService);
  readonly today = signal(new Date());
  readonly icons = { leaf, addOutline, arrowForwardOutline, receiptOutline };
  readonly day = computed(() => localToday(this.today()));
  private readonly picker = viewChild(PeriodComponent);
  readonly overview = computed(() => {
    const picker = this.picker();
    if (!picker?.valid()) return null;
    return report(this.catalog.sales(), this.catalog.ledger(), picker.range());
  });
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
