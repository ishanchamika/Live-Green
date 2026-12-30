import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular';

@Component({
  selector: 'app-more',
  imports: [IonContent, RouterLink],
  template: ` <ion-content
    ><main>
      <header>Live Green Agri Solutions</header>
      <h1>More</h1>
      <a routerLink="/more/options">Categories, sizes &amp; types</a>
      <a routerLink="/more/backup">Backup and restore</a>
      <h2>Planned features</h2>
      @for (link of links; track link.path) {
        <a [routerLink]="link.path">{{ link.title }} <span aria-hidden="true">→</span></a>
      }
    </main></ion-content
  >`,
  styles: [
    `
      a {
        display: flex;
        justify-content: space-between;
        color: #164932;
        text-decoration: none;
        padding: 18px;
        background: white;
        margin-bottom: 10px;
        border-radius: 14px;
        font-weight: 600;
      }
    `,
  ],
})
export class MorePage {
  readonly links = moreLinks;
}
export const moreLinks = [
  { path: 'purchase', title: 'Purchases', description: 'Receive stock by batch and record unit costs.' },
  { path: 'expenses', title: 'Expenses', description: 'Record operating costs.' },
  { path: 'suppliers', title: 'Suppliers', description: 'Keep supplier details and purchase history.' },
  { path: 'wastage', title: 'Wastage', description: 'Record damaged or expired stock.' },
  { path: 'settings', title: 'Settings', description: 'Manage shop details and preferences.' },
];
