/**
 * Belge düzenleyici eklentileri (TipTap 3, MIT). Yalnızca Belgeler sayfası açılınca yüklenir.
 */
import { Extension } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TextStyle, Color, FontFamily, FontSize } from '@tiptap/extension-text-style';
import Highlight from '@tiptap/extension-highlight';
import TextAlign from '@tiptap/extension-text-align';
import { TableKit } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import { CharacterCount, Placeholder } from '@tiptap/extensions';
import DOMPurify from 'dompurify';

/** Güvenli, paketlenmiş (self-host) yazı tipleri. Ad → CSS yığını. */
export const FONTS = [
  { id: 'inter', label: 'Inter', css: '"Inter Variable", Inter, system-ui, sans-serif' },
  { id: 'arial', label: 'Arial', css: 'Arimo, Arial, "Liberation Sans", Helvetica, sans-serif' },
  { id: 'times', label: 'Times New Roman', css: 'Tinos, "Times New Roman", Times, "Liberation Serif", serif' },
  { id: 'calibri', label: 'Calibri', css: 'Carlito, Calibri, "Segoe UI", sans-serif' },
  { id: 'georgia', label: 'Georgia', css: 'Gelasio, Georgia, serif' },
  { id: 'courier', label: 'Courier New', css: 'Cousine, "Courier New", Courier, monospace' },
];
export const SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72];
export const LINE_HEIGHTS = ['1', '1.15', '1.5', '2', '2.5'];

/** Paragraf / başlık düzeyinde satır aralığı ve girinti. */
const BlockStyle = Extension.create({
  name: 'blockStyle',
  addGlobalAttributes() {
    return [{
      types: ['paragraph', 'heading'],
      attributes: {
        lineHeight: {
          default: null,
          parseHTML: (el) => (LINE_HEIGHTS.includes(el.style.lineHeight) ? el.style.lineHeight : null),
          renderHTML: (a) => (a.lineHeight ? { style: `line-height: ${a.lineHeight}` } : {}),
        },
        indent: {
          default: 0,
          parseHTML: (el) => { const m = /^(\d+(?:\.\d+)?)em$/.exec(el.style.marginLeft || el.style.marginInlineStart || ''); return m ? Math.min(8, Math.round(Number(m[1]) / 2)) : 0; },
          renderHTML: (a) => (a.indent ? { style: `margin-left: ${a.indent * 2}em` } : {}),
        },
      },
    }];
  },
  addCommands() {
    const setAttr = (fn) => () => ({ state, tr, dispatch }) => {
      const { from, to } = state.selection;
      let changed = false;
      state.doc.nodesBetween(from, to, (node, pos) => {
        if (node.type.name === 'paragraph' || node.type.name === 'heading') {
          const next = fn(node.attrs);
          if (next) { tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...next }); changed = true; }
        }
      });
      if (changed && dispatch) dispatch(tr);
      return changed;
    };
    return {
      setLineHeight: (lh) => setAttr(() => ({ lineHeight: lh }))(),
      indentBlock: () => setAttr((a) => (a.indent < 8 ? { indent: a.indent + 1 } : null))(),
      outdentBlock: () => setAttr((a) => (a.indent > 0 ? { indent: a.indent - 1 } : null))(),
    };
  },
  addKeyboardShortcuts() {
    return {
      Tab: () => (this.editor.isActive('listItem') || this.editor.isActive('taskItem') ? false : this.editor.commands.indentBlock()),
      'Shift-Tab': () => (this.editor.isActive('listItem') || this.editor.isActive('taskItem') ? false : this.editor.commands.outdentBlock()),
    };
  },
});

/** Özel kovadaki görsel: kalıcı kimlik data-dosya'da, src her açılışta kısa süreli imzalı bağlantıyla doldurulur. */
const OaImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      dosya: { default: null, parseHTML: (el) => el.getAttribute('data-dosya'), renderHTML: (a) => (a.dosya ? { 'data-dosya': a.dosya } : {}) },
    };
  },
});

export function buildExtensions(placeholder) {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      link: { openOnClick: false, autolink: true, protocols: ['http', 'https', 'mailto'], HTMLAttributes: { rel: 'noopener noreferrer nofollow', target: '_blank' } },
    }),
    TextStyle, Color, FontFamily, FontSize,
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right', 'justify'] }),
    TableKit.configure({ table: { resizable: false } }),
    OaImage.configure({ inline: false, allowBase64: false }),
    TaskList, TaskItem.configure({ nested: true }),
    CharacterCount,
    Placeholder.configure({ placeholder }),
    BlockStyle,
  ];
}

/* ---------------- Güvenlik: HTML temizleme ---------------- */
const PURIFY = {
  ALLOWED_TAGS: ['p', 'br', 'h1', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'span', 'a', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre', 'hr',
    'table', 'thead', 'tbody', 'tr', 'th', 'td', 'colgroup', 'col', 'img', 'div', 'label', 'input'],
  ALLOWED_ATTR: ['href', 'target', 'rel', 'style', 'src', 'alt', 'title', 'colspan', 'rowspan', 'colwidth', 'data-type', 'data-checked', 'data-dosya', 'data-color', 'type', 'checked', 'start'],
  ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|blob:|$)/i,
  ALLOW_DATA_ATTR: true, // yalnızca aşağıdaki kancada izin verilen data-* kalır
};
const DATA_OK = new Set(['data-type', 'data-checked', 'data-dosya', 'data-color']);
DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
  if (data.attrName.startsWith('data-') && !DATA_OK.has(data.attrName)) data.keepAttr = false;
  if (data.attrName === 'data-dosya' && !/^[0-9a-f-]{36}$/i.test(data.attrValue)) data.keepAttr = false;
});
/** Görüntülemeden önce (sunucudan / taslaktan gelen içerik). */
export function sanitizeForView(html) {
  return DOMPurify.sanitize(String(html || '<p></p>'), PURIFY);
}
/**
 * Kaydetmeden önce: temizle + görev listesi onay kutularını (yalnız görünüm) ve kısa süreli görsel bağlantılarını çıkar.
 * Sunucu da tehlikeli içeriği reddeder (ek-24 oa_belge_bekci).
 */
export function sanitizeForSave(html) {
  const clean = DOMPurify.sanitize(String(html || ''), { ...PURIFY, RETURN_DOM: true });
  clean.querySelectorAll('li[data-type="taskItem"] > label').forEach((l) => l.remove());
  clean.querySelectorAll('input, label').forEach((el) => el.replaceWith(...el.childNodes));
  clean.querySelectorAll('img[data-dosya]').forEach((img) => img.setAttribute('src', ''));
  return clean.innerHTML || '<p></p>';
}
