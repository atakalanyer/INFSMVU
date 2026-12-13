import { useCallback, useEffect, useMemo, useState } from 'react';
import CountUp from '../components/common/CountUp';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useClub } from '../context/ClubContext';
import { CAMPUSES, EVENT_CATEGORIES } from '../config/events';
import Icon from '../components/common/Icon';
import Modal from '../components/common/Modal';
import Avatar from '../components/common/Avatar';
import FormField from '../components/auth/FormField';
import ImageUploader from '../components/common/ImageUploader';
import ClubLogo from '../components/club/ClubLogo';
import AnnouncementCard from '../components/club/AnnouncementCard';
import { timeAgo } from '../utils/format';
import FounderBadge from '../components/common/FounderBadge';

import { tn } from '../i18n/names';
import { t as tt, tc, useT } from '../i18n';
const TABS = [
  { id: 'profile', get label() { return tt('cpn.tab.profile'); }, icon: 'building' },
  { id: 'events', get label() { return tt('nav.events'); }, icon: 'calendar' },
  { id: 'announcements', get label() { return tt('nav.club.announce'); }, icon: 'send' },
  { id: 'positions', get label() { return tt('cpn.tab.positions'); }, icon: 'userPlus' },
  { id: 'members', get label() { return tt('cpn.tab.members'); }, icon: 'users' },
];

// Adres çubuğundaki ?sekme=… (menüdeki "Kulübüm" bağlantıları) ↔ panel sekmeleri
const SLUG = { tanitim: 'profile', etkinlikler: 'events', duyurular: 'announcements', pozisyonlar: 'positions', uyeler: 'members' };
const SLUG_OF = Object.fromEntries(Object.entries(SLUG).map(([k, v]) => [v, k]));

// i18n-yok: veritabanı değerleri (ekranda tn() ile)
const CLUB_CATEGORIES = ['Yazılım & Teknoloji', 'Bilim & Mühendislik', 'Sanat & Tasarım', 'Spor', 'Sosyal Sorumluluk', 'Girişimcilik', 'Kültür & Edebiyat', 'Müzik & Sahne', 'Diğer'];

const EMPTY_EVENT = {
  title: '', category: EVENT_CATEGORIES[0], campus: CAMPUSES[0], location: '',
  dateISO: '', timeStart: '', timeEnd: '', spots: 50, description: '', image: '',
};

export default function ClubPanelPage() {
  const { user } = useAuth();
  useT();
  const club = useClub();
  const { myClub } = club;
  const [params, setParams] = useSearchParams();
  const tab = SLUG[params.get('sekme')] || 'profile';
  const setTab = (id) => setParams({ sekme: SLUG_OF[id] || 'tanitim' }, { replace: true });
  const [pending, setPending] = useState(0);

  const myEvents = useMemo(() => club.allEvents.filter((e) => e.ownerId === user.id), [club.allEvents, user.id]);
  const myAnnouncements = club.announcements.filter((a) => a.authorId === user.id);
  const totalRegs = myEvents.reduce((n, e) => n + e.registered, 0);

  if (!myClub) return <NoClub />;

  const complete = Boolean(myClub.description && myClub.description.length >= 40);

  return (
    <div className="club-panel">
      <header className="club-panel__head card">
        <div className="club-panel__ident">
          <ClubLogo club={myClub} size={64} />
          <div>
            <span className="club-panel__tag"><Icon name="briefcase" size={15} /> {tt('cpn.title')}</span>
            <h1>{myClub.name}</h1>
            <Link to={`/kulup/${myClub.id}`} className="link-btn"><Icon name="eye" size={14} /> {tt('cpn.viewPublic')}</Link>
          </div>
        </div>
        <dl className="club-panel__stats">
          <div><dt>{tt('adm.ov.events')}</dt><dd><CountUp value={myEvents.length} /></dd></div>
          <div><dt>{tt('cpn.regs')}</dt><dd><CountUp value={totalRegs} /></dd></div>
          <div><dt>{tt('cpn.pending')}</dt><dd><CountUp value={pending} /></dd></div>
          <div><dt>{tt('cpn.announcement')}</dt><dd><CountUp value={myAnnouncements.length} /></dd></div>
        </dl>
      </header>

      {!complete && (
        <div className="alert alert--info">
          <Icon name="alert" size={18} />
          <span>{tt('cpn.notIntroduced')}</span>
        </div>
      )}

      <div className="tabs" role="tablist" aria-label={tt('rp.rep.title')}>
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tabs__item ${tab === t.id ? 'is-active' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
            {t.id === 'members' && pending > 0 && <span className="tabs__count">{pending}</span>}
          </button>
        ))}
      </div>

      {tab === 'profile' && <ProfileTab club={myClub} />}
      {tab === 'events' && <EventsTab myEvents={myEvents} />}
      {tab === 'announcements' && <AnnouncementsTab items={myAnnouncements} />}
      {tab === 'positions' && <PositionsTab club={myClub} />}
      <MembersTab active={tab === 'members'} club={myClub} onPending={setPending} />
    </div>
  );
}

