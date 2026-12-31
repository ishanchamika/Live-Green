import { DatePipe } from '@angular/common';
import { Component, inject, signal, ViewChild, type ElementRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonContent } from '@ionic/angular';

import { discardChanges, PageBarComponent } from '../../shell/page-bar.component';
import { CATALOG } from '../stock/application/catalog.repository';
import { CatalogService } from '../stock/application/catalog.service';

import { limit, seal, unlock } from './application/crypto';
import { DriveService } from './application/drive.service';
import { saveFile } from './application/files';
import { type Archive, BackupError, type Snapshot } from './domain/archive';

@Component({
  selector: 'app-backup',
  imports: [PageBarComponent, DatePipe, FormsModule, IonContent],
  templateUrl: './backup.page.html',
  styleUrl: './backup.page.scss',
})
export class BackupPage {
  readonly drive = inject(DriveService);
  @ViewChild('driveDialog') dialog?: ElementRef<HTMLDialogElement>;
  readonly action = signal<'backup' | 'disconnect'>('backup');
  readonly notice = signal('');
  private timer?: number;
  ionViewWillEnter(): void {
    if (!this.drive.available) return;
    this.drive.refresh();
    this.timer = window.setInterval(() => {
      if (!document.hidden && this.drive.enabled()) this.drive.refresh();
    }, 1500);
  }
  askDrive(action: 'backup' | 'disconnect'): void {
    this.drive.refresh();
    if (this.drive.busy() || (action === 'backup' && this.drive.pending())) return;
    this.action.set(action);
    this.dialog?.nativeElement.showModal();
  }
  async confirmDrive(): Promise<void> {
    const dialog = this.dialog?.nativeElement;
    if (!dialog?.open) return;
    dialog.close();
    this.drive.refresh();
    if (this.action() === 'backup') {
      this.drive.changed(true);
    } else {
      await this.drive.disconnect();
      this.endpoint = '';
      this.notice.set('Drive disconnected. Automatic backups are off. Your existing Drive files are safe.');
    }
  }
  endpoint = '';
  token = '';
  secret = '';
  again = '';
  connect(): void {
    this.notice.set('');
    void this.drive.connect(this.endpoint, this.token, this.secret, this.again);
    this.secret = this.again = this.token = '';
  }
  private readonly repo = inject(CATALOG);
  private readonly catalog = inject(CatalogService);
  readonly busy = signal(false);
  readonly status = signal('');
  readonly mode = signal<'export' | 'import'>('export');
  readonly preview = signal<Archive | null>(null);
  readonly staged = signal<Uint8Array<ArrayBuffer> | null>(null);
  readonly safetyReady = signal(false);
  private before?: Snapshot;
  password = '';
  repeat = '';
  confirm = '';
  readonly selected = signal<File | null>(null);
  private session = 0;
  reset(mode: 'export' | 'import'): void {
    this.session++;
    this.mode.set(mode);
    this.status.set('');
    this.selected.set(null);
    this.staged.set(null);
    this.before = undefined;
    this.password = this.repeat = this.confirm = '';
    this.preview.set(null);
    this.safetyReady.set(false);
  }
  canLeave(): boolean {
    return (
      !this.busy() &&
      discardChanges(
        !!(
          this.staged() ||
          this.selected() ||
          this.preview() ||
          this.password ||
          this.repeat ||
          this.secret ||
          this.again ||
          this.token ||
          (!this.drive.enabled() && this.endpoint)
        ),
      )
    );
  }
  ionViewWillLeave(): void {
    window.clearInterval(this.timer);
    this.dialog?.nativeElement.close();
    this.secret = this.again = this.token = this.endpoint = '';
    this.reset('export');
  }
  select(input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      this.reset('import');
      this.selected.set(file);
    }
  }
  private async run(action: (session: number) => Promise<void>): Promise<void> {
    if (this.busy()) return;
    const session = this.session;
    this.busy.set(true);
    this.status.set('Working…');
    try {
      await action(session);
    } catch (error) {
      if (this.session === session)
        this.status.set(
          error instanceof BackupError ? error.message : 'Operation failed. Check storage and try again.',
        );
    } finally {
      this.busy.set(false);
    }
  }
  async prepare(): Promise<void> {
    await this.run(async (session) => {
      const importing = this.mode() === 'import';
      const password = this.password;
      if (!importing && password !== this.repeat) throw new BackupError('Passwords do not match.');
      if (password.trim().length < 10) throw new BackupError('Enter a password with at least 10 characters.');
      let archive: Archive | null = null;
      if (importing) {
        const file = this.selected();
        if (!file || file.size > limit) throw new BackupError('Choose a .livegreen file up to 64 MiB.');
        archive = await unlock(new Uint8Array(await file.arrayBuffer()), password);
      }
      await this.catalog.load();
      const current = await this.repo.snapshot();
      const encrypted = await seal(current, password);
      if (this.session !== session) return;
      this.before = current;
      this.password = this.repeat = '';
      this.preview.set(archive);
      this.staged.set(encrypted);
      this.status.set(
        importing
          ? 'Backup checked. Save a safety copy of your current records before restoring.'
          : 'Encrypted file ready. Choose a new file and save it outside the phone if possible.',
      );
    });
  }
  async save(): Promise<void> {
    const bytes = this.staged();
    if (!bytes) return;
    await this.run(async (session) => {
      const safety = !!this.preview();
      await saveFile(bytes, safety);
      if (this.session !== session) return;
      this.staged.set(null);
      if (safety) {
        this.safetyReady.set(true);
        this.status.set('Safety copy saved and verified.');
      } else {
        this.reset('export');
        this.status.set('Backup saved and verified. Keep the password somewhere safe.');
      }
    });
  }
  async restore(): Promise<void> {
    const archive = this.preview(),
      expected = this.before;
    if (!archive || !expected || !this.safetyReady() || this.confirm !== 'restore') return;
    await this.run(async () => {
      await this.repo.replace(archive.data, expected);
      sessionStorage.setItem('livegreen-restored', 'yes');
      this.drive.changed();
      window.location.reload();
    });
  }
  constructor() {
    if (sessionStorage.getItem('livegreen-restored')) {
      sessionStorage.removeItem('livegreen-restored');
      this.status.set('Restore complete. Your saved records have been replaced.');
    }
  }
}
