import { useCallback, useEffect, useState } from 'react';
import { supabase, errText } from '../../lib/supabase';
import { inappropriateMsg, isInappropriate } from '../../utils/contentFilter';
import Modal from '../common/Modal';
import ConfirmDialog from '../common/ConfirmDialog';
import Icon from '../common/Icon';

import { locale, t, tc, useT } from '../../i18n';
import { tn } from '../../i18n/names';
/**
 * LinkedIn profil bölümleri. Alan adları veritabanındaki profile_entries sütunlarıyla aynıdır (ek-10).
 * Etiketler seçili dilde üretilir (getSections). Dil seviyesi DEĞERİ veritabanına Türkçe yazılır, ekranda tn() ile çevrilir.
 */
const LEVELS = ['Başlangıç', 'Orta', 'İleri', 'Ana dil']; // i18n-yok (veritabanı değeri; tn ile gösterilir)
export const getSections = () => [
  { kind: 'experience', title: t('ps.experience'), icon: 'briefcase', add: t('ps.experienceAdd'), fTitle: t('ps.position'), fOrg: t('ps.company'), ph: t('ps.positionPh'), phOrg: t('ps.companyPh'), dates: true, current: t('ps.currentRole'), loc: true, desc: true, empty: t('ps.experienceEmpty') },
  { kind: 'education', title: t('ps.education'), icon: 'graduation', add: t('ps.educationAdd'), fTitle: t('ps.program'), fOrg: t('ps.school'), ph: t('ps.programPh'), phOrg: t('ps.schoolPh'), dates: true, current: t('ps.currentStudy'), desc: true, empty: t('ps.educationEmpty') },
  { kind: 'volunteer', title: t('ps.volunteer'), icon: 'users', add: t('ps.volunteerAdd'), fTitle: t('ps.role'), fOrg: t('ps.organisation'), ph: t('ps.rolePh'), phOrg: t('ps.organisationPh'), dates: true, current: t('ps.currentOngoing'), desc: true },
  { kind: 'certificate', title: t('ps.certificates'), icon: 'award', add: t('ps.certificateAdd'), fTitle: t('ps.certName'), fOrg: t('ps.issuer'), ph: t('ps.certPh'), phOrg: t('ps.issuerPh'), dateOne: t('ps.issued'), url: t('ps.verifyUrl') },
  { kind: 'award', title: t('ps.awards'), icon: 'star', add: t('ps.awardAdd'), fTitle: t('ps.award'), fOrg: t('ps.awardIssuer'), ph: t('ps.awardPh'), phOrg: t('ps.awardIssuerPh'), dateOne: t('ps.date'), desc: true },
  { kind: 'language', title: t('ps.languages'), icon: 'globe', add: t('ps.languageAdd'), fTitle: t('ps.language'), fOrg: t('ps.level'), ph: t('ps.languagePh'), levels: LEVELS },
  { kind: 'publication', title: t('ps.publications'), icon: 'file', add: t('ps.publicationAdd'), fTitle: t('ps.pubTitle'), fOrg: t('ps.publisher'), ph: t('ps.pubTitlePh'), phOrg: t('ps.publisherPh'), dateOne: t('ps.pubDate'), url: t('ps.link'), desc: true },
];
const sectionOf = (k) => getSections().find((s) => s.kind === k);

