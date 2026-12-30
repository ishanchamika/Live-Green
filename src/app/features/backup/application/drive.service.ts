import { computed, Injectable, inject, signal } from '@angular/core';

import { CATALOG } from '../../stock/application/catalog.repository';
import { BackupError } from '../domain/archive';

import { automationKey, encryptSnapshot } from './crypto';

interface Bridge {
  enabled(): boolean;
  status(): string;
  connect(url: string, token: string): boolean;
  disable(): void;
  append(chunk: string, first: boolean): boolean;
  queue(now: boolean): boolean;
}

type Credential = Awaited<ReturnType<typeof automationKey>>;

// Structured cloning keeps the non-extractable encryption key out of localStorage.
async function credential(action: 'read' | 'clear' | Credential): Promise<Credential | undefined> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('livegreen-automation', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('keys');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction('keys', 'readwrite');
      const store = tx.objectStore('keys');
      if (action === 'clear') store.clear();
      else if (action !== 'read') store.put(action, 'drive');
      const result = store.get('drive');
      tx.oncomplete = () => resolve(result.result);
      tx.onabort = () => reject(tx.error);
      db.close();
    };
  });
}

@Injectable()
export class DriveService {
  private readonly repo = inject(CATALOG);
  private readonly bridge = (window as Window & { LiveGreenDrive?: Bridge }).LiveGreenDrive;
  readonly available = !!this.bridge;
  readonly enabled = signal(!!this.bridge?.enabled());
  readonly issue = signal('');
  readonly busy = signal(false);
  readonly last = signal(0);
  readonly phase = signal('');
  readonly pending = computed(() => this.busy() || ['queued', 'uploading', 'retry'].includes(this.phase()));
  readonly message = signal('');
  private revision = 0;
  private running = false;
  private again = false;
  private force = false;

  constructor() {
    if (this.enabled() && localStorage.getItem('drive-dirty')) this.changed();
    this.refresh();
  }
  refresh(): void {
    const [time, message, phase = ''] = this.bridge?.status().split('|') ?? ['0', ''];
    this.phase.set(phase);
    this.last.set(Number(time));
    this.message.set(message);
  }
  async connect(url: string, token: string, password: string, repeat: string): Promise<void> {
    if (!this.bridge || this.busy() || this.enabled()) return;
    this.busy.set(true);
    this.issue.set('');
    try {
      if (password !== repeat || password.trim().length < 10)
        throw new BackupError('Enter matching passwords of at least 10 characters.');
      await credential(await automationKey(password));
      if (!this.bridge.connect(url.trim(), token.trim())) {
        await credential('clear');
        throw new BackupError('Check the deployed /exec URL and 64-character upload key.');
      }
      this.enabled.set(true);
      this.busy.set(false);
      this.changed(true);
    } catch (e) {
      this.issue.set(e instanceof BackupError ? e.message : 'Could not save encryption settings.');
    } finally {
      this.busy.set(this.running);
    }
  }
  async disconnect(): Promise<void> {
    this.force = false;
    this.revision++;
    this.bridge?.disable();
    this.enabled.set(false);
    this.issue.set('');
    this.refresh();
    try {
      localStorage.removeItem('drive-dirty');
      await credential('clear');
    } catch {
      this.issue.set('Uploads stopped. Could not remove the local encryption key.');
    }
  }
  changed(now = false): void {
    if (!this.enabled() || (now && this.pending())) return;
    this.revision++;
    this.again = true;
    this.force ||= now;
    try {
      localStorage.setItem('drive-dirty', '1');
    } catch {
      /* Still attempt the backup. */
    }
    if (!this.running) void this.stage();
  }
  private async stage(): Promise<void> {
    const bridge = this.bridge;
    if (!bridge) return;
    this.running = true;
    this.busy.set(true);
    while (this.again && this.enabled()) {
      this.again = false;
      const revision = this.revision;
      this.issue.set('');
      try {
        const key = await credential('read');
        if (!key) throw new BackupError('Disconnect and reconnect to set a new backup password.');
        const bytes = await encryptSnapshot(await this.repo.snapshot(), key);
        if (bytes.length > 24 * 1024 * 1024) throw new BackupError('Drive upload exceeds 24 MiB. Use manual backup.');
        for (let i = 0; i < bytes.length; i += 24576) {
          if (revision !== this.revision) break;
          if (!bridge.append(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))), i === 0)) throw new Error();
          if (i % 786432 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
        }
        if (revision !== this.revision) continue;
        if (!bridge.queue(this.force)) throw new Error();
        this.force = false;
        localStorage.removeItem('drive-dirty');
      } catch (e) {
        if (revision === this.revision)
          this.issue.set(e instanceof BackupError ? e.message : 'Latest changes were not queued. Try Back up now.');
      }
    }
    this.refresh();
    this.running = false;
    this.busy.set(false);
  }
}
