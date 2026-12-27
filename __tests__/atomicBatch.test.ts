import { commitLocalBatch, recoverLocalBatch } from '../src/services/local/atomicBatch';
import { kvStore } from '../src/services/offline/kvStore';

jest.mock('../src/services/offline/kvStore', () => {
  const data = new Map<string, unknown>();
  return { kvStore: {
    get: jest.fn(async (key: string) => data.has(key) ? JSON.parse(JSON.stringify(data.get(key))) : null),
    set: jest.fn(async (key: string, value: unknown) => { data.set(key, JSON.parse(JSON.stringify(value))); }),
    remove: jest.fn(async (key: string) => { data.delete(key); }),
  } };
});

describe('local write recovery with dummy data', () => {
  it.each([1, 2, 3])('recovers an interrupted write at step %i', async failedStep => {
    const store = `test${failedStep}`;
    const keys = ['sales', 'stock', 'credit'].map(name => `sms_local:${store}:${name}`);
    for (const key of keys) await kvStore.set(key, [0]);
    const changes = keys.map(key => ({ key, before: [0], after: [1] }));
    const realSet = jest.mocked(kvStore.set).getMockImplementation()!;
    let count = 0;
    jest.mocked(kvStore.set).mockImplementation(async (key, value) => {
      if (keys.includes(key) && ++count === failedStep) throw new Error('injected write failure');
      return realSet(key, value);
    });
    await expect(commitLocalBatch(store, changes)).rejects.toThrow('recovery is pending');
    jest.mocked(kvStore.set).mockImplementation(realSet);
    await recoverLocalBatch(store);
    for (const key of keys) expect(await kvStore.get(key)).toEqual([1]);
    expect(await kvStore.get(`sms_local:${store}:pending_write_v1`)).toBeNull();
  });

  it('refuses stale updates without changing saved data', async () => {
    const key = 'sms_local:stale:stock';
    await kvStore.set(key, [2]);
    await expect(commitLocalBatch('stale', [{ key, before: [0], after: [1] }])).rejects.toThrow('changed');
    expect(await kvStore.get(key)).toEqual([2]);
  });

  it('does not apply records when the journal cannot be saved', async () => {
    const key = 'sms_local:no-journal:stock';
    await kvStore.set(key, [0]);
    const realSet = jest.mocked(kvStore.set).getMockImplementation()!;
    jest.mocked(kvStore.set).mockImplementation(async (name, value) => {
      if (name.endsWith(':pending_write_v1')) throw new Error('storage full');
      return realSet(name, value);
    });
    await expect(commitLocalBatch('no-journal', [{ key, before: [0], after: [1] }])).rejects.toThrow('storage full');
    jest.mocked(kvStore.set).mockImplementation(realSet);
    expect(await kvStore.get(key)).toEqual([0]);
  });

  it('recovers if clearing the journal fails after records are written', async () => {
    const key = 'sms_local:remove-failure:stock';
    await kvStore.set(key, [0]);
    jest.mocked(kvStore.remove).mockRejectedValueOnce(new Error('injected failure'));
    await expect(commitLocalBatch('remove-failure', [{ key, before: [0], after: [1] }])).rejects.toThrow('recovery is pending');
    await recoverLocalBatch('remove-failure');
    expect(await kvStore.get(key)).toEqual([1]);
    expect(await kvStore.get('sms_local:remove-failure:pending_write_v1')).toBeNull();
  });

  it('rejects a concurrent financial update based on stale data', async () => {
    const key = 'sms_local:concurrent:stock';
    await kvStore.set(key, [0]);
    const results = await Promise.allSettled([
      commitLocalBatch('concurrent', [{ key, before: [0], after: [1] }]),
      commitLocalBatch('concurrent', [{ key, before: [0], after: [2] }]),
    ]);
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter(result => result.status === 'rejected')).toHaveLength(1);
  });
});