const ym = (d) => (d ? new Date(`${d.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString(locale(), { month: 'short', year: 'numeric' }) : '');
function duration(a, b) {
  if (!a) return '';
  const s = new Date(a); const e = b ? new Date(b) : new Date();
  let m = (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth()) + 1;
  if (m < 1) m = 1;
  const y = Math.floor(m / 12); const r = m % 12;
  return [y && tc('ps.years', y), r && tc('ps.months', r)].filter(Boolean).join(' ');
}
const EMPTY = { title: '', org: '', location: '', start: '', end: '', is_current: false, description: '', url: '' };

function EntryForm({ open, onClose, sec, entry, userId, onSaved }) {
  useT();
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [askDel, setAskDel] = useState(false);
  useEffect(() => {
    if (!open) return;
    setErr(''); setAskDel(false);
    setF(entry ? {
      title: entry.title || '', org: entry.org || '', location: entry.location || '',
      start: entry.start_date ? entry.start_date.slice(0, 7) : '', end: entry.end_date ? entry.end_date.slice(0, 7) : '',
      is_current: Boolean(entry.is_current), description: entry.description || '', url: entry.url || '',
    } : EMPTY);
  }, [open, entry]);
  if (!sec) return null;
  const set = (k, v) => { setF((p) => ({ ...p, [k]: v })); setErr(''); };

  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (!f.title.trim()) { setErr(t('ps.required', { x: sec.fTitle })); return; }
    if ([f.title, f.org, f.location, f.description].some((t) => t && isInappropriate(t))) { setErr(inappropriateMsg()); return; }
    if (f.url && !/^https?:\/\/\S+\.\S+/i.test(f.url.trim())) { setErr(t('ps.urlHttps')); return; }
    if (f.start && f.end && !f.is_current && f.end < f.start) { setErr(t('ps.endBeforeStart')); return; }
    const row = {
      user_id: userId, kind: sec.kind, title: f.title.trim(), org: f.org.trim() || null,
      location: sec.loc ? f.location.trim() || null : null,
      start_date: f.start ? `${f.start}-01` : null,
      end_date: sec.dates && !f.is_current && f.end ? `${f.end}-01` : null,
      is_current: Boolean(sec.dates && f.is_current),
      description: sec.desc ? f.description.trim() || null : null,
      url: sec.url ? f.url.trim() || null : null,
    };
    setBusy(true);
    const res = entry
      ? await supabase.from('profile_entries').update(row).eq('id', entry.id)
      : await supabase.from('profile_entries').insert(row);
    setBusy(false);
    if (res.error) {
      setErr(/relation|schema cache/i.test(res.error.message) ? t('ps.needsSql') : errText(res.error, t('common.saveFailed')));
      return;
    }
    onSaved(); onClose();
  };
  const remove = async () => {
    setBusy(true);
    const { error } = await supabase.from('profile_entries').delete().eq('id', entry.id);
    setBusy(false);
    if (error) { setErr(errText(error, t('adm.common.deleteFailed'))); setAskDel(false); return; }
    setAskDel(false); onSaved(); onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={entry ? t('ps.editTitle', { x: sec.title }) : sec.add} size="md">
      <form className="pe-form" onSubmit={save} noValidate>
        <label><span>{sec.fTitle} *</span><input value={f.title} maxLength={120} onChange={(e) => set('title', e.target.value)} placeholder={sec.ph} autoFocus /></label>
        {sec.levels ? (
          <label><span>{sec.fOrg}</span>
            <select value={f.org} onChange={(e) => set('org', e.target.value)}>
              <option value="">{t('common.choose')}</option>
              {sec.levels.map((l) => <option key={l} value={l}>{tn(l)}</option>)}
            </select>
          </label>
        ) : (
          <label><span>{sec.fOrg}</span><input value={f.org} maxLength={120} onChange={(e) => set('org', e.target.value)} placeholder={sec.phOrg} /></label>
        )}
        {sec.loc && <label><span>{t('ps.location')}</span><input value={f.location} maxLength={80} onChange={(e) => set('location', e.target.value)} placeholder={t('ps.locationPh')} /></label>}
        {sec.dates && (
          <>
            <label className="pe-form__check"><input type="checkbox" checked={f.is_current} onChange={(e) => set('is_current', e.target.checked)} /> {sec.current}</label>
            <div className="pe-form__row">
              <label><span>{t('ps.start')}</span><input type="month" value={f.start} onChange={(e) => set('start', e.target.value)} /></label>
              <label><span>{t('ps.end')}</span><input type="month" value={f.is_current ? '' : f.end} onChange={(e) => set('end', e.target.value)} disabled={f.is_current} /></label>
            </div>
          </>
        )}
        {sec.dateOne && <label><span>{sec.dateOne}</span><input type="month" value={f.start} onChange={(e) => set('start', e.target.value)} /></label>}
        {sec.url && <label><span>{sec.url}</span><input type="url" value={f.url} maxLength={300} onChange={(e) => set('url', e.target.value)} placeholder="https://" /></label>}
        {sec.desc && <label><span>{t('ps.description')}</span><textarea rows={4} value={f.description} maxLength={1000} onChange={(e) => set('description', e.target.value)} placeholder={t('ps.descriptionPh')} /><small className="muted">{f.description.length}/1000</small></label>}
        {err && <p className="field__error" role="alert">{err}</p>}
        <div className="modal__actions">
          {entry && <button type="button" className="btn btn--ghost cmp__danger" onClick={() => setAskDel(true)} disabled={busy}><Icon name="trash" size={15} /> {t('common.delete')}</button>}
          <button type="button" className="btn btn--outline" onClick={onClose} disabled={busy}>{t('common.cancel')}</button>
          <button type="submit" className="btn btn--primary" disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
        </div>
      </form>
      <ConfirmDialog open={askDel} danger busy={busy} title={t('ps.deleteTitle')} message={t('ps.deleteText')} confirmLabel={t('common.delete')} onConfirm={remove} onCancel={() => setAskDel(false)} />
    </Modal>
  );
}

/** Profil kayıtlarını yükler. */
export function useProfileEntries(userId) {
  const [rows, setRows] = useState(null);
  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error } = await supabase.from('profile_entries').select('*').eq('user_id', userId)
      .order('is_current', { ascending: false }).order('start_date', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false });
    setRows(error ? [] : data || []);
  }, [userId]);
  useEffect(() => { setRows(null); load(); }, [load]);
  return { rows, reload: load };
}

/** Tek bir kayıt satırı (LinkedIn deneyim kartı gibi). */
function Entry({ e, sec, isMe, onEdit }) {
  const [more, setMore] = useState(false);
  const range = sec.dates
    ? [ym(e.start_date), e.is_current ? t('ps.present') : ym(e.end_date)].filter(Boolean).join(' – ')
    : ym(e.start_date);
  const dur = sec.dates && e.start_date ? duration(e.start_date, e.is_current ? null : e.end_date) : '';
  const long = (e.description || '').length > 220;
  return (
    <li className="pe">
      <span className="pe__ic" aria-hidden="true"><Icon name={sec.icon} size={20} /></span>
      <div className="pe__body">
        <strong>{e.title}</strong>
        {e.org && <span>{sec.levels ? tn(e.org) : e.org}</span>}
        {(range || dur) && <small>{[range, dur].filter(Boolean).join(' · ')}</small>}
        {e.location && <small>{e.location}</small>}
        {e.description && (
          <p>{long && !more ? `${e.description.slice(0, 220)}… ` : e.description}{long && <button type="button" className="link-btn" onClick={() => setMore((m) => !m)}>{more ? ` ${t('prof.bioLess')}` : ` ${t('ps.seeMore')}`}</button>}</p>
        )}
        {e.url && <a href={e.url} target="_blank" rel="noopener noreferrer nofollow" className="pe__link"><Icon name="link" size={13} /> {sec.kind === 'certificate' ? t('ps.showCert') : t('ps.openLink')}</a>}
      </div>
      {isMe && <button type="button" className="icon-btn pe__edit" onClick={() => onEdit(e)} aria-label={t('ps.editTitle', { x: e.title })}><Icon name="edit" size={16} /></button>}
    </li>
  );
}

/** Tüm bölümler. Kendi profilinde boş bölümler "ekle" düğmesiyle görünür; başkasında yalnızca dolu olanlar. */
export default function ProfileSections({ userId, isMe, only = null }) {
  const { rows, reload } = useProfileEntries(userId);
  const [form, setForm] = useState(null); // { sec, entry }
  useT();
  const SECTIONS = getSections();
  if (rows === null) return <div className="boot-loader boot-loader--inline"><span className="spinner" /></div>;
  const list = (only ? SECTIONS.filter((s) => only.includes(s.kind)) : SECTIONS);
  const visible = list.filter((s) => isMe ? ['experience', 'education'].includes(s.kind) || rows.some((r) => r.kind === s.kind) : rows.some((r) => r.kind === s.kind));

  return (
    <>
      {visible.map((sec) => {
        const items = rows.filter((r) => r.kind === sec.kind);
        return (
          <section key={sec.kind} className="card pf-card">
            <header className="pf-card__head">
              <h2>{sec.title}</h2>
              {isMe && <button type="button" className="icon-btn" onClick={() => setForm({ sec, entry: null })} aria-label={sec.add} title={sec.add}><Icon name="plus" size={20} /></button>}
            </header>
            {items.length === 0 ? (
              <p className="muted pf-card__empty">{sec.empty || t('ps.empty')}</p>
            ) : (
              <ul className="pe-list">
                {items.map((e) => <Entry key={e.id} e={e} sec={sec} isMe={isMe} onEdit={(entry) => setForm({ sec, entry })} />)}
              </ul>
            )}
          </section>
        );
      })}
      {isMe && (
        <section className="card pf-card pf-card--add">
          <h2>{t('ps.addSection')}</h2>
          <div className="pf-addchips">
            {SECTIONS.filter((s) => !visible.includes(s)).map((s) => (
              <button key={s.kind} type="button" className="chip" onClick={() => setForm({ sec: s, entry: null })}><Icon name={s.icon} size={14} /> {s.title}</button>
            ))}
            {SECTIONS.every((s) => visible.includes(s)) && <span className="muted">{t('ps.allAdded')}</span>}
          </div>
        </section>
      )}
      <EntryForm open={Boolean(form)} onClose={() => setForm(null)} sec={form?.sec} entry={form?.entry} userId={userId} onSaved={reload} />
    </>
  );
}

export { sectionOf };
