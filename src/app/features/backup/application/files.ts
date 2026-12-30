import { BackupError } from '../domain/archive';

interface Writer {
  begin(): boolean;
  append(chunk: string): boolean;
  save(name: string): boolean;
}
interface FileTarget {
  name: string;
  createWritable(): Promise<{ write(data: Blob): Promise<void>; close(): Promise<void> }>;
  getFile(): Promise<File>;
}
type Host = Window & {
  LiveGreenBackup?: Writer;
  showSaveFilePicker?: (options: { suggestedName: string }) => Promise<FileTarget>;
};
const failed = 'Save cancelled or file could not be verified. Try another location. No records were changed.';
async function android(writer: Writer, bytes: Uint8Array, name: string): Promise<void> {
  if (!writer.begin()) throw new BackupError(failed);
  for (let i = 0; i < bytes.length; i += 24576) {
    if (!writer.append(btoa(String.fromCharCode(...bytes.subarray(i, i + 24576))))) throw new BackupError(failed);
    if (i % (24576 * 32) === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return new Promise((resolve, reject) => {
    const done = (event: Event) => {
      if ((event as CustomEvent).detail === true) resolve();
      else reject(new BackupError(failed));
    };
    window.addEventListener('livegreen-saved', done, { once: true });
    if (!writer.save(name)) {
      window.removeEventListener('livegreen-saved', done);
      reject(new BackupError(failed));
    }
  });
}
export async function saveFile(bytes: Uint8Array<ArrayBuffer>, safety: boolean): Promise<void> {
  const host = window as Host;
  const name =
    'LiveGreen_' + (safety ? 'Safety_' : 'Backup_') + new Date().toISOString().replace(/[^0-9]/g, '') + '.livegreen';
  if (host.LiveGreenBackup) return android(host.LiveGreenBackup, bytes, name);
  if (!host.showSaveFilePicker)
    throw new BackupError('Use the updated Android app or Chrome or Edge on localhost to choose a save location.');
  try {
    const handle = await host.showSaveFilePicker({ suggestedName: name });
    if ((await handle.getFile()).size > 0)
      throw new BackupError('Choose a new file to avoid overwriting an existing backup.');
    const stream = await handle.createWritable();
    await stream.write(new Blob([bytes]));
    await stream.close();
    const saved = new Uint8Array(await (await handle.getFile()).arrayBuffer());
    if (saved.length !== bytes.length || !saved.every((v, i) => v === bytes[i])) throw new BackupError(failed);
  } catch (e) {
    throw e instanceof BackupError ? e : new BackupError(failed);
  }
}
