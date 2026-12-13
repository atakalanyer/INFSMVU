const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: async (k: string) => mockStore.get(k) ?? null,
  setItemAsync: async (k: string, v: string) => { if (v.length > 2048) throw new Error('too large'); mockStore.set(k, v); },
  deleteItemAsync: async (k: string) => { mockStore.delete(k); },
}));
import { secureStorage } from '../src/lib/secureStorage';

describe('secureStorage chunking', () => {
  beforeEach(() => mockStore.clear());
  test('round-trips values larger than the SecureStore limit', async () => {
    const big = JSON.stringify({ access_token: 'x'.repeat(5000), refresh_token: 'y'.repeat(100) });
    await secureStorage.setItem('fsmvu_auth', big);
    expect(await secureStorage.getItem('fsmvu_auth')).toBe(big);
    expect([...mockStore.values()].every((v) => v.length <= 2048)).toBe(true);
  });
  test('overwrite and remove leave no stale chunks', async () => {
    await secureStorage.setItem('k', 'a'.repeat(4000));
    await secureStorage.setItem('k', 'short');
    expect(await secureStorage.getItem('k')).toBe('short');
    await secureStorage.removeItem('k');
    expect(await secureStorage.getItem('k')).toBeNull();
    expect(mockStore.size).toBe(0);
  });
});
