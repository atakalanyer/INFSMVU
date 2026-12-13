import { useCallback, useEffect, useState } from 'react';
import CountUp from '../components/common/CountUp';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { supabase, errText } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import useIsAdmin from '../hooks/useIsAdmin';
import { timeAgo } from '../utils/format';
import Icon from '../components/common/Icon';
import { locale, t as tt, tc, useT } from '../i18n';
import { tn } from '../i18n/names';
import { serverText } from '../i18n/serverText';
import { blockUser } from '../services/authService';

const TABS = ['ozet', 'sikayet', 'kulup', 'geri', 'proje', 'kisi', 'giris'];

const fmt = (iso) => new Date(iso).toLocaleString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const TARGET_TABLE = { project: 'projects', comment: 'project_comments', event: 'events', announcement: 'announcements', post: 'posts', post_comment: 'post_comments' };
const targetLabel = (type) => (tt(`adm.target.${type}`) === `adm.target.${type}` ? type : tt(`adm.target.${type}`));

async function nameMap(ids) {
  const list = [...new Set(ids.filter(Boolean))];
  if (!list.length) return {};
  // ek-21 sonrası e-posta yalnız yönetici RPC'siyle okunur; yoksa eski yöntem
  const r = await supabase.rpc('fsm_admin_kisiler', { p_ids: list, p_limit: list.length });
  const data = r.error ? (await supabase.from('profiles').select('id,name').in('id', list)).data : r.data;
  return Object.fromEntries((data || []).map((p) => [p.id, p]));
}

function Stat({ label, value, hint }) {
  return (
    <div className="adm-stat card">
      <strong>{typeof value === 'number' ? <CountUp value={value} /> : (value ?? '–')}</strong>
      <span>{label}</span>
      {hint ? <small>{hint}</small> : null}
    </div>
  );
}

