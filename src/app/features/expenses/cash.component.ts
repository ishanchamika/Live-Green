import { DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';

import type { summary } from './ledger';

@Component({
  selector: 'app-cash',
  imports: [DecimalPipe],
  template: ` @let s = value();
    <div>
      <section>
        Cash sales <b>Rs. {{ s.revenue / 100 | number: '1.2-2' }}</b>
      </section>
      <section>
        Shop cash expenses <b>Rs. {{ s.cash / 100 | number: '1.2-2' }}</b>
      </section>
      <section>
        Remaining sales cash <b [class.loss]="s.remaining < 0">Rs. {{ s.remaining / 100 | number: '1.2-2' }}</b>
      </section>
      @if (daily()) {
        <section>
          Opening cash <b>Rs. {{ s.opening / 100 | number: '1.2-2' }}</b>
        </section>
        <section>
          Expected shop cash <b [class.loss]="s.expected < 0">Rs. {{ s.expected / 100 | number: '1.2-2' }}</b>
        </section>
      }
    </div>`,
  styles: `
    div {
      border-radius: 16px;
      background: white;
      padding: 10px 16px;
      font-size: 14px;
    }
    section {
      padding: 9px 0;
    }
    section:nth-child(3),
    section:nth-child(5) {
      border-top: 1px solid #dee6db;
      color: #176447;
      font-weight: 700;
    }
    .loss {
      color: #af2929;
    }
  `,
})
export class CashComponent {
  readonly value = input.required<ReturnType<typeof summary>>();
  readonly daily = input(true);
}
