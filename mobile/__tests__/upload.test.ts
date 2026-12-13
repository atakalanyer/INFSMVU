const mockUpload = jest.fn();
const mockList = jest.fn();
const mockRemove = jest.fn();
let mockBuf: ArrayBuffer | Error = new ArrayBuffer(0);
jest.mock('expo-file-system', () => ({ File: class { async arrayBuffer() { if (mockBuf instanceof Error) throw mockBuf; return mockBuf; } } }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('../src/lib/supabase', () => ({
  publicUrl: () => '',
  supabase: { storage: { from: () => ({ upload: mockUpload, list: mockList, remove: mockRemove }) } },
}));
import { putFile, readBytes } from '../src/lib/upload';

const bytes = (n: number) => new Uint8Array(n).fill(7).buffer;
beforeEach(() => { jest.clearAllMocks(); (globalThis as any).fetch = jest.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(0) })); mockRemove.mockResolvedValue({}); });

describe('media upload', () => {
  it('refuses to upload an empty file (never creates a 0-byte object)', async () => {
    mockBuf = new ArrayBuffer(0);
    await expect(putFile('posts', 'u/a.jpg', 'file:///a.jpg', 'image/jpeg')).rejects.toThrow(/okunamadı/);
    expect(mockUpload).not.toHaveBeenCalled();
  });
  it('uploads the real bytes read by expo-file-system', async () => {
    mockBuf = bytes(1234);
    mockUpload.mockResolvedValue({ error: null });
    mockList.mockResolvedValue({ data: [{ name: 'a.jpg', metadata: { size: 1234 } }], error: null });
    await putFile('posts', 'u/a.jpg', 'file:///a.jpg', 'image/jpeg');
    const [path, body, opts] = mockUpload.mock.calls[0];
    expect(path).toBe('u/a.jpg'); expect((body as ArrayBuffer).byteLength).toBe(1234); expect(opts.contentType).toBe('image/jpeg');
  });
  it('falls back to fetch when File cannot read the uri, and still rejects empty data', async () => {
    mockBuf = new Error('boom');
    await expect(readBytes('content://x')).rejects.toThrow(/okunamadı/);
  });
  it('removes the object and fails when the stored size does not match', async () => {
    mockBuf = bytes(500);
    mockUpload.mockResolvedValue({ error: null });
    mockList.mockResolvedValue({ data: [{ name: 'a.jpg', metadata: { size: 0 } }], error: null });
    await expect(putFile('posts', 'u/a.jpg', 'file:///a.jpg', 'image/jpeg')).rejects.toThrow(/bozuldu/);
    expect(mockRemove).toHaveBeenCalledWith(['u/a.jpg']);
  });
  it('does not block when listing is not permitted', async () => {
    mockBuf = bytes(10);
    mockUpload.mockResolvedValue({ error: null });
    mockList.mockResolvedValue({ data: null, error: { message: 'denied' } });
    await expect(putFile('cvs', 'u/a.pdf', 'file:///a.pdf', 'application/pdf')).resolves.toBe('u/a.pdf');
  });
  it('surfaces storage errors', async () => {
    mockBuf = bytes(10);
    mockUpload.mockResolvedValue({ error: { message: 'Bucket not found' } });
    await expect(putFile('posts', 'u/a.jpg', 'file:///a.jpg', 'image/jpeg')).rejects.toThrow();
  });
});
