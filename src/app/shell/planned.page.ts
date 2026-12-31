import { Component, input, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonContent } from '@ionic/angular';

import { PageBarComponent } from './page-bar.component';

@Component({
  selector: 'app-planned',
  imports: [IonContent, PageBarComponent],
  template: `@if (!reports) {
      <app-page-bar [heading]="title()" destination="/more" />
    }
    <ion-content
      ><main>
        @if (reports) {
          <header>Live Green Agri Solutions</header>
          <h1>{{ title() }}</h1>
        }
        <article>{{ description() }}</article>
        <small>Planned feature · Use Stock to manage your catalog.</small>
      </main></ion-content
    >`,
})
export class PlannedPage {
  readonly reports = inject(ActivatedRoute).snapshot.routeConfig?.path === 'reports';
  readonly title = input.required<string>();
  readonly description = input.required<string>();
}