function NoClub() {
  const { createMyClub } = useClub();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (name.trim().length < 3) { setError(tt('cpn.name3')); return; }
    setBusy(true);
    try { await createMyClub(name.trim()); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  return (
    <div className="club-panel">
      <form className="card club-form" onSubmit={submit} style={{ maxWidth: 520, margin: '0 auto' }}>
        <h2>{tt('cpn.create')}</h2>
        <p className="muted">{tt('cpn.createText')}</p>
        <FormField id="nc-name" label={tt('au.clubLabel')} value={name} error={error} onChange={(e) => { setName(e.target.value); setError(''); }} />
        <button type="submit" className="btn btn--primary" disabled={busy}>{tt('cpn.createBtn')}</button>
      </form>
    </div>
  );
}

/* ---------------------------- Kulüp tanıtımı ---------------------------- */
function ProfileTab({ club }) {
  const { saveClub } = useClub();
  const [f, setF] = useState({ ...club });
  const [state, setState] = useState({ busy: false, error: '', ok: false });
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setState((s) => ({ ...s, ok: false, error: '' })); };

  const submit = async (e) => {
    e.preventDefault();
    if (f.name.trim().length < 3) { setState({ busy: false, ok: false, error: tt('cpn.name3') }); return; }
    setState({ busy: true, error: '', ok: false });
    try {
      await saveClub({
        name: f.name.trim(), tagline: f.tagline?.trim(), description: f.description?.trim(), category: f.category,
        logo: f.logo, cover: f.cover, instagram: f.instagram?.trim(), website: f.website?.trim(), contactEmail: f.contactEmail?.trim(),
      });
      setState({ busy: false, error: '', ok: true });
    } catch (err) {
      setState({ busy: false, error: err.message, ok: false });
    }
  };

  return (
    <form className="card club-form club-form--wide" onSubmit={submit} noValidate>
      <h2>{tt('cpn.introPage')}</h2>
      <p className="muted">{tt('cpn.introText')}</p>

      <ImageUploader label={tt('cpn.cover')} value={f.cover} onChange={(u) => set('cover', u)} bucket="covers" variant="wide" aspect={3} hint={tt('cpn.coverHint')} />
      <div className="form-row">
        <ImageUploader label="Logo" value={f.logo} onChange={(u) => set('logo', u)} bucket="avatars" variant="avatar" randomKind="avatar" />
        <div>
          <FormField id="cl-name" label={tt('cpn.name')} maxLength={80} value={f.name} onChange={(e) => set('name', e.target.value)} />
          <FormField id="cl-cat" label={tt('adm.fb.category')} as="select" value={f.category || ''} onChange={(e) => set('category', e.target.value)}>
            <option value="">{tt('cpn.pickCategory')}</option>
            {CLUB_CATEGORIES.map((c) => <option key={c} value={c}>{tn(c)}</option>)}
          </FormField>
        </div>
      </div>
      <FormField id="cl-tag" label={tt('cpn.tagline')} maxLength={140} placeholder={tt('cpn.taglinePh')} value={f.tagline || ''} onChange={(e) => set('tagline', e.target.value)} />
      <FormField id="cl-desc" label={tt('cpn.desc')} as="textarea" rows={7} maxLength={3000} placeholder={tt('cpn.descPh')} hint={`${(f.description || '').length}/3000`} value={f.description || ''} onChange={(e) => set('description', e.target.value)} />
      <div className="form-row">
        <FormField id="cl-ig" label="Instagram" placeholder="https://instagram.com/…" value={f.instagram || ''} onChange={(e) => set('instagram', e.target.value)} />
        <FormField id="cl-web" label="Web sitesi" placeholder="https://…" value={f.website || ''} onChange={(e) => set('website', e.target.value)} />
      </div>
      <FormField id="cl-mail" label={tt('cpn.contactEmail')} type="email" value={f.contactEmail || ''} onChange={(e) => set('contactEmail', e.target.value)} />

      {state.error && <div className="alert alert--error" role="alert"><Icon name="alert" size={18} /><span>{state.error}</span></div>}
      {state.ok && <div className="alert alert--info" role="status"><Icon name="check" size={18} /><span>{tt('cpn.saved')}</span></div>}
      <button type="submit" className="btn btn--primary" disabled={state.busy}>{state.busy ? tt('common.saving') : tt('cpn.saveIntro')}</button>
    </form>
  );
}

