import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import PageArt from '../components/common/SchoolArt';
import Icon from '../components/common/Icon';
import { errText, supabase } from '../lib/supabase';
import { resizeImage } from '../utils/images';
import { isInappropriate } from '../utils/contentFilter';
import { useAuth } from '../context/AuthContext';
import useIsAdmin from '../hooks/useIsAdmin';
import { locale, useT } from '../i18n';

const CATEGORIES = ['oneri', 'hata', 'tesekkur', 'diger'];
const MAX_IMAGES = 3;
const MAX_TEXT = 2000;

function Stars({ value, onChange, t }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="stars" role="radiogroup" aria-label={t('fb.rating')}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" className={`stars__btn ${n <= shown ? 'is-on' : ''}`} style={{ fontSize: 30 }}
          onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)} onClick={() => onChange(n)}
          role="radio" aria-checked={value === n} aria-label={t('fb.starN', { n })}>★</button>
      ))}
    </div>
  );
}

const toBase64 = (blob) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });

/**
 * Geri bildirim (ek-25). "Adımı paylaş" varsayılan AÇIK (ad + bölüm/sınıf yöneticiye ve e-postaya gider); kapatılırsa ANONİM:
 * kimlik hiçbir yerde kaydedilmez. Gönderim sunucu üzerinden (eposta-bildirim): ÖNCE veritabanı kaydı, sonra infsmvu@gmail.com'a e-posta.
 * "Gönderildi" yalnızca kayıt başarılıysa çıkar; e-posta gitmese bile öğrenciye hata gösterilmez (kayıt güvende, yönetici panelde görür).
 */
