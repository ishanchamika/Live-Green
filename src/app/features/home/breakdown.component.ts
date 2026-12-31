import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, type ElementRef, input, signal, viewChild } from '@angular/core';

import type { Range, Report } from './report';

type Detail = 'Cash sales' | 'Bills' | 'Discounts' | 'Units sold' | 'Expenses';
@Component({
  selector: 'app-breakdown',
  imports: [DatePipe, DecimalPipe],
  template: ` <dialog #dialog aria-labelledby="detail-title" (close)="visible.set(false)">
    @if (visible()) {
      <section>
        <h3 id="detail-title">{{ detail() }}</h3>
        <button (click)="dialog.close()">Close</button>
      </section>
      <small
        >{{ range().from | date: 'd MMM y' }}
        @if (range().to !== range().from) {
          – {{ range().to | date: 'd MMM y' }}
        }
      </small>
      @if (detail() === 'Units sold') {
        @for (product of data().products; track product.code) {
          <article>
            <span
              >{{ product.name }}<small>{{ product.code }}</small>
              @if (product.missing) {
                <small>Missing buying price for {{ product.missing }} sold</small>
              }</span
            ><b>{{ product.units }}</b>
          </article>
        } @empty {
          <p>No units sold.</p>
        }
      } @else if (detail() === 'Expenses') {
        @for (e of expenses(); track e.id) {
          <article>
            <span
              >{{ e.category }}<small>{{ e.day | date: 'd MMM y' }} · {{ e.source }}</small
              >{{ e.note }}</span
            ><b>Rs. {{ e.cents / 100 | number: '1.2-2' }}</b>
          </article>
        } @empty {
          <p>No expenses in this period.</p>
        }
      } @else {
        @for (s of bills(); track s.bill) {
          <details>
            <summary>
              {{ s.day | date: 'd MMM' }} · {{ s.created | date: 'shortTime' }} · Rs.
              {{ (detail() === 'Discounts' ? s.discountCents : s.total) / 100 | number: '1.2-2' }}
              <small>{{ s.bill }}</small>
            </summary>
            @if (s.customer) {
              <p>{{ s.customer }}</p>
            }
            @for (l of s.lines; track l.code) {
              <section>
                <span>{{ l.units }} × {{ l.name }} {{ l.variant }} · {{ l.code }}</span
                ><b>Rs. {{ l.lineTotal / 100 | number: '1.2-2' }}</b>
              </section>
            }
            <section>
              Discount<b>Rs. {{ s.discountCents / 100 | number: '1.2-2' }}</b>
            </section>
            <section>
              Total paid<b>Rs. {{ s.total / 100 | number: '1.2-2' }}</b>
            </section>
          </details>
        } @empty {
          <p>No {{ detail() === 'Discounts' ? 'discounted ' : '' }}bills in this period.</p>
        }
      }
    }
  </dialog>`,
  styles: `
    dialog {
      width: min(94vw, 520px);
      max-height: 85vh;
      border: none;
      border-radius: 20px;
      padding: 0 18px 18px;
      margin: auto;
      color: #18382e;
      overflow-wrap: anywhere;
    }
    dialog::backdrop {
      background: #09261eb0;
    }
    dialog > section {
      position: sticky;
      top: 0;
      background: white;
      padding: 8px 0;
    }
    details,
    article {
      margin-top: 12px;
      font-size: 14px;
    }
    details {
      border-top: 1px solid #dee6db;
      padding-top: 14px;
    }
    summary {
      cursor: pointer;
      font-weight: 600;
    }
    details section {
      margin-top: 12px;
    }
  `,
})
export class BreakdownComponent {
  readonly data = input.required<Report>();
  readonly range = input.required<Range>();
  readonly visible = signal(false);
  readonly detail = signal<Detail>('Bills');
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly bills = computed(() =>
    this.data().bills.filter((s) => this.detail() !== 'Discounts' || s.discountCents > 0),
  );
  readonly expenses = computed(() => [...this.data().cash.expenses].sort((a, b) => b.day.localeCompare(a.day)));
  open(detail: Detail): void {
    this.detail.set(detail);
    this.visible.set(true);
    const dialog = this.dialog().nativeElement;
    dialog.showModal();
    dialog.scrollTop = 0;
  }
}
