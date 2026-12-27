import AsyncStorage from '@react-native-async-storage/async-storage';
import { kvStore } from '../src/services/offline/kvStore';

describe('device storage errors', () => {
  afterEach(() => jest.restoreAllMocks());

  it('reports a failed write instead of pretending it was saved', async () => {
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('storage full'));
    await expect(kvStore.set('test', { amount: 10 })).rejects.toThrow('storage full');
  });

  it('reports corrupted data instead of treating it as a new empty store', async () => {
    jest.spyOn(AsyncStorage, 'getItem').mockResolvedValueOnce('{invalid');
    await expect(kvStore.get('test')).rejects.toThrow();
  });
});