/* ---------------------------- Etkinlikler ---------------------------- */
function EventsTab({ myEvents }) {
  const club = useClub();
  const [editing, setEditing] = useState(null); // null | 'new' | event
  const [viewing, setViewing] = useState(null);
  const [error, setError] = useState('');

  const remove = async (ev) => {
    if (!window.confirm(tt('cpn.delEvent'))) return;
    try { await club.deleteEvent(ev.id); } catch (e) { setError(e.message); }
  };

  return (
    <section className="club-section">
      <div className="club-section__bar">
        <p>{tt('cpn.eventsInfo')}</p>
        <button type="button" className="btn btn--primary" onClick={() => setEditing('new')}>
          <Icon name="plus" size={18} /> {tt('cpn.newEvent')}
        </button>
      </div>
      {error && <div className="alert alert--error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></div>}

      {myEvents.length === 0 ? (
        <div className="empty card"><span className="empty__icon"><Icon name="calendar" size={28} /></span><h3>{tt('cpn.noEvents')}</h3><p>{tt('cpn.noEventsText')}</p></div>
      ) : (
        <ul className="club-list">
          {myEvents.map((ev) => {
            const pct = ev.spots > 0 ? Math.min(100, Math.round((ev.registered / ev.spots) * 100)) : 0;
            return (
              <li key={ev.id} className="club-row card">
                <div className="club-row__main">
                  <strong>{ev.title}</strong>
                  <small>{ev.date} · {ev.time} · {ev.campus} ({ev.location})</small>
                  <div className="club-row__progress">
                    <div className="progress-bar"><div className="progress-bar__fill" style={{ width: `${pct}%` }} /></div>
                    <small>{ev.registered}{ev.spots > 0 ? ` / ${ev.spots}` : ''} {tt('cpn.regsShort')}</small>
                  </div>
                </div>
                <div className="club-row__actions">
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => setViewing(ev)}><Icon name="users" size={15} /> {tt('cpn.attendees')}</button>
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => setEditing(ev)}><Icon name="edit" size={15} /> {tt('common.edit')}</button>
                  <button type="button" className="icon-btn" aria-label={tt('cpn.deleteEvent')} onClick={() => remove(ev)}><Icon name="trash" size={18} /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <EventFormModal
          event={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSubmit={async (fields) => {
            if (editing === 'new') await club.createEvent(fields); else await club.updateEvent(editing.id, fields);
            setEditing(null);
          }}
        />
      )}
      {viewing && <ParticipantsModal event={viewing} onClose={() => setViewing(null)} />}
    </section>
  );
}

function EventFormModal({ event, onClose, onSubmit }) {
  const [f, setF] = useState(() => (event ? { ...EMPTY_EVENT, ...event } : EMPTY_EVENT));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const set = (k, v) => { setF((x) => ({ ...x, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })); };

  const submit = async (e) => {
    e.preventDefault();
    const err = {};
    if (f.title.trim().length < 5) err.title = tt('cpn.ev.title5');
    if (!f.location.trim()) err.location = 'Yer bilgisi gerekli.';
    if (!f.dateISO) err.dateISO = tt('cpn.ev.date');
    if (!f.timeStart || !f.timeEnd) err.timeStart = tt('cpn.ev.times');
    else if (f.timeEnd <= f.timeStart) err.timeStart = tt('cpn.ev.endAfter');
    if (!(Number(f.spots) >= 0)) err.spots = tt('cpn.ev.spots');
    if (f.description.trim().length < 20) err.description = tt('cpn.ev.desc20');
    setErrors(err);
    if (Object.keys(err).length) return;
    setBusy(true); setFormError('');
    try {
      await onSubmit({ ...f, title: f.title.trim(), location: f.location.trim(), description: f.description.trim() });
    } catch (ex) {
      setFormError(ex.message); setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={event ? tt('cpn.editEvent') : tt('cpn.newEvent')} size="lg">
      <form onSubmit={submit} noValidate>
        <ImageUploader label={tt('cpn.poster')} value={f.image} onChange={(u) => set('image', u)} bucket="media" variant="wide" aspect={16 / 9} hint={tt('cpn.posterHint')} />
        <FormField id="ev-title" label={tt('cpn.eventName')} maxLength={100} value={f.title} error={errors.title} onChange={(e) => set('title', e.target.value)} />
        <div className="form-row">
          <FormField id="ev-cat" label={tt('adm.fb.category')} as="select" value={f.category} onChange={(e) => set('category', e.target.value)}>
            {EVENT_CATEGORIES.map((c) => <option key={c} value={c}>{tn(c)}</option>)}
          </FormField>
          <FormField id="ev-campus" label={tt('cpn.campus')} as="select" value={f.campus} onChange={(e) => set('campus', e.target.value)}>
            {CAMPUSES.map((c) => <option key={c} value={c}>{tn(c)}</option>)}
          </FormField>
        </div>
        <FormField id="ev-loc" label={tt('cpn.room')} placeholder={tt('cpn.roomPh')} value={f.location} error={errors.location} onChange={(e) => set('location', e.target.value)} />
        <div className="form-row">
          <FormField id="ev-date" label="Tarih" type="date" value={f.dateISO} error={errors.dateISO} onChange={(e) => set('dateISO', e.target.value)} />
          <FormField id="ev-spots" label={tt('cpn.spots')} type="number" min="0" value={f.spots} error={errors.spots} onChange={(e) => set('spots', e.target.value)} />
        </div>
        <div className="form-row">
          <FormField id="ev-ts" label={tt('ps.start')} type="time" value={f.timeStart} error={errors.timeStart} onChange={(e) => set('timeStart', e.target.value)} />
          <FormField id="ev-te" label={tt('ps.end')} type="time" value={f.timeEnd} onChange={(e) => set('timeEnd', e.target.value)} />
        </div>
        <FormField id="ev-desc" label={tt('ps.description')} as="textarea" rows={6} maxLength={5000} hint={`${f.description.length}/5000 — ${tt('cpn.descHint')}`} value={f.description} error={errors.description} onChange={(e) => set('description', e.target.value)} />
        {formError && <div className="alert alert--error" role="alert"><Icon name="alert" size={18} /><span>{formError}</span></div>}
        <div className="modal__actions">
          <button type="button" className="btn btn--outline" onClick={onClose}>{tt('common.cancel')}</button>
            <button type="submit" className="btn btn--primary" disabled={busy}>{busy ? tt('common.saving') : event ? tt('common.save') : tt('cpn.publishEvent')}</button>
        </div>
      </form>
    </Modal>
  );
}

function ParticipantsModal({ event, onClose }) {
  const { participantsOf } = useClub();
  const { getUser } = useAuth();
  const [ids, setIds] = useState(null);
  useEffect(() => { participantsOf(event.id).then(setIds); }, [event.id, participantsOf]);

  return (
    <Modal open onClose={onClose} title={`${tt('cpn.attendees')} · ${event.title}`} size="lg">
      {ids === null ? <p className="muted">{tt('common.loading')}</p> : ids.length === 0 ? (
        <p className="muted">{tt('cpn.noAttendees')}</p>
      ) : (
        <ul className="club-people">
          {ids.map((id, i) => {
            const p = getUser(id);
            return (
              <li key={id}>
                <span className="club-people__n">{i + 1}</span>
                <Avatar user={p} size={36} />
                <div><strong><Link to={`/profil/${id}`} onClick={onClose}>{p.name}</Link></strong><small>{tn(p.department)}{p.year ? ` · ${tn(p.year)}` : ''}</small></div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="modal__actions"><button type="button" className="btn btn--outline" onClick={onClose}>{tt('common.close')}</button></div>
    </Modal>
  );
}

/* ----------------------------- Duyurular ----------------------------- */
function AnnouncementsTab({ items }) {
  const { publishAnnouncement, deleteAnnouncement } = useClub();
  const [form, setForm] = useState({ title: '', body: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const err = {};
    if (form.title.trim().length < 3) err.title = tt('cpn.an.title3');
    if (form.body.trim().length < 10) err.body = tt('cpn.an.body10');
    setErrors(err);
    if (Object.keys(err).length) return;
    setBusy(true);
    try {
      await publishAnnouncement({ title: form.title.trim(), body: form.body.trim() });
      setForm({ title: '', body: '' });
    } catch (ex) { setErrors({ body: ex.message }); } finally { setBusy(false); }
  };

  return (
    <section className="club-section club-section--split">
      <form className="card club-form" onSubmit={submit} noValidate>
        <h2>{tt('cpn.an.publishTitle')}</h2>
        <p className="muted">{tt('cpn.an.info')}</p>
        <FormField id="an-title" label={tt('ps.pubTitle')} maxLength={140} value={form.title} error={errors.title} onChange={(e) => { setForm({ ...form, title: e.target.value }); setErrors({}); }} />
        <FormField id="an-body" label={tt('cpn.an.body')} as="textarea" rows={6} maxLength={3000} hint={`${form.body.length}/3000`} value={form.body} error={errors.body} onChange={(e) => { setForm({ ...form, body: e.target.value }); setErrors({}); }} />
        <button type="submit" className="btn btn--primary" disabled={busy}><Icon name="send" size={17} /> {tt('cpn.publish')}</button>
      </form>
      <div>
        <h2 className="club-section__title">{tt('cpn.an.yours')}</h2>
        {items.length === 0 ? <div className="empty card"><h3>{tt('cpn.an.none')}</h3><p>{tt('cpn.an.noneText')}</p></div> : (
          <div className="ann-stack">
            {items.map((a) => (
              <AnnouncementCard key={a.id} item={a} compact onDelete={(id) => window.confirm(tt('cpn.an.delete')) && deleteAnnouncement(id)} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/* ------------------------- Üyeler & Başvurular ------------------------- */
const STATUS = { get pending() { return tt('adm.reps.st.bekliyor'); }, get approved() { return tt('cpn.member'); }, get rejected() { return tt('adm.reps.st.reddedildi'); } };

function MembersTab({ active, club, onPending }) {
  const { fetchMembers, reviewMembership } = useClub();
  const { getUser } = useAuth();
  const [list, setList] = useState([]);
  const [filter, setFilter] = useState('pending');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const rows = await fetchMembers(club.id);
    setList(rows);
    onPending(rows.filter((r) => r.status === 'pending').length);
  }, [fetchMembers, club.id, onPending]);

  useEffect(() => { load(); }, [load, active]);

  const act = async (m, status) => {
    try { await reviewMembership(club.id, m.userId, status); await load(); } catch (e) { setError(e.message); }
  };

  if (!active) return null;
  const shown = list.filter((m) => filter === 'all' || m.status === filter);

  return (
    <section className="club-section">
      <div className="club-section__bar">
        <h2 className="club-section__title">{tt('cpn.membersTitle')}</h2>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filtre">
          <option value="pending">{tt('cpn.f.pending')}</option><option value="approved">{tt('cpn.f.members')}</option><option value="rejected">{tt('cpn.f.rejected')}</option><option value="all">{tt('common.all')}</option>
        </select>
      </div>
      {error && <div className="alert alert--error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></div>}
      {shown.length === 0 ? <div className="empty card"><h3>{tt('cpn.f.none')}</h3><p>{tt('cpn.f.noneText')}</p></div> : (
        <ul className="club-list">
          {shown.map((m) => {
            const p = getUser(m.userId);
            return (
              <li key={m.userId} className="club-row card">
                <Avatar user={p} size={42} />
                <div className="club-row__main">
                  <strong><Link to={`/profil/${m.userId}`}>{p.name}</Link> <FounderBadge userId={m.userId} compact /></strong>
                  {m.positionTitle && <span className="pos-tag">{m.positionTitle}</span>}
                  <small>{tn(p.department)}{p.year ? ` · ${tn(p.year)}` : ''} · {timeAgo(m.createdAt)}</small>
                  {m.message && <p>“{m.message}”</p>}
                  <span className={`status-pill status-pill--${m.status === 'approved' ? 'accepted' : m.status}`}>{STATUS[m.status]}</span>
                </div>
                <div className="club-row__actions">
                  <Link to={`/mesajlar/${m.userId}`} className="btn btn--outline btn--sm"><Icon name="comment" size={15} /> {tt('prof.message')}</Link>
                  {m.status === 'pending' && (
                    <>
                      <button type="button" className="btn btn--primary btn--sm" onClick={() => act(m, 'approved')}><Icon name="check" size={15} /> {tt('cpn.accept')}</button>
                      <button type="button" className="btn btn--outline btn--sm" onClick={() => act(m, 'rejected')}><Icon name="x" size={15} /> {tt('adm.reps.reject')}</button>
                    </>
                  )}
                  {m.status === 'approved' && (
                    <button type="button" className="btn btn--ghost btn--sm" onClick={() => window.confirm(tt('cpn.removeConfirm')) && act(m, 'removed')}>{tt('cpn.remove')}</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/* ------------------------- Pozisyon ilanları ------------------------- */
function PositionsTab({ club }) {
  const { fetchPositions, addPosition, setPositionOpen, deletePosition } = useClub();
  const [list, setList] = useState([]);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => setList(await fetchPositions(club.id)), [fetchPositions, club.id]);
  useEffect(() => { load(); }, [load]);
  const run = async (fn) => { setError(''); try { await fn(); await load(); } catch (e) { setError(e.message); } };
  const add = async (e) => {
    e.preventDefault();
    if (title.trim().length < 3) { setError(tt('cpn.pos.name3')); return; }
    setBusy(true);
    await run(async () => { await addPosition(club.id, title.trim(), desc.trim()); setTitle(''); setDesc(''); });
    setBusy(false);
  };
  return (
    <section className="club-section">
      <div className="club-section__bar"><h2 className="club-section__title">{tt('cpn.pos.title')}</h2></div>
      <p className="muted">{tt('cpn.pos.info')}</p>
      {error && <div className="alert alert--error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></div>}
      <form className="card pos-form" onSubmit={add}>
        <input className="field__control" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder={tt('cpn.pos.namePh')} aria-label={tt('cpn.pos.name')} />
        <textarea className="field__control" rows={2} maxLength={600} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={tt('cpn.pos.descPh')} aria-label={tt('ps.description')} />
        <button type="submit" className="btn btn--primary" disabled={busy}><Icon name="plus" size={16} /> {tt('cpn.pos.publish')}</button>
      </form>
      {list.length === 0 ? <div className="empty card"><h3>{tt('cpn.pos.none')}</h3></div> : (
        <ul className="club-list">
          {list.map((p) => (
            <li key={p.id} className="club-row card">
              <div className="club-row__main">
                <strong>{p.title}</strong>
                {p.description && <small>{p.description}</small>}
                <span className={`status-pill status-pill--${p.isOpen ? 'accepted' : 'rejected'}`}>{p.isOpen ? tt('common.on') : tt('cpn.pos.closed')}</span>
              </div>
              <div className="club-row__actions">
                <button type="button" className="btn btn--outline btn--sm" onClick={() => run(() => setPositionOpen(p.id, !p.isOpen))}>{p.isOpen ? tt('common.close') : tt('cpn.pos.reopen')}</button>
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => window.confirm(tt('cpn.pos.delete')) && run(() => deletePosition(p.id))}>{tt('common.delete')}</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
