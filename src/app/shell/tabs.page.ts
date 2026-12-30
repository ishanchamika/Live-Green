import { Component } from '@angular/core';
import { IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel } from '@ionic/angular';
import { cartOutline, leafOutline, homeOutline, menuOutline, statsChartOutline } from 'ionicons/icons';

@Component({
  selector: 'app-tabs',
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel],
  styles: [
    'ion-tab-bar{height:68px} ion-tab-button[tab=sell] ion-icon{background:#176447;color:white;padding:8px 18px;border-radius:24px;font-size:24px}',
  ],
  template: ` <ion-tabs
    ><ion-tab-bar slot="bottom">
      @for (entry of tabs; track entry.label) {
        <ion-tab-button [tab]="entry.label.toLowerCase()" [href]="'/' + entry.label.toLowerCase()"
          ><ion-icon [icon]="entry.icon" aria-hidden="true"></ion-icon
          ><ion-label>{{ entry.label }}</ion-label></ion-tab-button
        >
      }
    </ion-tab-bar></ion-tabs
  >`,
})
export class TabsPage {
  readonly tabs = [
    { label: 'Home', icon: homeOutline },
    { label: 'Stock', icon: leafOutline },
    { label: 'Sell', icon: cartOutline },
    { label: 'Reports', icon: statsChartOutline },
    { label: 'More', icon: menuOutline },
  ];
}
