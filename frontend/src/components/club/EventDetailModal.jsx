import { useState } from 'react';
import { Link } from 'react-router-dom';
import Modal from '../common/Modal';
import Icon from '../common/Icon';
import ShareDialog from '../common/ShareDialog';
import EventImage from './EventImage';
import CheckinPanel from './CheckinPanel';
import { useClub } from '../../context/ClubContext';
import { useAuth } from '../../context/AuthContext';

import { locale, t as tt, tc } from '../../i18n';
import { tn } from '../../i18n/names';
const pad = (n) => String(n).padStart(2, '0');

/** Takvime ekle: .ics dosyası üretir (Google, Apple, Outlook takvimleri açar). */
function downloadIcs(ev) {
  const [y, m, d] = ev.dateISO.split('-').map(Number);
  const t = (str, fallback) => {
    const [h, mi] = (str || fallback).split(':').map(Number);
    return `${y}${pad(m)}${pad(d)}T${pad(h || 0)}${pad(mi || 0)}00`;
  };
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FSMVU Sosyal Ag//TR', 'BEGIN:VEVENT',
    `UID:${ev.id}@fsmvu-sosyal-ag`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART:${t(ev.timeStart, '09:00')}`,
    `DTEND:${t(ev.timeEnd, ev.timeStart ? ev.timeStart : '10:00')}`,
    `SUMMARY:${ev.title.replace(/[,;\n]/g, ' ')}`,
    `LOCATION:${[ev.campus, ev.location].filter(Boolean).join(' - ').replace(/[,;\n]/g, ' ')}`,
    `DESCRIPTION:${(ev.description || '').slice(0, 500).replace(/\n/g, '\\n').replace(/[,;]/g, ' ')}`,
    'END:VEVENT', 'END:VCALENDAR',
  ];
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'etkinlik.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const isPast = (ev) => ev.dateISO < new Date().toISOString().slice(0, 10);

export default function EventDetailModal({ event: ev, onClose }) {
  const { user } = useAuth();
  const { isRegistered, toggleRegistration, clubById } = useClub();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [share, setShare] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  if (!ev) return null;

  const club = clubById[ev.clubId];
  const reg = isRegistered(ev.id);
  const past = isPast(ev);
  const full = ev.spots > 0 && ev.registered >= ev.spots && !reg;
  const percent = ev.spots > 0 ? Math.min(100, Math.round((ev.registered / ev.spots) * 100)) : 0;
  const mine = ev.ownerId === user.id;

  const toggle = async () => {
    setBusy(true); setError('');
    try { await toggleRegistration(ev.id); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <>
      <Modal open onClose={onClose} title={ev.title} size="lg">
        <div className="evd">
          <div className="evd__media">
            <EventImage event={ev} />
            <span className="event-card__category">{tn(ev.category)}</span>
            {past && <span className="evd__past">Sona erdi</span>}
          </div>

          <div className="evd__grid">
            <div className="evd__main">
              <h3 className="evd__title">{ev.title}</h3>
              <div className="evd__desc">
                {(ev.description || tt('evd.noDesc')).split(/\n{2,}/).map((para, i) => (
                  <p key={i}>{para}</p>
                ))}
              </div>
            </div>

            <aside className="evd__side">
              <ul className="evd__facts">
                <li><Icon name="calendar" size={18} /><span><strong>{ev.date}</strong><small>{ev.time || 'Saat belirtilmedi'}</small></span></li>
                <li><Icon name="mapPin" size={18} /><span><strong>{tn(ev.campus) || tt('evd.noCampus')}</strong><small>{ev.location}</small></span></li>
                <li>
                  <Icon name="users" size={18} />
                  <span>
                    <strong>{club ? <Link to={`/kulup/${club.id}`} onClick={onClose}>{ev.club}</Link> : ev.club}</strong>
                    <small>{tt('evd.organiser')}</small>
                  </span>
                </li>
              </ul>

              {ev.spots > 0 ? (
                <div className="event-card__progress">
                  <div className="event-card__progress-labels">
                    <small>{tt('evd.occupancy')}</small>
                    <small>{ev.registered} / {ev.spots} (%{percent})</small>
                  </div>
                  <div className="progress-bar"><div className="progress-bar__fill" style={{ width: `${percent}%` }} /></div>
                </div>
              ) : (
                <p className="evd__open">{tc('evd.registeredN', ev.registered)} · {tt('evd.noLimit')}</p>
              )}

              {error && <p className="field__error" role="alert">{error}</p>}
              {!mine && (
                <button type="button" className={`btn btn--block ${reg ? 'btn--outline is-registered' : 'btn--primary'}`} disabled={busy || past || full} onClick={toggle}>
                  <Icon name={reg ? 'check' : 'plus'} size={18} />
                  {past ? tt('evd.ended') : full ? tt('evd.full') : reg ? tt('evd.registeredCancel') : tt('evd.register')}
                </button>
              )}
              {mine && <button type="button" className="btn btn--outline btn--block btn--sm" onClick={() => setQrOpen(true)}><Icon name="qr" size={16} /> Yoklama QR kodu</button>}
              <div className="evd__row">
                <button type="button" className="btn btn--outline btn--sm" onClick={() => downloadIcs(ev)}><Icon name="calendar" size={16} /> Takvime ekle</button>
                <button type="button" className="btn btn--outline btn--sm" onClick={() => setShare(true)}><Icon name="share" size={16} /> {tt('post.share')}</button>
              </div>
            </aside>
          </div>
        </div>
      </Modal>
      {qrOpen && <CheckinPanel event={ev} onClose={() => setQrOpen(false)} />}
      <ShareDialog
        open={share}
        onClose={() => setShare(false)}
        url={`${window.location.origin}/paylas/etkinlik/${ev.id}`}
        title={ev.title}
        text={`${ev.date} · ${ev.campus} — ${ev.club}`}
      />
    </>
  );
}
