import { useEffect, useRef, useState } from 'react';
import { searchPeople } from '../../services/people';
import { useAuth } from '../../context/AuthContext';
import Modal from './Modal';
import Avatar from './Avatar';
import Icon from './Icon';

import { tn } from '../../i18n/names';
import { t as tt } from '../../i18n';
/**
 * Kişi seçici (gönderide kişi etiketleme): ara, dokunarak seç/çıkar, seçilenler üstte çip olarak görünür.
 * value: [userId], onChange([userId]). max: en fazla kişi.
 */
export default function PeoplePicker({ open, onClose, value = [], onChange, max = 20, title: titleProp }) {
  const title = titleProp || tt('ppk.title');
  const { user, getUser, cacheProfiles } = useAuth();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const timer = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    clearTimeout(timer.current);
    setBusy(true);
    timer.current = setTimeout(async () => {
      const list = await searchPeople(q, { limit: 25 }).catch(() => []);
      const others = list.filter((p) => p.id !== user.id);
      cacheProfiles(others.map((p) => ({ id: p.id, name: p.name, headline: p.headline, role: p.role, faculty: p.faculty, department: p.department, year: p.year, avatar_url: p.avatar })));
      setRows(others);
      setBusy(false);
    }, q ? 220 : 0);
    return () => clearTimeout(timer.current);
  }, [q, open, user.id, cacheProfiles]);

  useEffect(() => { if (!open) { setQ(''); setNote(''); } }, [open]);

  const toggle = (id) => {
    setNote('');
    if (value.includes(id)) { onChange(value.filter((x) => x !== id)); return; }
    if (value.length >= max) { setNote(tt('ppk.max', { n: max })); return; }
    onChange([...value, id]);
  };

  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <div className="pp">
        {value.length > 0 && (
          <ul className="pp__chips" aria-label={tt('ppk.selected')}>
            {value.map((id) => {
              const u = getUser(id);
              return (
                <li key={id}>
                  <Avatar user={u} size={22} /> <span>{u.name}</span>
                  <button type="button" onClick={() => toggle(id)} aria-label={tt('ppk.removeTag', { ad: u.name })}><Icon name="x" size={13} /></button>
                </li>
              );
            })}
          </ul>
        )}
        <label className="pp__search">
          <Icon name="search" size={17} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tt('ppk.searchPh')} aria-label={tt('ppk.search')} autoComplete="off" />
          {busy && <span className="spinner spinner--sm" aria-hidden="true" />}
        </label>
        {note && <p className="field__error" role="alert">{note}</p>}
        <ul className="pp__list">
          {rows.map((p) => {
            const on = value.includes(p.id);
            return (
              <li key={p.id}>
                <button type="button" className={`pp__row ${on ? 'is-on' : ''}`} onClick={() => toggle(p.id)} aria-pressed={on}>
                  <Avatar user={p} size={42} />
                  <span className="pp__txt"><strong>{p.name}</strong><small>{p.headline || [tn(p.department), tn(p.year)].filter(Boolean).join(' · ') || 'FSMVÜ'}</small></span>
                  <span className={`pp__check ${on ? 'is-on' : ''}`} aria-hidden="true">{on && <Icon name="check" size={14} />}</span>
                </button>
              </li>
            );
          })}
          {!busy && rows.length === 0 && <li className="muted pp__empty">{tt('ppk.none')}</li>}
        </ul>
        <div className="modal__actions">
          <button type="button" className="btn btn--primary" onClick={onClose}>Bitti{value.length ? ` (${value.length})` : ''}</button>
        </div>
      </div>
    </Modal>
  );
}
