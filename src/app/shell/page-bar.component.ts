import { Component, inject, input, output } from '@angular/core';
import { type CanDeactivateFn } from '@angular/router';
import { IonIcon, NavController } from '@ionic/angular';
import { arrowBackOutline } from 'ionicons/icons';

export function discardChanges(dirty: boolean): boolean {
  return !dirty || window.confirm('Discard unsaved changes?');
}

export const protectChanges: CanDeactivateFn<{ canLeave: (destination: string) => boolean }> = (
  page,
  _route,
  _current,
  next,
) => page.canLeave(next.url);

@Component({
  selector: 'app-page-bar',
  imports: [IonIcon],
  template: ` <nav>
    <button type="button" data-shop-back aria-label="Back" [disabled]="busy()" (click)="goBack()">
      <ion-icon aria-hidden="true" [icon]="arrow" />
    </button>
    <h1>{{ heading() }}</h1>
    <ng-content />
  </nav>`,
  styles: `
    :host {
      display: block;
      flex: none;
      background: #f4f6f0;
      color: #163e30;
      padding-top: var(--ion-safe-area-top, 0px);
      border-bottom: 1px solid #dbe6dc;
    }
    nav {
      display: flex;
      align-items: center;
      gap: 10px;
      max-width: 720px;
      margin: auto;
      padding: 8px 16px 8px 10px;
      min-height: 62px;
    }
    button {
      display: grid;
      place-items: center;
      flex: none;
      width: 44px;
      height: 44px;
      padding: 0;
      background: #e0eddf;
      color: #154932;
    }
    ion-icon {
      font-size: 23px;
    }
    h1 {
      margin: 0;
      flex: 1;
      font-size: 21px;
      line-height: 1.2;
      overflow-wrap: anywhere;
    }
  `,
})
export class PageBarComponent {
  private readonly nav = inject(NavController);
  readonly arrow = arrowBackOutline;
  readonly heading = input.required<string>();
  readonly busy = input(false);
  readonly destination = input<string>();
  readonly back = output<void>();
  goBack(): void {
    const target = this.destination();
    if (target) void this.nav.navigateBack(target, { replaceUrl: true });
    else this.back.emit();
  }
}
