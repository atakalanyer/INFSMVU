import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Modal from './Modal';
import Icon from './Icon';
import Avatar from './Avatar';
import { useAuth } from '../../context/AuthContext';
import { useMessages } from '../../context/MessagesContext';
import { gmailLink, mailtoLink, whatsappLink } from '../../utils/contact';
import { supabase } from '../../lib/supabase';

import { tn } from '../../i18n/names';
import { t as tt } from '../../i18n';
/**
 * "İletişime geç": kişiye WhatsApp, Gmail veya site içi mesajla doğrudan ulaşma.
 * Mesaj metni hazır gelir, kullanıcı düzenleyip istediği kanaldan gönderir.
 */
export default function ContactModal({ open, onClose, person, subject: subjectProp, defaultText = '' }) {
  const subject = subjectProp || tt('ct.subject');
  const { user } = useAuth();
  const { openWith, sendMessage } = useMessages();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Kişinin e-posta/telefonu yalnızca kendisi "iletişim bilgilerim görünsün" dediyse gelir (ek-21)
  const [contact, setContact] = useState(null);
  useEffect(() => {
    if (!open || !person?.id) return undefined;
    let alive = true;
    setContact(null);
    supabase.rpc('fsm_iletisim', { hedef: person.id }).then(({ data, error: e }) => {
      if (alive) setContact(!e && data?.acik ? { email: data.email || '', phone: data.phone || '' } : { email: '', phone: '' });
    });
    return () => { alive = false; };
  }, [open, person?.id]);

  useEffect(() => {
    if (open) { setText(defaultText || `${tt('ct.defaultText', { ad: person?.name?.split(' ')[0] || '' })} `); setError(''); setBusy(false); }
  }, [open, defaultText, person]);

  if (!person) return null;
  const wa = whatsappLink(contact?.phone, `${text}\n\n— ${user.name} (FSMVÜ Sosyal Ağ)`);
  const body = `${text}\n\n— ${user.name}\n${user.email}`;

  const inSite = async () => {
    if (text.trim().length < 2) { setError(tt('ct.writeMsg')); return; }
    setBusy(true); setError('');
    try {
      const conv = await openWith(person.id);
      await sendMessage(conv, text.trim());
      onClose();
      navigate(`/mesajlar/${person.id}`);
    } catch (e) { setError(e.message); setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={tt('pd.contact')} size="sm">
      <div className="contact">
        <div className="contact__who">
          <Avatar user={person} size={48} />
          <span><strong>{person.name}</strong><small>{tn(person.department) || person.headline}</small></span>
        </div>
        <label className="contact__label" htmlFor="contact-text">{tt('ct.yourMsg')}</label>
        <textarea id="contact-text" className="field__control" rows={5} maxLength={1000} value={text} onChange={(e) => { setText(e.target.value); setError(''); }} />
        {error && <p className="field__error" role="alert">{error}</p>}

        <div className="contact__actions">
          <button type="button" className="btn btn--primary btn--block" onClick={inSite} disabled={busy}>
            <Icon name="comment" size={18} /> {busy ? tt('adm.fb.sending') : tt('ct.sendInApp')}
          </button>
          {wa && (
            <a className="btn btn--wa btn--block" href={wa} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" size={18} /> WhatsApp’tan yaz</a>
          )}
          {contact?.email && (
            <>
              <a className="btn btn--outline btn--block" href={gmailLink(contact.email, subject, body)} target="_blank" rel="noopener noreferrer"><Icon name="mail" size={18} /> {tt('ct.gmail')}</a>
              <a className="link-btn contact__alt" href={mailtoLink(contact.email, subject, body)}>{tt('ct.mailApp')}</a>
            </>
          )}
          {contact && !contact.email && !wa && (
            <p className="muted contact__alt"><Icon name="lock" size={13} /> {tt('ct.private')}</p>
          )}
        </div>
      </div>
    </Modal>
  );
}
