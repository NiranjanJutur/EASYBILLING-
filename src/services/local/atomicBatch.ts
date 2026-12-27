import { kvStore } from '../offline/kvStore';

type Change = { key: string; before: unknown; after: unknown };
type Journal = { changes: Change[] };

const active = new Map<string, Promise<void>>();
const journalKey = (storeId: string) => `sms_local:${storeId}:pending_write_v1`;
const validKey = (storeId: string, key: string) =>
  key !== journalKey(storeId) && (key.startsWith(`sms_local:${storeId}:`) || (storeId === 'sms' && key === 'sms_registration'));

async function serialize(storeId: string, operation: () => Promise<void>): Promise<void> {
  const previous = active.get(storeId) ?? Promise.resolve();
  const current = previous.catch(() => undefined).then(operation);
  active.set(storeId, current);
  try { await current; } finally { if (active.get(storeId) === current) active.delete(storeId); }
}

async function replay(storeId: string): Promise<void> {
  const journal = await kvStore.get<Journal>(journalKey(storeId));
  if (!journal) return;
  if (!Array.isArray(journal.changes) || journal.changes.some(change => !change || typeof change.key !== 'string' || !validKey(storeId, change.key))) {
    throw new Error('Pending shop data is invalid; recovery is required before continuing');
  }
  for (const change of journal.changes) await kvStore.set(change.key, change.after);
  await kvStore.remove(journalKey(storeId));
}

/** Wait for an in-progress write, then finish any interrupted journal before reading. */
export async function recoverLocalBatch(storeId: string): Promise<void> {
  await serialize(storeId, () => replay(storeId));
}

export async function readLocalBatch(storeId: string, keys: string[]): Promise<unknown[]> {
  let values: unknown[] = [];
  await serialize(storeId, async () => {
    await replay(storeId);
    values = await Promise.all(keys.map(key => kvStore.get(key)));
  });
  return values;
}

export async function writeLocalValue(storeId: string, key: string, value: unknown): Promise<void> {
  await serialize(storeId, async () => {
    await replay(storeId);
    await kvStore.set(key, value);
  });
}

/** Persist a redo journal before applying any changes; retries must first recover it. */
export async function commitLocalBatch(storeId: string, changes: Change[]): Promise<void> {
  await serialize(storeId, async () => {
    await replay(storeId);
    for (const change of changes) {
      if (!validKey(storeId, change.key)) throw new Error('Invalid shop data key');
      const current = await kvStore.get(change.key);
      if (JSON.stringify(current ?? []) !== JSON.stringify(change.before ?? [])) throw new Error('Shop data changed; reload and retry');
    }
    await kvStore.set(journalKey(storeId), { changes });
    try {
      for (const change of changes) await kvStore.set(change.key, change.after);
      await kvStore.remove(journalKey(storeId));
    } catch {
      throw new Error('Save interrupted. Reopen the app and check the record before retrying; recovery is pending.');
    }
  });
}
