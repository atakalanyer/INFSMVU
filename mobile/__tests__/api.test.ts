jest.mock('react-native-url-polyfill/auto', () => ({}));
jest.mock('../src/lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok' } } }) } } }));
process.env.EXPO_PUBLIC_API_URL = 'https://site.example/';
import { ApiError, apiPost, deleteAccount, loginStart } from '../src/lib/api';

const g = globalThis as any;
describe('api client (Netlify functions contract)', () => {
  afterEach(() => { delete g.fetch; });
  test('posts JSON to /api/auth/giris-baslat and returns tokens', async () => {
    g.fetch = jest.fn(async () => ({ ok: true, json: async () => ({ access_token: 'a', refresh_token: 'r' }) }));
    const r = await loginStart('a@stu.fsm.edu.tr', 'Fsm12345', 'student');
    expect(r.access_token).toBe('a');
    const [url, init] = g.fetch.mock.calls[0];
    expect(url).toMatch(/\/api\/auth\/giris-baslat$/);
    expect(JSON.parse(init.body)).toEqual({ email: 'a@stu.fsm.edu.tr', password: 'Fsm12345', role: 'student' });
  });
  test('surfaces server message, status and role-mismatch code', async () => {
    g.fetch = jest.fn(async () => ({ ok: false, status: 403, json: async () => ({ mesaj: 'Bu hesap öğrenci hesabı.', kod: 'rol-uyusmuyor' }) }));
    await expect(loginStart('a', 'b', 'club_rep')).rejects.toMatchObject({ message: 'Bu hesap öğrenci hesabı.', status: 403, kod: 'rol-uyusmuyor' });
  });
  test('network failure becomes a friendly ApiError', async () => {
    g.fetch = jest.fn(async () => { throw new Error('Network request failed'); });
    await expect(apiPost('/x', {})).rejects.toBeInstanceOf(ApiError);
  });
  test('account deletion sends the bearer token', async () => {
    g.fetch = jest.fn(async () => ({ ok: true, json: async () => ({}) }));
    await deleteAccount('123456', 'otp');
    expect(g.fetch.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
  });
});
