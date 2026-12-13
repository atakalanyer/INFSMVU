import { useState } from 'react';
import Modal from './Modal';
import Icon from './Icon';

import { t as tt } from '../../i18n';
/** Gerçek paylaşım seçenekleri: sistem paylaşım menüsü, WhatsApp, LinkedIn, X, Telegram, Facebook, Instagram, e-posta, bağlantı kopyala. */
export default function ShareDialog({ open, onClose, url, title, text }) {
  const [copied, setCopied] = useState('');
  const message = text ? `${title} — ${text}` : title;
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(message);
  const canNative = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copy = async (kind = 'link') => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch { /* yoksay */ }
      document.body.removeChild(ta);
    }
    setCopied(kind);
    setTimeout(() => setCopied(''), 2500);
  };

  const nativeShare = async () => {
    try {
      await navigator.share({ title, text: message, url });
      onClose();
    } catch { /* kullanıcı vazgeçti */ }
  };

  const targets = [
    { id: 'wa', label: 'WhatsApp', icon: 'whatsapp', color: '#25d366', href: `https://wa.me/?text=${encodeURIComponent(`${message}\n${url}`)}` },
    { id: 'li', label: 'LinkedIn', icon: 'linkedin', color: '#0a66c2', href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
    { id: 'x', label: 'X (Twitter)', icon: 'xsocial', color: '#111827', href: `https://twitter.com/intent/tweet?text=${t}&url=${u}` },
    { id: 'tg', label: 'Telegram', icon: 'telegram', color: '#229ed9', href: `https://t.me/share/url?url=${u}&text=${t}` },
    { id: 'fb', label: 'Facebook', icon: 'facebook', color: '#1877f2', href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { id: 'mail', label: 'E-posta', icon: 'mail', color: '#9b1c31', href: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${message}\n\n${url}`)}`, same: true },
  ];

  return (
    <Modal open={open} onClose={onClose} title={tt('post.share')} size="sm">
      <div className="share">
        <p className="share__title">{title}</p>
        {canNative && (
          <button type="button" className="btn btn--primary btn--block" onClick={nativeShare}>
            <Icon name="share" size={18} /> {tt('sh.native')}
          </button>
        )}
        <div className="share__grid">
          {targets.map((x) => (
            <a key={x.id} className="share__item" href={x.href} {...(x.same ? {} : { target: '_blank', rel: 'noopener noreferrer' })} onClick={onClose}>
              <span style={{ background: x.color }}><Icon name={x.icon} size={22} /></span>
              {x.label}
            </a>
          ))}
          <a
            className="share__item"
            href="https://www.instagram.com/"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => copy('ig')}
          >
            <span style={{ background: 'linear-gradient(45deg,#f9a825,#e1306c,#833ab4)' }}><Icon name="instagram" size={22} /></span>
            Instagram
          </a>
        </div>
        {copied === 'ig' && (
          <p className="share__hint" role="status">{tt('sh.igHint')}</p>
        )}
        <div className="share__link">
          <input readOnly value={url} aria-label={tt('sh.link')} onFocus={(e) => e.target.select()} />
          <button type="button" className="btn btn--outline btn--sm" onClick={() => copy('link')}>
            <Icon name={copied === 'link' ? 'check' : 'copy'} size={16} /> {copied === 'link' ? tt('common.copied') : tt('common.copy')}
          </button>
        </div>
      </div>
    </Modal>
  );
}
