import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonContent } from '@ionic/angular';

import { CATALOG } from '../stock/application/catalog.repository';

import { limit, unlock } from './application/crypto';
import { finishSetup, isFresh } from './application/first-launch';
import { type Archive, BackupError } from './domain/archive';

@Component({
  selector: 'app-recovery',
  imports: [IonContent, FormsModule, DatePipe],
  templateUrl: './recovery.page.html',
  styles: `
    h1 {
      font-size: 31px;
    }
    p {
      line-height: 1.5;
    }
    .soft {
      background: #dfeddf;
      color: #164932;
    }
    .secondary {
      background: transparent;
      color: #176447;
      width: 100%;
    }
    .error {
      color: #a02920;
    }
    input[type='password'] {
      letter-spacing: 2px;
    }
  `,
})
export class RecoveryPage {
  private readonly repo = inject(CATALOG);
  private readonly router = inject(Router);
  readonly selected = signal<File[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly progress = signal('');
  readonly restored = signal<Archive | null>(null);
  password = '';
  select(input: HTMLInputElement): void {
    const files = Array.from(input.files ?? []);
    input.value = '';
    this.error.set('');
    this.selected.set([]);
    if (!files.length) return;
    if (files.some((file) => !file.name.toLowerCase().endsWith('.livegreen') || file.size < 54 || file.size > limit)) {
      this.error.set('Choose only .livegreen backup files up to 64 MiB each.');
      return;
    }
    this.selected.set(files);
  }
  async restore(): Promise<void> {
    const files = this.selected();
    if (this.busy() || this.restored() || !files.length || !this.password) return;
    this.busy.set(true);
    this.error.set('');
    const password = this.password;
    this.password = '';
    try {
      const before = await this.repo.snapshot();
      if (!isFresh(before))
        throw new BackupError('Local records found. Open the shop and use Backup and restore to review them first.');
      let latest: Archive | undefined;
      // Compare authenticated creation times, not download dates or editable file names.
      for (const [i, file] of files.entries()) {
        this.progress.set('Checking backup ' + (i + 1) + ' of ' + files.length + '…');
        const candidate = await unlock(new Uint8Array(await file.arrayBuffer()), password);
        if (!latest || Date.parse(candidate.created) > Date.parse(latest.created)) latest = candidate;
      }
      if (!latest || isFresh(latest.data)) throw new BackupError('This backup is empty. Choose an earlier backup.');
      this.progress.set('Restoring your shop…');
      await this.repo.replace(latest.data, before);
      this.restored.set(latest);
      this.selected.set([]);
      finishSetup();
    } catch (e) {
      this.error.set(
        e instanceof BackupError
          ? e.message
          : 'Could not complete recovery. Check your connection and storage, then try again.',
      );
    } finally {
      this.busy.set(false);
      this.progress.set('');
    }
  }
  async proceed(path: string): Promise<void> {
    if (this.busy()) return;
    this.password = '';
    this.selected.set([]);
    finishSetup();
    await this.router.navigateByUrl(path, { replaceUrl: true });
  }
}
