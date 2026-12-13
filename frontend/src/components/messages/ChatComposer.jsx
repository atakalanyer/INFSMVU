import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { t as tt } from '../../i18n';
import Icon from '../common/Icon';
import EmojiPanel from './EmojiPanel';
import { fileSize, isCoarsePointer, snippet } from './chatUtils';
import { sendTyping } from '../../lib/convLive';

const MAX = 2000;
const ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';
export const okFile = (f) => f && /^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type);

/**
 * Mesaj yazma alanı: kendiliğinden büyüyen kutu, emoji paneli, fotoğraf/PDF eki (seç, yapıştır, sürükle),
 * yanıt önizlemesi, karakter sayacı. Masaüstünde Enter gönderir; telefonda Enter yeni satırdır.
 */
const ChatComposer = forwardRef(function ChatComposer({ convId, disabled, replyTo, replyLabel, onCancelReply, onSend, onError }, ref) {
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const taRef = useRef(null);
  const fileRef = useRef(null);
  const typingAt = useRef(0);
  const stopTimer = useRef(null);

  useImperativeHandle(ref, () => ({
    focus: () => taRef.current?.focus(),
    attach: (f) => pickFile(f),
    setText: (t) => { setText(t); setTimeout(() => taRef.current?.focus(), 0); },
  }));

  useEffect(() => {
    if (!file || !file.type?.startsWith('image/')) { setPreview(''); return undefined; }
    const u = URL.createObjectURL(file);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  // Kendiliğinden büyüyen kutu (en fazla ~6 satır)
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = `${Math.min(ta.scrollHeight, 150)}px`;
  }, [text]);

  useEffect(() => () => { clearTimeout(stopTimer.current); if (convId) sendTyping(convId, false); }, [convId]);

  const pickFile = (f) => {
    if (!f) return;
    if (!okFile(f)) { onError?.(tt('dm.err.type')); return; }
    if (f.size > 5 * 1024 * 1024) { onError?.(tt('dm.err.size')); return; }
    setFile(f);
    setTimeout(() => taRef.current?.focus(), 0);
  };

  const typing = (v) => {
    setText(v.slice(0, MAX));
    if (!convId) return;
    const now = Date.now();
    if (v.trim() && now - typingAt.current > 2500) { typingAt.current = now; sendTyping(convId, true); }
    clearTimeout(stopTimer.current);
    stopTimer.current = setTimeout(() => { typingAt.current = 0; sendTyping(convId, false); }, 3000);
  };

  const submit = (e) => {
    e?.preventDefault();
    const body = text.trim();
    if ((!body && !file) || disabled) return;
    onSend(body, file);
    setText(''); setFile(null); setEmojiOpen(false);
    if (fileRef.current) fileRef.current.value = '';
    clearTimeout(stopTimer.current); typingAt.current = 0;
    if (convId) sendTyping(convId, false);
    taRef.current?.focus();
  };

  const onKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !isCoarsePointer()) { e.preventDefault(); submit(); }
    if (e.key === 'Escape' && replyTo) { e.preventDefault(); onCancelReply(); }
  };

  const onPaste = (e) => {
    const f = [...(e.clipboardData?.files || [])].find(okFile);
    if (f) { e.preventDefault(); pickFile(f); }
  };

  const insertEmoji = (em) => {
    const ta = taRef.current;
    if (!ta) { setText((t) => (t + em).slice(0, MAX)); return; }
    const a = ta.selectionStart ?? text.length; const b = ta.selectionEnd ?? text.length;
    const next = (text.slice(0, a) + em + text.slice(b)).slice(0, MAX);
    setText(next);
    requestAnimationFrame(() => { ta.focus(); const p = a + em.length; ta.setSelectionRange(p, p); });
  };

  const can = Boolean((text.trim() || file) && !disabled);

  return (
    <form className="dm-composer" onSubmit={submit}>
      {replyTo && (
        <div className="dm-composer__reply">
          <Icon name="reply" size={16} />
          <span><strong>{replyLabel}</strong><small>{snippet(replyTo)}</small></span>
          <button type="button" className="dm-iconbtn" onClick={onCancelReply} aria-label={tt('dm.cancelReply')}><Icon name="x" size={16} /></button>
        </div>
      )}
      {file && (
        <div className="dm-composer__file">
          {preview ? <img src={preview} alt="" /> : <span className="dm-composer__pdf"><Icon name="file" size={22} /></span>}
          <span><strong>{file.name}</strong><small>{file.type === 'application/pdf' ? 'PDF' : tt('dm.photo')} · {fileSize(file.size)}</small></span>
          <button type="button" className="dm-iconbtn" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ''; }} aria-label={tt('dm.removeAttachment')}><Icon name="x" size={16} /></button>
        </div>
      )}
      <div className="dm-composer__row">
        <input ref={fileRef} type="file" hidden accept={ACCEPT} onChange={(e) => pickFile(e.target.files?.[0])} />
        <div className="dm-composer__box">
          <span className="dm-composer__emoji">
            <button type="button" className={`dm-iconbtn ${emojiOpen ? 'is-on' : ''}`} data-emoji-toggle onClick={() => setEmojiOpen((o) => !o)} aria-label="Emoji ekle" aria-expanded={emojiOpen} disabled={disabled}>
              <Icon name="smile" size={21} />
            </button>
            {emojiOpen && <EmojiPanel onPick={insertEmoji} onClose={() => setEmojiOpen(false)} />}
          </span>
          <textarea
            ref={taRef}
            value={text}
            onChange={(e) => typing(e.target.value)}
            onKeyDown={onKey}
            onPaste={onPaste}
            placeholder={disabled ? tt('msg.opening') : tt('msg.write')}
            rows={1}
            maxLength={MAX}
            aria-label={tt('msg.write')}
            enterKeyHint={isCoarsePointer() ? 'enter' : 'send'}
            disabled={disabled}
          />
          {text.length > MAX - 200 && <small className="dm-composer__count" aria-live="polite">{MAX - text.length}</small>}
          <button type="button" className="dm-iconbtn" onClick={() => fileRef.current?.click()} aria-label={tt('dm.attach')} title={tt('dm.attachTitle')} disabled={disabled}>
            <Icon name="paperclip" size={20} />
          </button>
          <button type="button" className="dm-iconbtn dm-composer__cam" onClick={() => { if (fileRef.current) { fileRef.current.accept = 'image/jpeg,image/png,image/webp'; fileRef.current.click(); fileRef.current.accept = ACCEPT; } }} aria-label={tt('dm.sendPhoto')} disabled={disabled}>
            <Icon name="image" size={20} />
          </button>
        </div>
        <button type="submit" className={`dm-send ${can ? 'is-ready' : ''}`} disabled={!can} aria-label={tt('ast.send')}>
          <Icon name="send" size={20} />
        </button>
      </div>
    </form>
  );
});

export default ChatComposer;
