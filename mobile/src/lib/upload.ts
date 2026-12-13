import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { supabase, publicUrl } from './supabase';
import { errText } from './errors';

const rand = () => Math.random().toString(36).slice(2, 8);

export type Picked = { uri: string; width: number; height: number; mimeType?: string; fileName?: string };

/** Opens the photo library (multi-select optional). Returns [] when cancelled; throws when permission is denied. */
export async function pickImages(multiple = false, max = 10): Promise<Picked[]> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Fotoğraf arşivi izni verilmedi. Ayarlardan izin ver.');
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: multiple, selectionLimit: max, quality: 1 });
  return r.canceled ? [] : r.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height, mimeType: a.mimeType, fileName: a.fileName ?? undefined }));
}
export async function takePhoto(): Promise<Picked | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Kamera izni verilmedi. Ayarlardan izin ver.');
  const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  if (r.canceled) return null;
  const a = r.assets[0];
  return { uri: a.uri, width: a.width, height: a.height, mimeType: a.mimeType };
}
export async function pickVideo(): Promise<(Picked & { duration?: number; fileSize?: number }) | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Fotoğraf arşivi izni verilmedi. Ayarlardan izin ver.');
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], videoMaxDuration: 90, quality: 1 });
  if (r.canceled) return null;
  const a = r.assets[0];
  if ((a.fileSize ?? 0) > 25 * 1024 * 1024) throw new Error('Video en fazla 25 MB olabilir.');
  if ((a.duration ?? 0) > 90_500) throw new Error('Video en fazla 90 saniye olabilir.');
  return { uri: a.uri, width: a.width, height: a.height, mimeType: a.mimeType, duration: a.duration ?? undefined, fileSize: a.fileSize };
}
export async function pickPdf(maxMb = 5): Promise<{ uri: string; name: string; size: number } | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
  if (r.canceled) return null;
  const a = r.assets[0];
  if ((a.size ?? 0) > maxMb * 1024 * 1024) throw new Error(`PDF en fazla ${maxMb} MB olabilir.`);
  return { uri: a.uri, name: a.name, size: a.size ?? 0 };
}

/** Resizes to maxSide and re-encodes as JPEG (what the web app does before upload). */
export async function resizeJpeg(p: Picked, maxSide: number, quality = 0.86) {
  const longest = Math.max(p.width, p.height);
  const actions = longest > maxSide ? [{ resize: p.width >= p.height ? { width: maxSide } : { height: maxSide } }] : [];
  return ImageManipulator.manipulateAsync(p.uri, actions, { compress: quality, format: ImageManipulator.SaveFormat.JPEG });
}
/**
 * Reads a local file as bytes. NOTE: `fetch(fileUri).arrayBuffer()` is unreliable in React Native (it can resolve to an EMPTY
 * buffer), which uploaded 0-byte files while the post/story row was still saved. expo-file-system reads the real bytes.
 */
export async function readBytes(uri: string): Promise<ArrayBuffer> {
  let buf: ArrayBuffer | null = null;
  try { buf = await new File(uri).arrayBuffer(); } catch { buf = null; }
  if (!buf || buf.byteLength === 0) {
    try { buf = await (await fetch(uri)).arrayBuffer(); } catch { buf = null; }
  }
  if (!buf || buf.byteLength === 0) throw new Error('Seçilen dosya okunamadı. Başka bir dosya seçip tekrar dene.');
  return buf;
}

/** After an upload, confirms the stored object has the bytes we sent (a 0-byte object must never be referenced by a post). */
async function verifyStored(bucket: string, path: string, expected: number) {
  const i = path.lastIndexOf('/');
  const dir = i >= 0 ? path.slice(0, i) : '';
  const name = i >= 0 ? path.slice(i + 1) : path;
  try {
    const { data, error } = await supabase.storage.from(bucket).list(dir, { search: name, limit: 5 });
    if (error || !data) return; // listing not permitted for this bucket: cannot verify, do not block
    const hit = data.find((o) => o.name === name);
    const size = Number((hit as any)?.metadata?.size);
    if (hit && Number.isFinite(size) && size !== expected) {
      await supabase.storage.from(bucket).remove([path]).catch(() => {});
      throw new Error('Dosya yüklenirken bozuldu (boyut uyuşmuyor). Lütfen tekrar dene.');
    }
  } catch (e: any) {
    if (/bozuldu/.test(e?.message || '')) throw e;
  }
}

export async function putFile(bucket: string, path: string, uri: string, contentType: string, cacheControl = '31536000') {
  const body = await readBytes(uri);
  const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType, cacheControl });
  if (error) throw new Error(errText(error, 'Dosya yüklenemedi.'));
  await verifyStored(bucket, path, body.byteLength);
  return path;
}

const SIZES: Record<string, number> = { avatars: 512, covers: 1600, media: 1400 };
/** Uploads an image to a public bucket as <userId>/<ts>-<rand>.jpg and returns its public URL. */
export async function uploadImage(p: Picked, bucket: 'avatars' | 'covers' | 'media', userId: string): Promise<string> {
  const out = await resizeJpeg(p, SIZES[bucket]);
  const path = `${userId}/${Date.now()}-${rand()}.jpg`;
  await putFile(bucket, path, out.uri, 'image/jpeg');
  return publicUrl(bucket, path);
}
/** Post photos go to the 'posts' bucket; returns storage path + real dimensions. */
export async function uploadPostImage(p: Picked, userId: string) {
  const out = await resizeJpeg(p, 1600);
  const path = `${userId}/${Date.now()}-${rand()}.jpg`;
  await putFile('posts', path, out.uri, 'image/jpeg');
  return { path, w: out.width, h: out.height };
}
export async function uploadPostVideo(p: Picked, userId: string) {
  const ext = p.mimeType === 'video/quicktime' ? 'mov' : p.mimeType === 'video/webm' ? 'webm' : 'mp4';
  const path = `${userId}/${Date.now()}-${rand()}.${ext}`;
  await putFile('posts', path, p.uri, p.mimeType || 'video/mp4');
  return path;
}
export async function removePostFiles(paths: (string | null | undefined)[]) {
  const list = paths.filter(Boolean) as string[];
  if (!list.length) return;
  try { await supabase.storage.from('posts').remove(list); } catch { /* ignore */ }
}
export async function uploadCv(uri: string, userId: string): Promise<string> {
  const path = `${userId}/${Date.now()}-${rand()}.pdf`;
  await putFile('cvs', path, uri, 'application/pdf', '3600');
  return path;
}
