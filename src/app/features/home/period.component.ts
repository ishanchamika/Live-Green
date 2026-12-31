import { DatePipe } from '@angular/common';
import { Component, computed, input, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonIcon } from '@ionic/angular';
import { calendarOutline } from 'ionicons/icons';

import { type Period, periodRange, periods, shiftDay } from './report';

type Selection = Period | 'All dates' | 'Specific day';

@Component({
  selector: 'app-period',
  imports: [DatePipe, FormsModule, IonIcon],
  template: `
    <section>
      <h2>View period</h2>
      <select aria-label="View period" [ngModel]="period()" (ngModelChange)="choose($event)">
        @if (earliest()) {
          <option value="All dates">All dates</option>
          <option value="Specific day">Specific day</option>
        }
        @for (p of periods; track p) {
          <option [value]="p">{{ p }}</option>
        }
      </select>
    </section>
    @if (period() === 'Custom range') {
      <div class="dates">
        <label>From<input type="date" [max]="today()" [(ngModel)]="from" /></label>
        <label>To<input type="date" [max]="today()" [(ngModel)]="to" /></label>
      </div>
    }
    @if (valid()) {
      @if (range().from === range().to) {
        <section class="day">
          <button aria-label="Previous day" (click)="step(-1)">‹</button>
          <label
            >{{ range().from | date: 'EEE, d MMM y' }} <ion-icon aria-hidden="true" [icon]="calendar" />
            <input
              aria-label="Choose day"
              type="date"
              [max]="today()"
              [value]="range().from"
              #day
              (change)="pick(day.value)"
          /></label>
          <button aria-label="Next day" [disabled]="range().to >= today()" (click)="step(1)">›</button>
        </section>
      } @else {
        <p>{{ range().from | date: 'd MMM y' }} – {{ range().to | date: 'd MMM y' }}</p>
      }
    } @else {
      <p role="alert">Choose a valid date range ending today or earlier.</p>
    }
  `,
  styles: `
    :host {
      display: block;
      margin: 22px 0 12px;
    }
    h2,
    select {
      margin: 0;
    }
    select {
      width: auto;
      padding: 10px 12px;
    }
    .dates {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
      margin-top: 12px;
    }
    input {
      padding: 10px 5px;
      min-width: 0;
      font-size: 14px;
    }
    .day,
    p {
      margin: 12px 0 0;
      background: #e3edde;
      border-radius: 13px;
      text-align: center;
      font-weight: 600;
    }
    p {
      padding: 13px;
    }
    .day button {
      background: transparent;
      color: #164932;
      font-size: 25px;
      padding: 7px 18px;
    }
    .day label {
      position: relative;
      flex: 1;
      padding: 12px 0;
      text-decoration: underline dotted;
      text-underline-offset: 4px;
    }
    .day input {
      position: absolute;
      inset: 0;
      opacity: 0;
      height: 100%;
      margin: 0;
      cursor: pointer;
    }
    .day label:focus-within {
      outline: 2px solid #176447;
    }
    .day input::-webkit-calendar-picker-indicator {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      cursor: pointer;
    }
    [role='alert'] {
      color: #912d18;
    }
  `,
})
export class PeriodComponent {
  readonly calendar = calendarOutline;
  readonly today = input.required<string>();
  readonly periods = periods;
  readonly earliest = input<string>();
  readonly period = linkedSignal<Selection>(() => (this.earliest() ? 'All dates' : 'Today'));
  readonly from = signal('');
  readonly to = signal('');
  readonly range = computed(() => {
    const p = this.period();
    if (p === 'Specific day') return { from: this.from(), to: this.from() };
    if (p === 'All dates') return { from: this.earliest() ?? this.today(), to: this.today() };
    return periodRange(p, this.today(), { from: this.from(), to: this.to() });
  });
  readonly valid = computed(() => {
    const { from, to } = this.range();
    return /^\d{4}-\d{2}-\d{2}$/.test(from) && from <= to && to <= this.today() && /^\d{4}-\d{2}-\d{2}$/.test(to);
  });
  choose(p: Selection): void {
    const { from, to } = this.range();
    this.from.set(p === 'Specific day' ? this.today() : from);
    this.to.set(to);
    this.period.set(p);
  }
  pick(day: string): void {
    if (!day || day > this.today()) return;
    this.from.set(day);
    this.to.set(day);
    if (this.earliest() && (this.period() === 'Specific day' || day < shiftDay(this.today(), -1))) {
      this.period.set('Specific day');
      return;
    }
    this.period.set(day === this.today() ? 'Today' : day === shiftDay(this.today(), -1) ? 'Yesterday' : 'Custom range');
  }
  step(n: number): void {
    this.pick(shiftDay(this.range().from, n));
  }
}
