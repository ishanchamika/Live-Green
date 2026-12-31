import { type Archive, BackupError, check, type Snapshot, validate } from '../domain/archive';

// Version 1: magic, 16-byte salt, 12-byte nonce, AES-GCM ciphertext and authentication tag.
const encoder = new TextEncoder();
const magic = encoder.encode('LIVEGREEN1');
export const limit = 64 * 1024 * 1024;
async function derive(password: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
  if (!crypto.subtle) throw new BackupError('Use the updated app or a secure browser on localhost.');
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
export async function seal(data: Snapshot, password: string): Promise<Uint8Array<ArrayBuffer>> {
  if (password.trim().length < 10) throw new BackupError('Use at least 10 characters for the password.');
  return encryptSnapshot(data, await automationKey(password));
}
export async function automationKey(password: string): Promise<{ key: CryptoKey; salt: Uint8Array<ArrayBuffer> }> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt, key: await derive(password, salt) };
}
export async function encryptSnapshot(
  data: Snapshot,
  { salt, key }: Awaited<ReturnType<typeof automationKey>>,
): Promise<Uint8Array<ArrayBuffer>> {
  validate(data);
  const archive: Archive = {
    version: 1,
    schema: data.ledger ? 4 : 3,
    appVersion: '0.0.1',
    created: new Date().toISOString(),
    data,
  };
  const plain = encoder.encode(JSON.stringify(archive));
  if (plain.length + 54 > limit) throw new BackupError('This backup exceeds the 64 MiB file limit.');

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: magic }, key, plain);
  const result = new Uint8Array(38 + cipher.byteLength);
  result.set(magic);
  result.set(salt, 10);
  result.set(iv, 26);
  result.set(new Uint8Array(cipher), 38);
  return result;
}
export async function unlock(bytes: Uint8Array<ArrayBuffer>, password: string): Promise<Archive> {
  if (bytes.length > limit || bytes.length < 54 || !magic.every((v, i) => bytes[i] === v))
    throw new BackupError('Choose a supported .livegreen backup file.');
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.subarray(26, 38), additionalData: magic },
      await derive(password, bytes.subarray(10, 26)),
      bytes.subarray(38),
    );
    const archive: Archive = JSON.parse(new TextDecoder().decode(plain));
    check(
      archive.version === 1 &&
        (archive.schema === 3 || (archive.schema === 4 && !!archive.data.ledger)) &&
        Number.isFinite(Date.parse(archive.created)),
    );
    validate(archive.data);
    return archive;
  } catch (e) {
    if (e instanceof BackupError) throw e;
    throw new BackupError('Incorrect password or damaged backup. No data was replaced.');
  }
}
