import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { IonContent } from '@ionic/angular';

import { discardChanges, PageBarComponent } from '../../shell/page-bar.component';

import { CatalogService } from './application/catalog.service';
import type { Field } from './domain/choices';
import { InvalidItem } from './domain/item';

@Component({
  selector: 'app-choices',
  imports: [PageBarComponent, FormsModule, IonContent],
  templateUrl: './choices.page.html',
  styles: [
    `
      nav {
        display: flex;
        gap: 6px;
        margin: 16px 0;
      }
      nav button {
        flex: 1;
      }
      button {
        padding: 12px;
        font-size: 14px;
      }
      button[aria-pressed='false'],
      .minor {
        background: #e3eddf;
        color: #21523f;
      }
      dialog {
        position: fixed;
        inset: 0;
        margin: auto;
        width: min(360px, 90vw);
        border: 0;
        border-radius: 20px;
        padding: 24px;
        color: #18382e;
        background: white;
        box-shadow: 0 16px 60px #10251d33;
      }
      dialog::backdrop {
        background: rgba(9, 29, 22, 0.55);
      }
      dialog h2 {
        margin: 0;
        color: inherit;
        text-transform: none;
        font-size: 21px;
        letter-spacing: normal;
      }
      dialog p {
        line-height: 1.5;
        overflow-wrap: anywhere;
        margin: 12px 0 24px;
      }
      dialog section {
        justify-content: flex-end;
      }
      dialog button {
        min-width: 88px;
      }
      .confirm {
        background: #b32b16;
        color: white;
      }
      .remove {
        background: #fff0eb;
        color: #952e16;
      }
      article {
        gap: 6px;
        padding: 12px;
      }
      article div {
        flex: 1;
        min-width: 0;
      }
    `,
  ],
})
export class ChoicesPage {
  private readonly route = inject(ActivatedRoute);
  get destination(): string {
    return this.route.snapshot.queryParamMap.get('origin') === 'stock' ? '/stock' : '/more';
  }
  canLeave(): boolean {
    if (this.busy() || !discardChanges(this.name !== this.previous)) return false;
    this.reset();
    return true;
  }
  readonly catalog = inject(CatalogService);
  readonly busy = signal(true);
  readonly error = signal('');
  readonly ready = signal(false);
  field: Field = 'category';
  previous = '';
  name = '';
  removing = '';
  constructor() {
    void this.catalog
      .load()
      .then(() => this.ready.set(true))
      .catch(() => this.error.set('Unable to load. Reload to retry.'))
      .finally(() => this.busy.set(false));
  }
  count(value: string): number {
    return this.catalog.items().filter((item) => item[this.field] === value).length;
  }
  reset(field: Field = this.field): void {
    this.field = field;
    this.previous = this.name = this.removing = '';
    this.error.set('');
  }
  async save(remove = false): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      await this.catalog.change({
        field: this.field,
        previous: remove ? this.removing : this.previous,
        next: remove ? null : this.name,
      });
      this.reset();
    } catch (e) {
      this.error.set(e instanceof InvalidItem ? e.message : 'Could not save. Reload and try again.');
    } finally {
      this.busy.set(false);
    }
  }
}
