/** #etiket yakalama (Türkçe harfler dahil). Metin içinde en az 2 karakterlik etiketler. */
export const TAG_RE = /(^|[\s(])#([\p{L}\p{N}_]{2,40})/gu;

export const normTag = (t) => String(t || '').replace(/^#/, '').toLocaleLowerCase('tr-TR');

export function extractTags(text) {
  const out = new Set();
  String(text || '').replace(TAG_RE, (_, __, tag) => { out.add(normTag(tag)); return ''; });
  return [...out];
}
