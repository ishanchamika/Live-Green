import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular';

@Component({
  selector: 'app-planned',
  imports: [IonContent, RouterLink],
  template: `<ion-content
    ><main>
      <header>Live Green Agri Solutions</header>
      <h1>{{ title() }}</h1>
      <article>{{ description() }}</article>
      <small>Planned feature · Use Stock to manage your catalog.</small>
      <p><a routerLink="/more">More features</a></p>
    </main></ion-content
  >`,
})
export class PlannedPage {
  readonly title = input.required<string>();
  readonly description = input.required<string>();
}