export default function FeedbackPage() {
  const { user } = useAuth();
  const { isAdmin } = useIsAdmin(user?.id);
  const { t, lang } = useT();
  const [params] = useSearchParams();
  const fileRef = useRef(null);
  const [rating, setRating] = useState(0);
  const [category, setCategory] = useState('oneri');
  const [message, setMessage] = useState('');
  const [images, setImages] = useState([]);
  const [shareName, setShareName] = useState(true); // varsayılan AÇIK: yönetici kimin yazdığını görür; kapatılırsa tamamen anonim
  const [wantReply, setWantReply] = useState(false);
  const [research, setResearch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false); // gönderim başarısız: yazı silinmez, "Tekrar dene"
  const [done, setDone] = useState(null);
  const [mine, setMine] = useState(null);
  const [v2, setV2] = useState(true);

  const loadMine = async () => {
    const { data, error: e } = await supabase.from('fsm_geri_bildirim').select('id,created_at,kategori,puan,mesaj,durum,yanit,yanit_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20);
    if (e) { setV2(!/fsm_geri_bildirim|schema cache|does not exist/i.test(e.message)); setMine([]); return; }
    setMine(data || []);
  };
  useEffect(() => { loadMine(); document.title = `${t('nav.feedback')} · FSMVÜ Sosyal Ağ`; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!shareName) setWantReply(false); }, [shareName]);

  const addFiles = (list) => {
    const incoming = [...(list || [])];
    if (!incoming.length) return;
    const room = MAX_IMAGES - images.length;
    if (room <= 0) { setError(t('fb.maxImages', { n: MAX_IMAGES })); return; }
    const next = [];
    for (const f of incoming.slice(0, room)) {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) { setError(t('fb.imageType')); continue; }
      if (f.size > 15 * 1024 * 1024) { setError(t('fb.imageSize')); continue; }
      next.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, file: f, url: URL.createObjectURL(f) });
    }
    if (incoming.length > room) setError(t('fb.maxImages', { n: MAX_IMAGES }));
    setImages((cur) => [...cur, ...next]);
  };
  const removeImage = (id) => setImages((cur) => { cur.filter((i) => i.id === id).forEach((i) => URL.revokeObjectURL(i.url)); return cur.filter((i) => i.id !== id); });
  const reset = () => { images.forEach((i) => URL.revokeObjectURL(i.url)); setRating(0); setMessage(''); setImages([]); setCategory('oneri'); setError(''); };

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setFailed(false);
    if (!rating) { setError(t('fb.needRating')); return; }
    const text = message.trim();
    if (text && text.length < 3) { setError(t('fb.tooShort')); return; }
    if (isInappropriate(text)) { setError(t('fb.inappropriate')); return; }
    setBusy(true); setError(''); setFailed(false);
    try {
      const blobs = [];
      for (const img of images) blobs.push(await resizeImage(img.file, { maxSide: 1280, quality: 0.8 }));
      const body = { tur: 'geri-bildirim', kategori: category, puan: rating, mesaj: text || null, adimi_paylas: shareName, yanit_istiyor: shareName && wantReply, arastirma_izni: research,
        gorseller: await Promise.all(blobs.map(async (b) => ({ tip: 'image/jpeg', veri: await toBase64(b) }))) };
      const { data: s } = await supabase.auth.getSession();
      let res = null;
      try {
        res = await fetch('/api/eposta-bildirim', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${s?.session?.access_token || ''}` }, body: JSON.stringify(body) });
      } catch { res = null; }
      const ctype = res?.headers.get('content-type') || '';
      if (res && ctype.includes('json') && res.status !== 404 && res.status !== 503) {
        const j = await res.json().catch(() => ({}));
        if (!res.ok) {
          // Sunucu metni Türkçe; diğer dillerde hata koduna göre çevrilmiş mesaj gösterilir
          const coded = j.kod && t(`fb.err.${j.kod}`) !== `fb.err.${j.kod}` ? t(`fb.err.${j.kod}`) : '';
          throw new Error((lang === 'tr' ? j.mesaj : coded) || coded || t('fb.failed'));
        }
        setDone({ eposta: j.eposta });
      } else {
        // Sunucu fonksiyonu yoksa (ör. yerel geliştirme): doğrudan veritabanı yolu
        if (!shareName && blobs.length) throw new Error(t('fb.anonImagesUnavailable'));
        const paths = [];
        for (const b of blobs) {
          const path = `${user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
          const { error: upErr } = await supabase.storage.from('feedback').upload(path, b, { contentType: 'image/jpeg' });
          if (upErr) throw new Error(errText(upErr, t('fb.imageFailed')));
          paths.push(path);
        }
        const { error: err } = await supabase.rpc('fsm_gb_gonder', { p_kategori: category, p_puan: rating, p_mesaj: text || null, p_adimi_paylas: shareName, p_yanit_istiyor: shareName && wantReply, p_arastirma: research, p_gorseller: paths });
        if (err) {
          if (paths.length) await supabase.storage.from('feedback').remove(paths);
          throw new Error(errText(err, t('fb.failed')));
        }
        setDone({ eposta: 'yerel' });
      }
      reset();
      loadMine();
    } catch (err) {
      setError(err.message || t('fb.failed'));
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  const highlight = params.get('yanit');
  const fmt = (iso) => new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <div className="clubs-page fb-page">
      <section className="card clubs-hero">
        <span className="events-hero__tag"><Icon name="heart" size={16} /> {t('nav.feedback')}</span>
        <h1>{t('fb.title')}</h1>
        <p>{t('fb.subtitle')}</p>
        {isAdmin && <Link to="/yonetim?sekme=geri" className="btn btn--primary btn--sm fb-admin-link"><Icon name="shield" size={16} /> {t('fb.goAdmin')}</Link>}
        <PageArt kind="feedback" tone="dark" motto={t('fb.motto')} />
      </section>

      <section className="card fb-card fb-single">
        <p className="fb-privacy"><Icon name="lock" size={15} /> {t('fb.privacy')}</p>
        {!v2 && <p className="notice notice--warn"><Icon name="alert" size={16} /> <span>{t('fb.needsUpdate')}</span></p>}
        {done ? (
          <div className="fb-done" role="status">
            <strong>{t('fb.thanks')} 🎉</strong>
            <p>{t('fb.delivered')}</p>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => setDone(null)}>{t('fb.another')}</button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate>
            <div className="fb-stars">
              <Stars value={rating} onChange={(n) => { setRating(n); setError(''); }} t={t} />
              <span className="fb-stars__label">{rating ? t(`fb.r${rating}`) : t('fb.giveRating')}</span>
            </div>
            <div className="fb-cats" role="radiogroup" aria-label={t('fb.category')}>
              {CATEGORIES.map((c) => (
                <button key={c} type="button" role="radio" aria-checked={category === c} className={`chip ${category === c ? 'chip--active' : ''}`} onClick={() => setCategory(c)}>{t(`fb.cat.${c}`)}</button>
              ))}
            </div>
            <label className="sr-only" htmlFor="fb-msg">{t('fb.message')}</label>
            <textarea id="fb-msg" className="field__control" rows={5} maxLength={MAX_TEXT} placeholder={t('fb.placeholder')} value={message} onChange={(e) => { setMessage(e.target.value); setError(''); }} />
            <small className="fb-muted fb-count">{message.length} / {MAX_TEXT}</small>

            <div className="fb-attach">
              <div className="fb-attach__head">
                <strong>{t('fb.addImage')} <small>({t('fb.optionalMax', { n: MAX_IMAGES })})</small></strong>
                <button type="button" className="btn btn--outline btn--sm" onClick={() => fileRef.current?.click()} disabled={busy || images.length >= MAX_IMAGES}>
                  <Icon name="image" size={15} /> {t('fb.pickImage')}
                </button>
              </div>
              {images.length > 0 && (
                <ul className="fb-attach__list">
                  {images.map((i) => (
                    <li key={i.id}>
                      <img src={i.url} alt={t('fb.imagePreview')} />
                      <button type="button" className="fb-attach__x" onClick={() => removeImage(i.id)} aria-label={t('fb.removeImage')} disabled={busy}><Icon name="x" size={14} /></button>
                    </li>
                  ))}
                </ul>
              )}
              <small className="fb-muted">{t('fb.imageHint')}</small>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
            </div>

            <fieldset className="fb-opts">
              <legend className="sr-only">{t('fb.privacyOptions')}</legend>
              <label className="fb-opt">
                <input type="checkbox" role="switch" checked={shareName} onChange={(e) => setShareName(e.target.checked)} />
                <span><strong>{t('fb.shareName')}</strong><small>{shareName ? t('fb.shareNameOn', { ad: user?.name || '' }) : t('fb.shareNameOff')}</small></span>
              </label>
              <label className={`fb-opt ${!shareName ? 'is-disabled' : ''}`}>
                <input type="checkbox" role="switch" checked={wantReply} disabled={!shareName} onChange={(e) => setWantReply(e.target.checked)} />
                <span><strong>{t('fb.wantReply')}</strong><small>{shareName ? t('fb.wantReplyText') : t('fb.wantReplyNeedsName')}</small></span>
              </label>
              <label className="fb-opt">
                <input type="checkbox" checked={research} onChange={(e) => setResearch(e.target.checked)} />
                <span><strong>{t('fb.research')}</strong><small>{t('fb.researchText')} <Link to="/kvkk">{t('fb.kvkkLink')}</Link></small></span>
              </label>
            </fieldset>

            {error && (
              <div className="fb-error" role="alert">
                <p className="field__error">{error}</p>
                {failed && <button type="submit" className="btn btn--outline btn--sm" disabled={busy}><Icon name="refresh" size={14} /> {t('fb.retry')}</button>}
              </div>
            )}
            <button type="submit" className="btn btn--primary fb-submit" disabled={busy}>
              <Icon name="send" size={16} /> {busy ? t('fb.sending') : t('fb.send')}
            </button>
          </form>
        )}
      </section>

      {mine && mine.length > 0 && (
        <section className="card fb-card">
          <h2>{t('fb.mine')}</h2>
          <ul className="fb-mine">
            {mine.map((m) => (
              <li key={m.id} className={highlight === m.id ? 'is-hl' : ''}>
                <span className="fb-mine__head"><b>{'★'.repeat(m.puan)}{'☆'.repeat(5 - m.puan)}</b> <small className="fb-muted">{t(`fb.cat.${m.kategori}`)} · {fmt(m.created_at)} · {t(`fb.status.${m.durum}`)}</small></span>
                {m.mesaj && <p>{m.mesaj}</p>}
                {m.yanit ? <p className="fb-reply"><Icon name="reply" size={14} /> <span><b>{t('fb.adminReply')}:</b> {m.yanit}</span></p> : <small className="fb-muted">{t('fb.noReplyYet')}</small>}
              </li>
            ))}
          </ul>
          <p className="fb-muted">{t('fb.mineNote')}</p>
        </section>
      )}
    </div>
  );
}
