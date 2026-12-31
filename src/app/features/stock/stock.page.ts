import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { IonContent } from '@ionic/angular';

import { discardChanges, PageBarComponent } from '../../shell/page-bar.component';

import { DuplicateCode, StaleItem } from './application/catalog.repository';
import { CatalogService } from './application/catalog.service';
import { productPhoto } from './application/product-photo';
import { createItem, localToday, InvalidItem, type Item, type ItemDraft } from './domain/item';

function blankItem(): ItemDraft {
  return { name: '', variant: '', category: '', code: '', price: '', buyingPrice: '', quantity: '0', boughtDate: '' };
}
@Component({
  selector: 'app-stock',
  imports: [PageBarComponent, FormsModule, DatePipe, DecimalPipe, IonContent, RouterLink],
  templateUrl: './stock.page.html',
  styleUrl: './stock.page.scss',
})
export class StockPage {
  readonly today = localToday;
  readonly catalog = inject(CatalogService);
  readonly browser = !Capacitor.isNativePlatform();
  readonly search = signal('');
  readonly busy = signal(true);
  readonly failed = signal(false);
  readonly message = signal('');
  readonly editing = signal(false);
  readonly results = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.catalog
      .items()
      .filter((i) => [i.code, i.name, i.category, i.variant].join(' ').toLowerCase().includes(query))
      .sort((a, b) => a.name.localeCompare(b.name));
  });
  private readonly content = viewChild(IonContent);
  pending: Item | null = null;
  confirmation = '';
  askDelete(item: Item, dialog: HTMLDialogElement): void {
    this.pending = item;
    this.confirmation = '';
    dialog.showModal();
  }
  async confirmDelete(dialog: HTMLDialogElement): Promise<void> {
    const item = this.pending;
    if (!item || this.busy() || this.confirmation !== 'delete' || !dialog.open) return;
    this.busy.set(true);
    dialog.close();
    try {
      await this.catalog.remove(item);
      this.message.set(item.code + ' deleted.');
    } catch (error) {
      this.message.set(
        error instanceof StaleItem ? error.message : 'Could not delete this product. Reload and try again.',
      );
    } finally {
      this.busy.set(false);
    }
  }
  original: Item | null = null;
  draft = blankItem();
  private baseline = JSON.stringify(blankItem());
  canLeave(destination: string): boolean {
    if (!this.editing() || destination.startsWith('/more/options')) return true;
    return this.cancelEdit();
  }
  cancelEdit(): boolean {
    if (this.busy() || !discardChanges(JSON.stringify(this.draft) !== this.baseline)) return false;
    this.toggle();
    return true;
  }
  edit(item: Item): void {
    this.original = item;
    this.draft = {
      code: item.code,
      photo: item.photo,
      boughtDate: item.boughtDate ?? '',
      name: item.name,
      category: item.category,
      variant: item.variant,
      buyingPrice: item.buyingPriceCents == null ? '' : (item.buyingPriceCents / 100).toFixed(2),
      price: (item.priceCents / 100).toFixed(2),
      quantity: item.quantity?.toString() ?? '',
    };
    this.baseline = JSON.stringify(this.draft);
    this.editing.set(true);
    this.message.set('');
    void this.content()?.scrollToTop();
  }
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  ionViewWillEnter(): void {
    if (this.route.snapshot.queryParamMap.get('action') === 'add') {
      this.original = null;
      this.draft = blankItem();
      this.baseline = JSON.stringify(this.draft);
      this.editing.set(true);
      this.message.set('');
      void this.router.navigate(['/stock'], { replaceUrl: true });
    }
  }
  constructor() {
    void this.load();
  }
  private async load(): Promise<void> {
    try {
      await this.catalog.load();
    } catch {
      this.failed.set(true);
      this.message.set('Could not open the catalog. Check storage access and reload.');
    } finally {
      this.busy.set(false);
    }
  }
  async choosePhoto(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    const draft = this.draft;
    try {
      draft.photo = await productPhoto(file);
    } catch (e) {
      this.message.set(e instanceof Error ? e.message : 'Could not read this photo.');
    } finally {
      this.busy.set(false);
    }
  }
  toggle(): void {
    this.original = null;
    this.editing.update((open) => !open);
    this.message.set('');
    this.draft = blankItem();
    this.baseline = JSON.stringify(this.draft);
  }
  priceChange: { draft: ItemDraft; original: Item; amount: number | null } | null = null;
  updateText = '';
  requestSave(dialog: HTMLDialogElement): void {
    if (this.busy() || this.failed()) return;
    const draft = { ...this.draft };
    try {
      const item = createItem(draft);
      if (this.original && this.original.buyingPriceCents !== item.buyingPriceCents) {
        this.priceChange = { draft, original: this.original, amount: item.buyingPriceCents };
        this.updateText = '';
        dialog.showModal();
        return;
      }
      void this.save(draft);
    } catch (e) {
      this.message.set(e instanceof InvalidItem ? e.message : 'Check your product details.');
    }
  }
  confirmPrice(dialog: HTMLDialogElement): void {
    const change = this.priceChange;
    if (!dialog.open || this.busy() || this.updateText !== 'update' || !change || this.original !== change.original)
      return;
    dialog.close();
    void this.save(change.draft);
  }
  private async save(draft: ItemDraft): Promise<void> {
    if (this.busy() || this.failed()) return;
    this.busy.set(true);
    try {
      const original = this.original;
      const item = original ? await this.catalog.update(original, draft) : await this.catalog.add(draft);
      this.toggle();
      if (!original) this.search.set('');
      this.message.set(item.code + (original ? ' updated.' : ' saved.'));
    } catch (error) {
      this.message.set(
        error instanceof StaleItem || error instanceof DuplicateCode || error instanceof InvalidItem
          ? error.message
          : 'Could not save. Check storage and try again.',
      );
    } finally {
      this.busy.set(false);
    }
  }
}
