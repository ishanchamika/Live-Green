import { Component, HostListener } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent {
  // The Android WebView sends one cancelable event for both gesture and button Back.
  @HostListener('window:livegreenback', ['$event'])
  handleBack(event: Event): void {
    const dialog = document.querySelector<HTMLDialogElement>('dialog[open]');
    if (dialog) {
      event.preventDefault();
      if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
      return;
    }
    const button = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-shop-back]')).find(
      (el) => !el.closest('.ion-page-hidden,[aria-hidden="true"]') && el.getClientRects().length > 0,
    );
    if (button) {
      event.preventDefault();
      button.click();
    }
  }
}