function Overview() {
  const { t } = useT();
  const [s, setS] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    supabase.rpc('admin_stats').then(({ data, error }) => (error ? setErr(errText(error, tt('adm.ov.failed'))) : setS(data)));
  }, []);
  if (err) return <p className="field__error">{err}</p>;
  if (!s) return <span className="spinner" />;
  const max = Math.max(1, ...s.signups.map((d) => d.n));
  return (
    <>
      <div className="adm-stats">
        <Stat label={t('adm.ov.users')} value={s.users} hint={t('adm.ov.usersHint', { s: s.students, r: s.club_reps })} />
        <Stat label={t('adm.ov.projects')} value={s.projects} />
        <Stat label={t('adm.ov.clubs')} value={s.clubs} hint={s.clubs_unverified ? t('adm.ov.clubsWaiting', { n: s.clubs_unverified }) : t('adm.ov.clubsAll')} />
        <Stat label={t('adm.ov.events')} value={s.events} />
        <Stat label={t('adm.ov.messages')} value={s.messages} />
        <Stat label={t('adm.ov.comments')} value={s.comments} />
        <Stat label={t('adm.ov.reports')} value={s.reports_open} />
        <Stat label={t('adm.ov.feedback')} value={s.feedback_pending} hint={t('adm.ov.total', { n: s.feedback })} />
        <Stat label={t('adm.ov.logins')} value={s.logins_7d} />
      </div>
      <div className="card adm-chart">
        <h3>{t('adm.ov.signups')}</h3>
        <div className="adm-chart__bars" role="img" aria-label={t('adm.ov.signupsAria')}>
          {s.signups.map((d) => (
            <div key={d.day} className="adm-chart__col" title={`${d.day}: ${d.n}`}>
              <span style={{ height: `${(d.n / max) * 100}%` }} />
              <small>{d.n}</small>
              <em>{String(d.day).slice(8, 10)}.{String(d.day).slice(5, 7)}</em>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function Reports() {
  const { t } = useT();
  const [rows, setRows] = useState(null);
  const [names, setNames] = useState({});
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('reports').select('*').order('created_at', { ascending: false }).limit(100);
    if (error) { setMsg(errText(error, tt('adm.rep.failed'))); setRows([]); return; }
    setRows(data || []);
    setNames(await nameMap((data || []).map((r) => r.reporter_id)));
  }, []);
  useEffect(() => { load(); }, [load]);

  const resolve = async (r) => {
    await supabase.from('reports').update({ resolved_at: new Date().toISOString() }).eq('id', r.id);
    load();
  };
  const removeTarget = async (r) => {
    const table = TARGET_TABLE[r.target_type];
    if (!table || !window.confirm(t('adm.rep.confirmRemove', { x: targetLabel(r.target_type) }))) return;
    const { error } = await supabase.from(table).delete().eq('id', r.target_id);
    if (error) { setMsg(errText(error, t('adm.common.deleteFailed'))); return; }
    await resolve(r);
  };
  const link = (r) => (r.target_type === 'project' ? `/proje/${r.target_id}` : r.target_type === 'user' ? `/profil/${r.target_id}` : r.target_type === 'post' ? `/gonderi/${r.target_id}` : null);

  if (!rows) return <span className="spinner" />;
  return (
    <div className="adm-list">
      {msg && <p className="field__error">{msg}</p>}
      {rows.length === 0 && <p className="muted">{t('adm.rep.empty')}</p>}
      {rows.map((r) => (
        <div key={r.id} className={`card adm-row ${r.resolved_at ? 'is-done' : ''}`}>
          <div>
            <strong>{targetLabel(r.target_type)}</strong>
            <span className="muted"> · {names[r.reporter_id]?.name || t('adm.common.user')} · {timeAgo(r.created_at)}</span>
            <p>{r.reason}</p>
            {link(r) && <Link to={link(r)} className="link-btn">{t('adm.rep.open')}</Link>}
          </div>
          <div className="adm-row__actions">
            {r.resolved_at ? <span className="muted">{t('adm.rep.resolved')}</span> : (
              <>
                <button type="button" className="btn btn--outline btn--sm" onClick={() => resolve(r)}>{t('adm.rep.markResolved')}</button>
                {TARGET_TABLE[r.target_type] && (
                  <button type="button" className="btn btn--outline btn--sm" onClick={() => removeTarget(r)}>{t('adm.rep.remove')}</button>
                )}
              </>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Kulüp temsilciliği başvuruları (ek-26): rol YALNIZCA burada, yönetici onayıyla verilir. */
function RepApplications() {
  const { t } = useT();
  const [rows, setRows] = useState(null);
  const [ready, setReady] = useState(true);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('fsm_temsilci_basvuru_listesi');
    if (error) { setReady(false); setRows([]); return; }
    setRows(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const decide = async (r, ok) => {
    let note = null;
    if (!ok) {
      note = window.prompt(t('adm.reps.rejectPrompt'), '');
      if (note === null) return;
    } else if (!window.confirm(t('adm.reps.confirmApprove', { ad: r.ad, kulup: r.kulup_adi }))) return;
    setBusy(r.id); setMsg('');
    const { error } = await supabase.rpc('fsm_temsilci_karar', { p_id: r.id, p_onay: ok, p_not: note });
    setBusy('');
    if (error) { setMsg(errText(error, t('adm.reps.failed'))); return; }
    setMsg(ok ? t('adm.reps.approved') : t('adm.reps.rejected'));
    load();
  };
  if (!rows) return <span className="spinner" />;
  if (!ready) return <p className="notice notice--warn"><Icon name="alert" size={15} /> <span>{t('adm.reps.needsSql')}</span></p>;
  const waiting = rows.filter((r) => r.durum === 'bekliyor');
  return (
    <section className="adm-reps" data-admin-reps>
      <h3 className="adm-sub">{t('adm.reps.title')} {waiting.length > 0 && <span className="tabs__count">{waiting.length}</span>}</h3>
      {msg && <p className="notice notice--info" role="status"><Icon name="info" size={15} /> <span>{msg}</span></p>}
      {rows.length === 0 && <p className="muted">{t('adm.reps.empty')}</p>}
      {rows.slice(0, 40).map((r) => (
        <div key={r.id} className={`card adm-row ${r.durum !== 'bekliyor' ? 'is-done' : ''}`}>
          <div>
            <Link to={`/profil/${r.user_id}`}><strong>{r.ad}</strong></Link>
            <span className="muted"> · {r.bolum || t('adm.reps.noDept')} · {timeAgo(r.created_at)}</span>
            <div className="adm-fb__tags">
              <span className="tag">{r.kulup_adi}</span>
              <span className={`tag ${r.durum === 'bekliyor' ? 'tag--event' : ''}`}>{t(`adm.reps.st.${r.durum}`)}</span>
            </div>
            {r.karar_notu && <small className="muted">{t('adm.reps.note')}: {r.karar_notu}</small>}
          </div>
          {r.durum === 'bekliyor' && (
            <div className="adm-row__actions">
              <button type="button" className="btn btn--primary btn--sm" disabled={busy === r.id} onClick={() => decide(r, true)}>{t('adm.reps.approve')}</button>
              <button type="button" className="btn btn--outline btn--sm" disabled={busy === r.id} onClick={() => decide(r, false)}>{t('adm.reps.reject')}</button>
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

function Clubs() {
  const { t } = useT();
  const [rows, setRows] = useState(null);
  const load = useCallback(async () => {
    const { data } = await supabase.from('clubs').select('id,name,category,verified,created_at,owner_id').order('verified').order('created_at', { ascending: false });
    setRows(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const toggle = async (c) => {
    const { error } = await supabase.from('clubs').update({ verified: !c.verified }).eq('id', c.id);
    if (error) window.alert(errText(error, t('adm.common.updateFailed'))); else load();
  };
  if (!rows) return <span className="spinner" />;
  return (
    <div className="adm-list">
      <RepApplications />
      <h3 className="adm-sub">{t('adm.clubs.title')}</h3>
      {rows.length === 0 && <p className="muted">{t('adm.clubs.empty')}</p>}
      {rows.map((c) => (
        <div key={c.id} className="card adm-row">
          <div>
            <Link to={`/kulup/${c.id}`}><strong>{c.name}</strong></Link>
            <span className="muted"> · {c.category || t('adm.clubs.noCategory')} · {timeAgo(c.created_at)}</span>
          </div>
          <button type="button" className={`btn btn--sm ${c.verified ? 'btn--outline' : 'btn--primary'}`} onClick={() => toggle(c)}>
            {c.verified ? t('adm.clubs.unverify') : t('adm.clubs.verify')}
          </button>
        </div>
      ))}
    </div>
  );
}

function FeedbackImages({ paths }) {
  const { t } = useT();
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    let alive = true;
    (async () => {
      if (!paths?.length) return;
      const { data } = await supabase.storage.from('feedback').createSignedUrls(paths, 3600);
      if (alive) setUrls((data || []).map((d) => d.signedUrl).filter(Boolean));
    })();
    return () => { alive = false; };
  }, [paths]);
  if (!paths?.length) return null;
  return (
    <div className="adm-fbimgs">
      {urls.length === 0 && <small className="muted">{t('adm.fb.imagesLoading')}</small>}
      {urls.map((u) => (
        <a key={u} href={u} target="_blank" rel="noreferrer noopener" aria-label={t('adm.fb.openImage')}><img src={u} alt={t('adm.fb.userImage')} loading="lazy" /></a>
      ))}
    </div>
  );
}

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
function downloadCsv(name, rows) {
  const blob = new Blob(['﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Sunucu fonksiyonunu (eposta-bildirim) yönetici oturumuyla çağırır. fn=false → fonksiyon yok (ör. vite dev). */
async function callMailFn(payload) {
  const { data: s } = await supabase.auth.getSession();
  const res = await fetch('/api/eposta-bildirim', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${s?.session?.access_token || ''}` }, body: JSON.stringify(payload) });
  const ctype = res.headers.get('content-type') || '';
  const j = ctype.includes('json') ? await res.json().catch(() => ({})) : {};
  return { res, j, fn: ctype.includes('json') && res.status !== 404 };
}

const METHOD_LABEL = { gmail: 'Gmail', smtp: 'SMTP', resend: 'Resend' };

/**
 * "E-posta durumu" kutusu (yalnız yönetici): hangi yöntem ayarlı (yalnız ayarlı/ayarsız — sır ASLA gösterilmez),
 * alıcı adres, son başarılı gönderim, gönderilemeyen sayısı ve GERÇEK test e-postası düğmesi.
 */
function MailStatus({ onChanged }) {
  const { t } = useT();
  const [st, setSt] = useState(null);        // null = yükleniyor, false = sunucuya ulaşılamadı
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState(null);
  const load = useCallback(async () => {
    try {
      const { res, j, fn } = await callMailFn({ tur: 'gb-durum' });
      setSt(fn && res.ok ? j : false);
    } catch { setSt(false); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const sendTest = async () => {
    if (testing) return;
    setTesting(true); setResult(null);
    try {
      const { res, j, fn } = await callMailFn({ tur: 'gb-test' });
      if (!fn) setResult({ ok: false, neden: t('adm.mail.noServer') });
      else if (!res.ok) setResult({ ok: false, neden: (j.mesaj && serverText(j.mesaj)) || t('adm.mail.testFailed') });
      else setResult(j);
    } catch {
      setResult({ ok: false, neden: t('adm.mail.noServer') });
    } finally {
      setTesting(false);
      load();
      onChanged?.();
    }
  };
  const methods = st?.yontemler || {};
  return (
    <section className="card adm-mail" data-admin-mail aria-labelledby="adm-mail-h">
      <div className="adm-mail__head">
        <h3 id="adm-mail-h"><Icon name="mail" size={18} /> {t('adm.mail.title')}</h3>
        <button type="button" className="btn btn--primary btn--sm" onClick={sendTest} disabled={testing || st === false} data-admin-mail-test>
          <Icon name="send" size={15} /> {testing ? t('adm.mail.testing') : t('adm.mail.test')}
        </button>
      </div>
      {st === null && <span className="spinner" />}
      {st === false && <p className="notice notice--warn"><Icon name="alert" size={15} /> <span>{t('adm.mail.noServer')}</span></p>}
      {st && (
        <dl className="adm-mail__grid">
          <div>
            <dt>{t('adm.mail.method')}</dt>
            <dd className="adm-mail__methods">
              {['gmail', 'smtp', 'resend'].map((m) => (
                <span key={m} className={`adm-mail__pill ${methods[m] ? 'is-on' : ''}`}>
                  <Icon name={methods[m] ? 'check' : 'x'} size={13} /> {METHOD_LABEL[m]} · {methods[m] ? t('adm.mail.set') : t('adm.mail.unset')}
                </span>
              ))}
            </dd>
          </div>
          <div>
            <dt>{t('adm.mail.recipient')}</dt>
            <dd><b dir="ltr">{st.alici}</b>{st.alici_varsayilan && <small className="muted"> · {t('adm.mail.defaultRecipient')}</small>}</dd>
          </div>
          <div>
            <dt>{t('adm.mail.lastOk')}</dt>
            <dd>{st.son_basari ? <>{fmt(st.son_basari.created_at)}{st.son_basari.yontem ? ` · ${METHOD_LABEL[st.son_basari.yontem] || st.son_basari.yontem}` : ''}{st.son_basari.yaklasik ? ` (${t('adm.mail.approx')})` : ''}</> : <span className="muted">{t('adm.mail.never')}</span>}</dd>
          </div>
          <div>
            <dt>{t('adm.mail.failedCount')}</dt>
            <dd><b className={st.gonderilemeyen ? 'adm-mail__bad' : ''}>{st.gonderilemeyen}</b>{st.bekleyen ? <span className="muted"> · {t('adm.mail.pendingCount', { n: st.bekleyen })}</span> : null}</dd>
          </div>
        </dl>
      )}
      {st && !st.posta && <p className="notice notice--warn"><Icon name="alert" size={15} /> <span>{t('adm.mail.notConfigured')}</span></p>}
      {st?.son_hata && !result && (
        <p className="notice notice--warn adm-mail__lasterr"><Icon name="alert" size={15} /> <span><b>{t('adm.mail.lastError')} ({fmt(st.son_hata.created_at)}):</b> {st.son_hata.neden}</span></p>
      )}
      {result && (
        <div className={`notice ${result.ok ? 'notice--success' : 'notice--warn'} adm-mail__result`} role="status" data-admin-mail-result={result.ok ? 'ok' : 'hata'}>
          <Icon name={result.ok ? 'check' : 'alert'} size={15} />
          <span>
            {result.ok
              ? t('adm.mail.testOk', { to: result.alici, yontem: METHOD_LABEL[result.yontem] || result.yontem, sn: ((result.sure_ms || 0) / 1000).toFixed(1) })
              : <><b>{t('adm.mail.testFailed')}</b> {result.neden}</>}
            {!result.ok && result.denemeler?.length > 1 && (
              <ul className="adm-mail__tries">{result.denemeler.map((d, i) => <li key={i}><b>{METHOD_LABEL[d.yontem] || d.yontem}:</b> {d.neden}</li>)}</ul>
            )}
          </span>
        </div>
      )}
      <details className="adm-mail__help">
        <summary>{t('adm.mail.howTo')}</summary>
        <ol>
          <li>{t('adm.mail.step1')}</li>
          <li>{t('adm.mail.step2')}</li>
          <li>{t('adm.mail.step3')}</li>
          <li>{t('adm.mail.step4')}</li>
          <li>{t('adm.mail.step5')}</li>
        </ol>
      </details>
    </section>
  );
}

/**
 * Geri bildirimler (ek-25) yalnızca yöneticiye görünür. Anonim kayıtlarda kimlik bilgisi YOKTUR (veritabanında da tutulmaz).
 * Filtre, arama, durum, yanıt (adını paylaşıp yanıt isteyene uygulama içi bildirim), CSV dışa aktarma, e-postayı yeniden deneme,
 * E-posta durumu + test e-postası.
 */
function Feedback() {
  const { t } = useT();
  const [rows, setRows] = useState(null);
  const [legacy, setLegacy] = useState(null);
  const [names, setNames] = useState({});
  const [msg, setMsg] = useState('');
  const [v2, setV2] = useState(true);
  const [f, setF] = useState({ q: '', kategori: '', puan: '', durum: '' });
  const [reply, setReply] = useState({});
  const [busyId, setBusyId] = useState('');
  const [mailKey, setMailKey] = useState(0);
  const load = useCallback(async () => {
    const r = await supabase.from('fsm_geri_bildirim').select('*').order('created_at', { ascending: false }).limit(500);
    if (r.error) { setV2(false); setRows([]); } else setRows(r.data || []);
    const { data, error } = await supabase.from('site_feedback').select('*').order('created_at', { ascending: false }).limit(100);
    if (error && r.error) setMsg(errText(error, tt('adm.fb.failed')));
    setLegacy(data || []);
    setNames(await nameMap((data || []).map((x) => x.user_id)));
  }, []);
  useEffect(() => { load(); }, [load]);

  const setDurum = async (r, durum) => {
    const { error } = await supabase.from('fsm_geri_bildirim').update({ durum }).eq('id', r.id);
    if (error) { setMsg(errText(error)); return; }
    setRows((l) => l.map((x) => (x.id === r.id ? { ...x, durum } : x)));
  };
  const sendReply = async (r) => {
    const text = (reply[r.id] || '').trim();
    if (!text) return;
    setBusyId(r.id);
    const { data, error } = await supabase.rpc('fsm_gb_yanitla', { p_id: r.id, p_yanit: text });
    setBusyId('');
    if (error) { setMsg(errText(error, t('adm.fb.replyFailed'))); return; }
    setMsg(data?.bildirildi ? t('adm.fb.replySent') : t('adm.fb.replySaved'));
    setReply((x) => ({ ...x, [r.id]: '' }));
    load();
  };
  const del = async (r) => {
    if (!window.confirm(t('adm.fb.confirmDelete'))) return;
    if (r.gorseller?.length) await supabase.storage.from('feedback').remove(r.gorseller);
    const { error } = await supabase.from('fsm_geri_bildirim').delete().eq('id', r.id);
    if (error) setMsg(errText(error)); else setRows((l) => l.filter((x) => x.id !== r.id));
  };
  const [retrying, setRetrying] = useState('');
  const retryMail = async (id) => {
    if (retrying) return;
    setRetrying(id || 'hepsi');
    try {
      const { res, j, fn } = await callMailFn(id ? { tur: 'gb-yeniden', id } : { tur: 'gb-yeniden' });
      if (!fn) { setMsg(t('adm.mail.noServer')); return; }
      if (!res.ok) { setMsg((j.mesaj && serverText(j.mesaj)) || t('adm.fb.retryFailed')); return; }
      const key = { gonderildi: id ? 'adm.fb.retry.oneSent' : 'adm.fb.retry.allSent', yok: 'adm.fb.retry.none', ayarsiz: 'adm.fb.retry.unset', bekliyor: 'adm.fb.retry.wait', hata: 'adm.fb.retry.error' }[j.eposta] || 'adm.fb.retry.ok';
      setMsg(`${t(key)}${j.neden && j.eposta !== 'gonderildi' ? ` — ${j.neden}` : ''}`);
      load();
      setMailKey((k) => k + 1);
    } catch { setMsg(t('adm.mail.noServer')); } finally { setRetrying(''); }
  };
  const catLabel = (k) => t(`adm.fb.cat.${k}`);
  const exportCsv = (onlyResearch) => {
    const list = (rows || []).filter((r) => !onlyResearch || r.arastirma_izni);
    // i18n-yok: CSV sütun başlıkları (dışa aktarım, Türkçe sabit)
    const head = onlyResearch ? ['tarih', 'kategori', 'puan', 'mesaj'] : ['tarih', 'kategori', 'puan', 'mesaj', 'ad', 'bölüm', 'durum', 'araştırma izni', 'yanıt'];
    const body = list.map((r) => (onlyResearch
      ? [r.created_at.slice(0, 10), catLabel(r.kategori), r.puan, r.mesaj || '']
      : [fmt(r.created_at), catLabel(r.kategori), r.puan, r.mesaj || '', r.adimi_paylas ? r.ad : t('adm.fb.anonymous'), r.adimi_paylas ? r.bolum || '' : '', t(`adm.fb.st.${r.durum}`), r.arastirma_izni ? t('common.yes') : t('common.no'), r.yanit || '']));
    downloadCsv(onlyResearch ? `geri-bildirim-arastirma-anonim-${new Date().toISOString().slice(0, 10)}.csv` : `geri-bildirim-${new Date().toISOString().slice(0, 10)}.csv`, [head, ...body]);
  };

  if (!rows || !legacy) return <span className="spinner" />;
  const term = f.q.trim().toLocaleLowerCase(locale());
  const shown = rows.filter((r) => (!f.kategori || r.kategori === f.kategori) && (!f.puan || String(r.puan) === f.puan) && (!f.durum || r.durum === f.durum)
    && (!term || `${r.mesaj || ''} ${r.ad || ''} ${r.bolum || ''}`.toLocaleLowerCase(locale()).includes(term)));
  const avg = rows.length ? (rows.reduce((s, r) => s + r.puan, 0) / rows.length).toLocaleString(locale(), { maximumFractionDigits: 1, minimumFractionDigits: 1 }) : '–';
  const pendingMail = rows.filter((r) => r.eposta_durum === 'bekliyor' || r.eposta_durum === 'gonderilemedi').length;
  const failedMail = rows.filter((r) => r.eposta_durum === 'gonderilemedi').length;
  return (
    <div className="adm-list adm-fb">
      {msg && <p className="notice notice--info" role="status"><Icon name="info" size={15} /> <span>{msg}</span></p>}
      {!v2 && <p className="notice notice--warn"><Icon name="alert" size={15} /> <span>{t('adm.fb.needsSql')}</span></p>}
      {v2 && <MailStatus key={mailKey} onChanged={load} />}
      {v2 && (
        <>
          {failedMail > 0 && (
            <div className="notice notice--warn adm-fb__failed" role="status" data-admin-fb-failed>
              <Icon name="mail" size={15} />
              <span>{tc('adm.fb.failedBanner', failedMail)}</span>
              <button type="button" className="btn btn--primary btn--sm" disabled={Boolean(retrying)} onClick={() => retryMail()}>{retrying === 'hepsi' ? t('adm.fb.retrying') : t('adm.fb.retryAll')}</button>
            </div>
          )}
          <p className="muted">{t('adm.fb.summary', { n: rows.length, avg, yeni: rows.filter((r) => r.durum === 'yeni').length, ar: rows.filter((r) => r.arastirma_izni).length })}</p>
          <div className="adm-fb__bar">
            <input className="ds-input" type="search" placeholder={t('adm.fb.searchPh')} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} aria-label={t('adm.fb.searchAria')} />
            <select className="ds-input" value={f.kategori} onChange={(e) => setF({ ...f, kategori: e.target.value })} aria-label={t('adm.fb.category')}><option value="">{t('adm.fb.allCats')}</option>{['oneri', 'hata', 'tesekkur', 'diger'].map((k) => <option key={k} value={k}>{catLabel(k)}</option>)}</select>
            <select className="ds-input" value={f.puan} onChange={(e) => setF({ ...f, puan: e.target.value })} aria-label={t('adm.fb.rating')}><option value="">{t('adm.fb.allRatings')}</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}</select>
            <select className="ds-input" value={f.durum} onChange={(e) => setF({ ...f, durum: e.target.value })} aria-label={t('adm.fb.status')}><option value="">{t('adm.fb.allStatuses')}</option>{['yeni', 'okundu', 'cozuldu'].map((k) => <option key={k} value={k}>{t(`adm.fb.st.${k}`)}</option>)}</select>
          </div>
          <div className="adm-fb__actions">
            <button type="button" className="btn btn--outline btn--sm" onClick={() => exportCsv(false)}><Icon name="download" size={15} /> {t('adm.fb.csvAll')}</button>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => exportCsv(true)}><Icon name="download" size={15} /> {t('adm.fb.csvResearch')}</button>
            <button type="button" className="btn btn--outline btn--sm" disabled={Boolean(retrying)} onClick={() => retryMail()}><Icon name="mail" size={15} /> {t('adm.fb.retryMail')}{pendingMail ? ` (${pendingMail})` : ''}</button>
          </div>
          {shown.length === 0 && <p className="muted">{t('adm.fb.noMatch')}</p>}
          {shown.map((r) => (
            <div key={r.id} className={`card adm-row ${r.durum === 'cozuldu' ? 'is-done' : ''}`} data-admin-fb={r.id}>
              <div className="adm-fb__body">
                <strong>{'★'.repeat(r.puan)}{'☆'.repeat(5 - r.puan)}</strong>
                <span className="muted"> · {catLabel(r.kategori)} · {fmt(r.created_at)} · {r.adimi_paylas ? <>{r.ad}{r.bolum ? ` (${r.bolum.split(' · ').map((x) => tn(x)).join(' · ')})` : ''}{r.yanit_istiyor ? ` · ${t('adm.fb.wantsReply')}` : ''}</> : t('adm.fb.anonymous')}</span>
                <div className="adm-fb__tags">
                  <span className={`tag ${r.durum === 'yeni' ? 'tag--event' : ''}`}>{t(`adm.fb.st.${r.durum}`)}</span>
                  <span className={`tag ${r.eposta_durum === 'gonderilemedi' ? 'tag--danger' : ''}`}>{t(`adm.fb.mail.${r.eposta_durum}`)}</span>
                  {r.arastirma_izni && <span className="tag tag--question">{t('adm.fb.researchTag')}</span>}
                </div>
                {r.mesaj && <p className="adm-fb__msg">{r.mesaj}</p>}
                <FeedbackImages paths={r.gorseller} />
                {r.yanit && <p className="adm-fb__reply"><b>{t('adm.fb.yourReply')}:</b> {r.yanit}</p>}
                <div className="adm-fb__replybox">
                  <textarea className="ds-input" rows={2} maxLength={1500} placeholder={r.adimi_paylas && r.yanit_istiyor ? t('adm.fb.replyPh') : t('adm.fb.notePh')} value={reply[r.id] || ''} onChange={(e) => setReply((x) => ({ ...x, [r.id]: e.target.value }))} aria-label={t('adm.fb.replyAria')} />
                  <button type="button" className="btn btn--primary btn--sm" disabled={busyId === r.id || !(reply[r.id] || '').trim()} onClick={() => sendReply(r)}><Icon name="reply" size={15} /> {t('adm.fb.reply')}</button>
                </div>
              </div>
              <div className="adm-row__actions">
                {r.durum !== 'okundu' && <button type="button" className="btn btn--outline btn--sm" onClick={() => setDurum(r, 'okundu')}>{t('adm.fb.st.okundu')}</button>}
                {r.durum !== 'cozuldu' && <button type="button" className="btn btn--outline btn--sm" onClick={() => setDurum(r, 'cozuldu')}>{t('adm.fb.st.cozuldu')}</button>}
                {r.durum !== 'yeni' && <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDurum(r, 'yeni')}>{t('adm.fb.markNew')}</button>}
                {r.eposta_durum === 'gonderilemedi' && <button type="button" className="btn btn--outline btn--sm" disabled={Boolean(retrying)} onClick={() => retryMail(r.id)}><Icon name="mail" size={14} /> {retrying === r.id ? t('adm.fb.sending') : t('adm.fb.resend')}</button>}
                <button type="button" className="btn btn--outline btn--sm" onClick={() => del(r)}>{t('common.delete')}</button>
              </div>
            </div>
          ))}
        </>
      )}
      {legacy.length > 0 && (
        <details className="adm-fb__legacy" open={!v2}>
          <summary>{t('adm.fb.legacy', { n: legacy.length })}</summary>
          {legacy.map((r) => (
            <div key={r.id} className="card adm-row is-done">
              <div>
                <strong>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</strong>
                <span className="muted"> · {names[r.user_id]?.name || t('adm.common.user')} · {r.category} · {timeAgo(r.created_at)}</span>
                {r.message && <p>{r.message}</p>}
                <FeedbackImages paths={r.image_paths} />
              </div>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}

function Projects() {
  const { t } = useT();
  const [rows, setRows] = useState(null);
  const load = useCallback(async () => {
    const { data } = await supabase.from('projects').select('id,title,status,featured,like_count,created_at').order('created_at', { ascending: false }).limit(60);
    setRows(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);
  const feature = async (p) => {
    // Aynı anda yalnızca bir proje öne çıkarılır
    if (!p.featured) await supabase.from('projects').update({ featured: false }).eq('featured', true);
    const { error } = await supabase.from('projects').update({ featured: !p.featured }).eq('id', p.id);
    if (error) window.alert(errText(error, t('adm.common.updateFailed')));
    load();
  };
  const del = async (p) => {
    if (!window.confirm(t('adm.proj.confirmDelete', { x: p.title }))) return;
    const { error } = await supabase.from('projects').delete().eq('id', p.id);
    if (error) window.alert(errText(error, t('adm.common.deleteFailed'))); else load();
  };
  if (!rows) return <span className="spinner" />;
  return (
    <div className="adm-list">
      <p className="muted">{t('adm.proj.hint')}</p>
      {rows.map((p) => (
        <div key={p.id} className="card adm-row">
          <div>
            <Link to={`/proje/${p.id}`}><strong>{p.title}</strong></Link>
            <span className="muted"> · {tn(p.status)} · {t('adm.proj.likes', { n: p.like_count })} · {timeAgo(p.created_at)}</span>
          </div>
          <div className="adm-row__actions">
            <button type="button" className="btn btn--outline btn--sm" onClick={() => feature(p)}>{p.featured ? t('adm.proj.unfeature') : t('adm.proj.feature')}</button>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => del(p)}>{t('common.delete')}</button>
          </div>
        </div>
      ))}
    </div>
  );
}

function People() {
  const { t } = useT();
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [blocked, setBlocked] = useState({});
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    supabase.rpc('fsm_admin_kisiler', { p_ids: null, p_limit: 300 }).then(async (r) => {
      if (!r.error) { setRows(r.data || []); return; }
      const { data } = await supabase.from('profiles').select('id,name,role,department,year,created_at').order('created_at', { ascending: false }).limit(300);
      setRows(data || []);
    });
    supabase.from('fsm_engelli').select('user_id').then(({ data }) => {
      setBlocked(Object.fromEntries((data || []).map((x) => [x.user_id, true])));
    });
  }, []);
  const toggleBlock = async (p) => {
    const on = !blocked[p.id];
    if (!window.confirm(t(on ? 'adm.people.blockConfirm' : 'adm.people.unblockConfirm', { ad: p.name }))) return;
    let reason = '';
    if (on) { reason = window.prompt(t('adm.people.blockReason'), '') ?? ''; }
    setBusy(p.id); setMsg('');
    try {
      const { data } = await supabase.auth.getSession();
      await blockUser({ userId: p.id, block: on, reason, accessToken: data.session?.access_token });
      setBlocked((b) => ({ ...b, [p.id]: on }));
      setMsg(t(on ? 'adm.people.blocked' : 'adm.people.unblocked', { ad: p.name }));
    } catch (e) {
      setMsg(e.message || t('adm.people.blockFail'));
    }
    setBusy('');
  };
  if (!rows) return <span className="spinner" />;
  const term = q.trim().toLocaleLowerCase(locale());
  const list = term ? rows.filter((p) => `${p.name} ${p.email} ${p.department}`.toLocaleLowerCase(locale()).includes(term)) : rows;
  return (
    <div className="adm-list">
      <input className="adm-search" placeholder={t('adm.people.searchPh')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('adm.people.searchAria')} />
      <p className="muted">{t('adm.people.count', { n: list.length })}</p>
      {msg && <p className="notice notice--info" role="status"><Icon name="info" size={15} /> <span>{msg}</span></p>}
      {list.map((p) => (
        <div key={p.id} className="card adm-row">
          <div>
            <Link to={`/profil/${p.id}`}><strong>{p.name}</strong></Link>
            {blocked[p.id] && <span className="tag tag--danger"> {t('adm.people.blockedTag')}</span>}
            {p.email && <span className="muted"> · {p.email}</span>}
            <p className="muted">{[p.role === 'club_rep' ? t('role.club_rep') : t('role.student'), tn(p.department), tn(p.year)].filter(Boolean).join(' · ')} · {t('adm.people.joined')}: {fmt(p.created_at)}</p>
          </div>
          {p.id !== user?.id && (
            <button type="button" className={`btn btn--sm ${blocked[p.id] ? 'btn--outline' : 'btn--danger'}`} disabled={busy === p.id} onClick={() => toggleBlock(p)}>
              {t(blocked[p.id] ? 'adm.people.unblock' : 'adm.people.block')}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}

function Logins() {
  const { t } = useT();
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    supabase.from('giris_kayitlari').select('*').order('created_at', { ascending: false }).limit(200)
      .then(({ data, error }) => { if (error) setErr(errText(error, tt('adm.logins.failed'))); setRows(data || []); });
  }, []);
  if (!rows) return <span className="spinner" />;
  return (
    <div className="adm-list">
      {err && <p className="field__error">{err}</p>}
      <p className="muted">{t('adm.logins.hint')}</p>
      <div className="card adm-table">
        <table>
          <thead><tr><th>{t('adm.logins.date')}</th><th>{t('adm.logins.email')}</th><th>{t('adm.logins.device')}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}><td>{fmt(r.created_at)}</td><td>{r.email}</td><td>{(r.user_agent || '').slice(0, 60)}</td></tr>
            ))}
            {rows.length === 0 && <tr><td colSpan="3" className="muted">{t('adm.logins.empty')}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const VIEWS = { ozet: Overview, sikayet: Reports, kulup: Clubs, geri: Feedback, proje: Projects, kisi: People, giris: Logins };

export default function AdminPage() {
  const { user } = useAuth();
  const { t } = useT();
  const { isAdmin, ready } = useIsAdmin(user?.id);
  const [params] = useSearchParams();
  const [tab, setTab] = useState(VIEWS[params.get('sekme')] ? params.get('sekme') : 'ozet');
  useEffect(() => { document.title = `${t('adm.title')} · ${t('brand.name')}`; }, [t]);
  if (!ready) return <div className="boot-loader boot-loader--inline"><span className="spinner spinner--lg" /></div>;
  if (!isAdmin) return <Navigate to="/" replace />;
  const View = VIEWS[tab];
  return (
    <div className="admin">
      <header className="page-head">
        <h1><Icon name="shield" size={26} /> {t('adm.title')}</h1>
        <p className="muted">{t('adm.subtitle')}</p>
      </header>
      <div className="adm-tabs" role="tablist">
        {TABS.map((id) => (
          <button key={id} type="button" role="tab" data-admin-tab={id} aria-selected={tab === id} className={`chip ${tab === id ? 'chip--active' : ''}`} onClick={() => setTab(id)}>
            {t(`adm.tab.${id}`)}
          </button>
        ))}
      </div>
      <View />
    </div>
  );
}
