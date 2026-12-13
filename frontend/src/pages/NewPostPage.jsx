import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { withBusy } from '../utils/busy';
import { t as tt, tc, useT } from '../i18n';
import { toast } from '../utils/toast';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePosts } from '../context/PostsContext';
import { useSocial } from '../context/SocialContext';
import { inappropriateMsg, isInappropriate } from '../utils/contentFilter';
import {
  MAX_POST_IMAGES, MAX_VIDEO_MB, MAX_VIDEO_SECONDS, checkPostImage, checkPostVideo, readImageSize,
} from '../utils/postMedia';
import { CAMPUS_SLIDES } from '../config/campusMedia';
import { celebrate } from '../utils/celebrate';
import Avatar from '../components/common/Avatar';
import Icon from '../components/common/Icon';
import ProjectImage from '../components/common/ProjectImage';
import ImageCropper, { POST_ASPECTS } from '../components/common/ImageCropper';
import PeoplePicker from '../components/common/PeoplePicker';
import ConfirmDialog from '../components/common/ConfirmDialog';
import PhotoCarousel from '../components/social/PhotoCarousel';
import VideoPlayer from '../components/social/VideoPlayer';
import MusicPicker from '../components/social/MusicPicker';
import MusicChip from '../components/social/MusicChip';

import { tn } from '../i18n/names';
const MAX_TEXT = 2000;
const MAX_ALT = 200;
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
const LOCATIONS = () => ['FSMVÜ', ...CAMPUS_SLIDES.map((c) => `FSMVÜ ${tn(c.title)}`), tt('np.istanbul')];
const draftKey = (id) => `taslak:gonderi:${id}`;

/** Gönderi oluştur / düzenle (Instagram + LinkedIn "gönderi oluştur" ekranı gibi). */
export default function NewPostPage() {
  const { postId } = useParams();
  const editing = Boolean(postId);
  useT();
  const { user, getUser } = useAuth();
  const { posts: projects } = usePosts();
  const { createPost, updatePost, fetchPost, byId, polls } = useSocial();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const photoRef = useRef(null);
  const videoRef = useRef(null);

  const [loaded, setLoaded] = useState(!editing);
  const [loadError, setLoadError] = useState('');
  const [text, setText] = useState('');
  const [media, setMedia] = useState([]); // [{ id, src, path?, file?, w, h, alt }]
  const [active, setActive] = useState(null); // seçili fotoğraf id
  const [video, setVideo] = useState(null); // { old: true, src, poster } | { file, url, poster, duration }
  const [projectId, setProjectId] = useState(params.get('proje') || '');
  const [pickProject, setPickProject] = useState(Boolean(params.get('proje')) || params.get('tur') === 'proje');
  const [poll, setPoll] = useState(null);
  const [music, setMusic] = useState(null);
  const [location, setLocation] = useState('');
  const [tagged, setTagged] = useState([]);
  const [commentsOff, setCommentsOff] = useState(false);
  const [hideLikes, setHideLikes] = useState(false);
  const [musicOpen, setMusicOpen] = useState(false);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [locOpen, setLocOpen] = useState(false);
  const [advOpen, setAdvOpen] = useState(false);
  const [crop, setCrop] = useState(null); // fotoğraf id
  const [dragId, setDragId] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [restored, setRestored] = useState(false);
  const orig = useRef(null); // düzenlemede başlangıç hâli
  const done = useRef(false);

  const myProjects = useMemo(() => projects.filter((p) => p.ownerId === user.id), [projects, user.id]);
  const chosen = myProjects.find((p) => p.id === projectId) || null;

  /* ---------- Düzenleme: mevcut gönderiyi yükle ---------- */
  useEffect(() => {
    if (!editing) return;
    let alive = true;
    (async () => {
      try {
        const p = byId[postId] || (await fetchPost(postId));
        if (!alive) return;
        if (!p) { setLoadError(tt('np.notFound')); setLoaded(true); return; }
        if (p.ownerId !== user.id) { setLoadError(tt('np.onlyOwn')); setLoaded(true); return; }
        const m = p.media.map((x) => ({ id: uid(), src: x.src, path: x.path, w: x.w, h: x.h, alt: x.alt }));
        setText(p.body); setMedia(m); setActive(m[0]?.id || null);
        setVideo(p.video ? { old: true, src: p.video, poster: p.poster } : null);
        setProjectId(p.projectId || ''); setPickProject(Boolean(p.projectId));
        setPoll(p.poll ? { q: p.poll.q, options: [...p.poll.options] } : null);
        setMusic(p.music); setLocation(p.location); setTagged(p.tagged);
        setCommentsOff(p.commentsOff); setHideLikes(p.hideLikes);
        orig.current = p;
        setLoaded(true);
      } catch (e) { if (alive) { setLoadError(e.message); setLoaded(true); } }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, postId]);

  /* ---------- Yeni gönderi: taslak geri yükle / kaydet ---------- */
  useEffect(() => {
    if (editing) return;
    const t = params.get('tur');
    if (t === 'foto') setTimeout(() => photoRef.current?.click?.(), 0);
    if (t === 'video') setTimeout(() => videoRef.current?.click?.(), 0);
    if (t === 'anket') setPoll({ q: '', options: ['', ''] });
    try {
      const d = JSON.parse(localStorage.getItem(draftKey(user.id)) || 'null');
      if (d && (d.text || d.location) && Date.now() - d.at < 7 * 86400e3) {
        setText(d.text || ''); setLocation(d.location || ''); setRestored(true);
      }
    } catch { /* yoksay */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (editing || done.current) return undefined;
    const t = setTimeout(() => {
      try {
        if (text.trim() || location.trim()) localStorage.setItem(draftKey(user.id), JSON.stringify({ text, location, at: Date.now() }));
        else localStorage.removeItem(draftKey(user.id));
      } catch { /* yoksay */ }
    }, 600);
    return () => clearTimeout(t);
  }, [text, location, editing, user.id]);

  // Sayfa kapanırken önizleme adreslerini serbest bırak
  const urls = useRef([]);
  urls.current = [...media.filter((m) => m.file).map((m) => m.src), video?.url].filter(Boolean);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  /* ---------- Değişiklik var mı? ---------- */
  const pollOk = poll && poll.q.trim().length >= 3 && poll.options.filter((o) => o.trim()).length >= 2;
  const cleanPoll = pollOk ? { q: poll.q.trim(), options: poll.options.map((o) => o.trim()).filter(Boolean) } : null;
  const mediaSig = (list) => JSON.stringify(list.map((m) => [m.path || m.id, (m.alt || '').trim()]));
  const changes = useMemo(() => {
    const o = orig.current;
    if (!editing || !o) return null;
    const c = {};
    if (text.trim() !== o.body.trim()) c.body = text;
    if (media.some((m) => m.file) || mediaSig(media) !== mediaSig(o.media)) c.media = true;
    if (o.video && !video) c.video = null;
    if (video && !video.old) c.video = true;
    if (JSON.stringify(music ? [music.title, music.preview] : null) !== JSON.stringify(o.music ? [o.music.title, o.music.preview] : null)) c.music = true;
    if (JSON.stringify(cleanPoll) !== JSON.stringify(o.poll)) c.poll = true;
    if ((chosen?.id || '') !== (o.projectId || '')) c.projectId = true;
    if (location.trim() !== (o.location || '')) c.location = true;
    if (JSON.stringify(tagged) !== JSON.stringify(o.tagged)) c.tagged = true;
    if (commentsOff !== o.commentsOff) c.commentsOff = true;
    if (hideLikes !== o.hideLikes) c.hideLikes = true;
    return c;
  }, [editing, text, media, video, music, cleanPoll, chosen, location, tagged, commentsOff, hideLikes]); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = editing
    ? Boolean(changes && Object.keys(changes).length)
    : Boolean(text.trim() || media.length || video || poll || music || chosen || tagged.length);

  // Kaydedilmemiş değişiklikle sekme kapatılırsa uyar
  useEffect(() => {
    if (!dirty) return undefined;
    const h = (e) => { if (!done.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  /* ---------- Fotoğraflar ---------- */
  const addPhotos = async (list) => {
    const incoming = [...(list || [])];
    if (!incoming.length) return;
    setError('');
    if (video) { setError(tt('np.photoOrVideoA')); return; }
    const room = MAX_POST_IMAGES - media.length;
    if (room <= 0) { setError(tt('np.maxPhotos', { n: MAX_POST_IMAGES })); return; }
    const picked = [];
    for (const f of incoming.slice(0, room)) {
      try { checkPostImage(f); picked.push(f); } catch (e) { setError(e.message); }
    }
    if (incoming.length > room) setError(tt('np.maxPhotosExtra', { n: MAX_POST_IMAGES }));
    if (!picked.length) return;
    const added = [];
    for (const f of picked) {
      const { w, h } = await readImageSize(f);
      added.push({ id: uid(), file: f, src: URL.createObjectURL(f), w, h, alt: '' });
    }
    setMedia((cur) => [...cur, ...added]);
    setActive((a) => a || added[0].id);
  };
  const removePhoto = (id) => {
    setMedia((cur) => {
      cur.filter((m) => m.id === id && m.file).forEach((m) => URL.revokeObjectURL(m.src));
      const next = cur.filter((m) => m.id !== id);
      if (active === id) setActive(next[0]?.id || null);
      return next;
    });
  };
  const move = (id, d) => setMedia((cur) => {
    const i = cur.findIndex((x) => x.id === id); const j = i + d;
    if (i < 0 || j < 0 || j >= cur.length) return cur;
    const next = [...cur]; [next[i], next[j]] = [next[j], next[i]]; return next;
  });
  const setAlt = (id, alt) => setMedia((cur) => cur.map((m) => (m.id === id ? { ...m, alt: alt.slice(0, MAX_ALT) } : m)));

  // Sürükle-bırak sıralama (fare ve dokunmatik): tutamaçtan tut, kaydır
  const dragStart = (e, id) => {
    if (busy) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragId(id);
  };
  const dragMove = useCallback((e) => {
    if (!dragId) return;
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-mid]');
    const over = el?.getAttribute('data-mid');
    if (!over || over === dragId) return;
    setMedia((cur) => {
      const i = cur.findIndex((x) => x.id === dragId); const j = cur.findIndex((x) => x.id === over);
      if (i < 0 || j < 0) return cur;
      const next = [...cur]; const [it] = next.splice(i, 1); next.splice(j, 0, it); return next;
    });
  }, [dragId]);
  const dragEnd = () => setDragId(null);

  const cropping = media.find((m) => m.id === crop) || null;
  const finishCrop = async (blob) => {
    const file = new File([blob], 'foto.jpg', { type: 'image/jpeg' });
    const { w, h } = await readImageSize(file);
    setMedia((cur) => cur.map((m) => {
      if (m.id !== crop) return m;
      if (m.file) URL.revokeObjectURL(m.src);
      return { id: m.id, file, src: URL.createObjectURL(file), w, h, alt: m.alt };
    }));
    setCrop(null);
  };

  /* ---------- Video ---------- */
  const addVideo = async (file) => {
    if (!file) return;
    setError('');
    if (media.length) { setError(tt('np.photoOrVideoB')); return; }
    try {
      const info = await checkPostVideo(file);
      if (video?.url) URL.revokeObjectURL(video.url);
      setVideo({ file, url: URL.createObjectURL(file), poster: info.poster, duration: info.duration });
    } catch (e) { setError(e.message); }
  };
  const removeVideo = () => { if (video?.url) URL.revokeObjectURL(video.url); setVideo(null); };

  /* ---------- Gönder ---------- */
  const empty = !text.trim() && media.length === 0 && !video && !chosen && !pollOk;
  const pollHadVotes = editing && orig.current?.poll && (polls[postId]?.counts || []).some((n) => n > 0);

  const submit = async (e) => {
    e?.preventDefault?.();
    if (busy) return;
    if (empty) { setError(tt('np.empty')); return; }
    if (poll && !pollOk) { setError(tt('np.pollInvalid')); return; }
    const texts = [text, location, ...media.map((m) => m.alt), ...(poll ? [poll.q, ...poll.options] : [])];
    if (texts.some((t) => t && isInappropriate(t))) { setError(inappropriateMsg()); return; }
    setBusy(true); setError('');
    try {
      if (!editing) {
        const post = await withBusy(() => createPost({
          body: text,
          images: media.map((m) => ({ file: m.file, alt: m.alt })),
          video: video ? { file: video.file, poster: video.poster } : null,
          projectId: chosen?.id || null,
          poll: cleanPoll,
          music,
          location,
          tagged,
          commentsOff,
          hideLikes,
        }), { label: tt('busy.sharing'), timeout: 120000 });
        done.current = true;
        try { localStorage.removeItem(draftKey(user.id)); } catch { /* yoksay */ }
        celebrate();
        toast(`${tt('np.posted')} 🎉`);
        navigate(`/gonderi/${post.id}`, { replace: true });
      } else {
        const c = changes || {};
        const patch = {};
        if ('body' in c) patch.body = text;
        if (c.media) patch.media = media.map((m) => (m.file ? { file: m.file, alt: m.alt } : { path: m.path, w: m.w, h: m.h, alt: m.alt }));
        if (c.video === null) patch.video = null;
        if (c.video === true) patch.video = { file: video.file, poster: video.poster };
        if (c.music) patch.music = music;
        if (c.poll) patch.poll = cleanPoll;
        if (c.projectId) patch.projectId = chosen?.id || null;
        if (c.location) patch.location = location;
        if (c.tagged) patch.tagged = tagged;
        if (c.commentsOff) patch.commentsOff = commentsOff;
        if (c.hideLikes) patch.hideLikes = hideLikes;
        if (Object.keys(patch).length) await withBusy(() => updatePost(postId, patch), { label: tt('busy.saving'), timeout: 120000 });
        done.current = true;
        toast(tt('np.saved'));
        navigate(`/gonderi/${postId}`, { replace: true });
      }
    } catch (err) {
      setError(err.message || tt('np.saveFailed'));
      setBusy(false);
    }
  };

  const cancel = () => { if (dirty && !busy) setLeaveAsk(true); else navigate(-1); };

  if (!loaded) return <div className="boot-loader boot-loader--inline"><span className="spinner spinner--lg" /></div>;
  if (loadError) {
    return (
      <div className="empty card">
        <span className="empty__icon"><Icon name="alert" size={28} /></span>
        <h3>{tt('np.cantEdit')}</h3>
        <p>{loadError}</p>
        <Link to="/" className="btn btn--primary btn--sm">{tt('prof.backToFeed')}</Link>
      </div>
    );
  }

  const activePhoto = media.find((m) => m.id === active) || media[0] || null;
  const previewMedia = media.map((m) => ({ src: m.src, w: m.w, h: m.h, alt: m.alt }));
  const people = tagged.map(getUser);

  return (
    <div className="cmp">
      <header className="cmp__top">
        <button type="button" className="cmp__x" onClick={cancel} aria-label={tt('common.close')} disabled={busy}><Icon name="x" size={22} /></button>
        <h1>{editing ? tt('np.editTitle') : tt('np.newTitle')}</h1>
        <button type="button" className="btn btn--primary cmp__share" onClick={submit} disabled={busy || empty || (editing && !dirty)}>
          {busy ? (<><span className="spinner spinner--sm" /> {editing ? tt('common.saving') : tt('np.posting')}</>) : editing ? tt('common.save') : tt('post.share')}
        </button>
      </header>

      <div className="cmp__grid">
        {/* ------------------------------ Düzenleyici ------------------------------ */}
        <form className="card cmp__editor" onSubmit={submit} noValidate>
          <div className="cmp__who">
            <Avatar user={user} size={46} />
            <div>
              <strong>{user.name}</strong>
              <span><Icon name="globe" size={12} /> {tt('np.audience')}</span>
            </div>
          </div>

          <textarea
            className="cmp__text"
            rows={media.length || video ? 3 : 6}
            maxLength={MAX_TEXT}
            placeholder={editing ? tt('np.editPh') : tt('np.textPh')}
            value={text}
            onChange={(e) => { setText(e.target.value); setError(''); }}
            aria-label={tt('np.textAria')}
          />
          <div className="cmp__count" aria-live="polite">
            {restored && !editing && <span className="cmp__restored"><Icon name="check" size={12} /> {tt('np.restored')}</span>}
            <span className={text.length > MAX_TEXT - 100 ? 'is-warn' : ''}>{text.length} / {MAX_TEXT}</span>
          </div>

          {/* Medya */}
          {media.length === 0 && !video && (
            <div
              className="cmp__drop"
              onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add('is-over'); }}
              onDragLeave={(e) => e.currentTarget.classList.remove('is-over')}
              onDrop={(e) => {
                e.preventDefault(); e.currentTarget.classList.remove('is-over');
                const files = [...(e.dataTransfer.files || [])];
                const vid = files.find((f) => f.type.startsWith('video/'));
                if (vid) addVideo(vid); else addPhotos(files);
              }}
            >
              <span className="cmp__drop-ic" aria-hidden="true"><Icon name="image" size={30} /></span>
              <strong>{tt('np.addMedia')}</strong>
              <small>{tt('np.addMediaHint', { n: MAX_POST_IMAGES, s: MAX_VIDEO_SECONDS, mb: MAX_VIDEO_MB })}</small>
              <div className="cmp__drop-btns">
                <button type="button" className="btn btn--primary btn--sm" onClick={() => photoRef.current?.click()} disabled={busy}><Icon name="image" size={15} /> {tt('np.pickPhoto')}</button>
                <button type="button" className="btn btn--outline btn--sm" onClick={() => videoRef.current?.click()} disabled={busy}><Icon name="video" size={15} /> {tt('np.pickVideo')}</button>
              </div>
            </div>
          )}

          {media.length > 0 && (
            <section className="cmp__media" aria-label={tt('np.photos')}>
              <div className="cmp__media-head">
                <strong>{tt('np.photos')} <small>{media.length}/{MAX_POST_IMAGES}</small></strong>
                <span className="muted">{tt('np.sortHintA')} <Icon name="move" size={12} /> {tt('np.sortHintB')}</span>
              </div>
              <ul className="cmp__thumbs" onPointerMove={dragMove} onPointerUp={dragEnd} onPointerCancel={dragEnd}>
                {media.map((m, i) => (
                  <li key={m.id} data-mid={m.id} className={`cmp__thumb ${activePhoto?.id === m.id ? 'is-active' : ''} ${dragId === m.id ? 'is-drag' : ''}`}>
                    <button type="button" className="cmp__thumb-img" onClick={() => setActive(m.id)} aria-label={tt('np.selectNth', { i: i + 1 })} aria-pressed={activePhoto?.id === m.id}>
                      <img src={m.src} alt="" draggable={false} />
                    </button>
                    {i === 0 && <span className="cmp__cover">Kapak</span>}
                    {m.alt && <span className="cmp__altbadge" title={tt('np.altAdded')}>ALT</span>}
                    <span className="cmp__handle" onPointerDown={(e) => dragStart(e, m.id)} role="presentation" title={tt('np.dragSort')}><Icon name="move" size={14} /></span>
                    <button type="button" className="cmp__rm" onClick={() => removePhoto(m.id)} aria-label={tt('np.removeNth', { i: i + 1 })} disabled={busy}><Icon name="x" size={13} /></button>
                  </li>
                ))}
                {media.length < MAX_POST_IMAGES && (
                  <li className="cmp__thumb cmp__thumb--add">
                    <button type="button" onClick={() => photoRef.current?.click()} disabled={busy} aria-label={tt('np.addPhoto')}><Icon name="plus" size={22} /><small>{tt('np.add')}</small></button>
                  </li>
                )}
              </ul>

              {activePhoto && (
                <div className="cmp__photo-tools">
                  <div className="cmp__photo-btns">
                    <button type="button" className="btn btn--outline btn--sm" onClick={() => move(activePhoto.id, -1)} disabled={busy || media[0].id === activePhoto.id} aria-label={tt('np.moveLeft')}><Icon name="chevronLeft" size={15} /></button>
                    <button type="button" className="btn btn--outline btn--sm" onClick={() => move(activePhoto.id, 1)} disabled={busy || media[media.length - 1].id === activePhoto.id} aria-label={tt('np.moveRight')}><Icon name="chevronRight" size={15} /></button>
                    <button type="button" className="btn btn--outline btn--sm" onClick={() => setCrop(activePhoto.id)} disabled={busy}><Icon name="move" size={15} /> {tt('np.cropRotate')}</button>
                    <button type="button" className="btn btn--ghost btn--sm cmp__danger" onClick={() => removePhoto(activePhoto.id)} disabled={busy}><Icon name="trash" size={15} /> {tt('np.remove')}</button>
                  </div>
                  <label className="cmp__alt">
                    <span>{tt('np.alt')} <small>{tt('np.altHint')}</small></span>
                    <input type="text" value={activePhoto.alt} maxLength={MAX_ALT} onChange={(e) => setAlt(activePhoto.id, e.target.value)} placeholder={tt('np.altPh')} disabled={busy} />
                  </label>
                </div>
              )}
            </section>
          )}

          {video && (
            <section className="cmp__video" aria-label={tt('pp.video')}>
              <VideoPlayer src={video.old ? video.src : video.url} poster={video.old ? video.poster : null} autoPlay={false} />
              <div className="cmp__photo-btns">
                <button type="button" className="btn btn--outline btn--sm" onClick={() => videoRef.current?.click()} disabled={busy}><Icon name="upload" size={15} /> {tt('np.changeVideo')}</button>
                <button type="button" className="btn btn--ghost btn--sm cmp__danger" onClick={removeVideo} disabled={busy}><Icon name="trash" size={15} /> {tt('np.removeVideo')}</button>
              </div>
            </section>
          )}

          {poll && (
            <section className="cmp__poll">
              <div className="cmp__poll-head">
                <strong><Icon name="target" size={15} /> {tt('feed.poll')}</strong>
                <button type="button" className="link-btn cmp__danger" onClick={() => setPoll(null)} disabled={busy}>{tt('np.removePoll')}</button>
              </div>
              {pollHadVotes && <p className="cmp__warn"><Icon name="alert" size={14} /> {tt('np.pollReset')}</p>}
              <span className="field__control"><input type="text" value={poll.q} maxLength={200} onChange={(e) => setPoll({ ...poll, q: e.target.value })} placeholder={tt('np.pollQPh')} aria-label={tt('np.pollQ')} disabled={busy} /></span>
              {poll.options.map((o, i) => (
                <span className="field__control cmp__opt" key={i}>
                  <input type="text" value={o} maxLength={80} onChange={(e) => setPoll({ ...poll, options: poll.options.map((x, k) => (k === i ? e.target.value : x)) })} placeholder={tt('np.option', { i: i + 1 })} aria-label={tt('np.option', { i: i + 1 })} disabled={busy} />
                  {poll.options.length > 2 && <button type="button" className="icon-btn" onClick={() => setPoll({ ...poll, options: poll.options.filter((_, k) => k !== i) })} aria-label={tt('np.removeOption', { i: i + 1 })}><Icon name="x" size={14} /></button>}
                </span>
              ))}
              {poll.options.length < 4 && <button type="button" className="btn btn--outline btn--sm" onClick={() => setPoll({ ...poll, options: [...poll.options, ''] })} disabled={busy}><Icon name="plus" size={14} /> {tt('np.addOption')}</button>}
            </section>
          )}

          {pickProject && (
            <section className="cmp__project">
              <label htmlFor="np-project"><Icon name="briefcase" size={15} /> {tt('np.projectToShare')}</label>
              {myProjects.length === 0 ? (
                <p className="muted">{tt('np.noProjects')} <Link to="/yeni-proje">{tt('np.createListing')}</Link></p>
              ) : (
                <select id="np-project" value={projectId} onChange={(e) => setProjectId(e.target.value)} disabled={busy}>
                  <option value="">{tt('np.pickProject')}</option>
                  {myProjects.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              )}
              {chosen && (
                <div className="newpost__project-card">
                  <div><ProjectImage project={chosen} /></div>
                  <span><strong>{chosen.title}</strong><small>{chosen.type} · {chosen.status}</small></span>
                </div>
              )}
            </section>
          )}

          {/* Instagram tarzı seçenek satırları */}
          <ul className="cmp__rows">
            <li>
              <button type="button" className="cmp__row" onClick={() => setPeopleOpen(true)} disabled={busy}>
                <Icon name="users" size={19} />
                <span className="cmp__row-txt">{tt('np.tagPeople')}{tagged.length > 0 && <small>{people.slice(0, 3).map((u) => u.name).join(', ')}{tagged.length > 3 ? ` ${tt('common.and')} ${tc('post.morePeople', tagged.length - 3)}` : ''}</small>}</span>
                {tagged.length > 0 && <span className="cmp__badge">{tagged.length}</span>}
                <Icon name="chevronRight" size={16} />
              </button>
            </li>
            <li>
              <button type="button" className="cmp__row" onClick={() => setLocOpen((v) => !v)} aria-expanded={locOpen} disabled={busy}>
                <Icon name="mapPin" size={19} />
                <span className="cmp__row-txt">{tt('np.addLocation')}{location && <small>{location}</small>}</span>
                <Icon name={locOpen ? 'chevronUp' : 'chevronDown'} size={16} />
              </button>
              {locOpen && (
                <div className="cmp__loc">
                  <input type="text" list="cmp-locations" value={location} maxLength={80} onChange={(e) => setLocation(e.target.value)} placeholder={tt('np.locationPh')} aria-label={tt('ps.location')} autoFocus />
                  <datalist id="cmp-locations">{LOCATIONS().map((l) => <option key={l} value={l} />)}</datalist>
                  <div className="cmp__loc-chips">
                    {LOCATIONS().slice(0, 6).map((l) => <button type="button" key={l} className={`chip ${location === l ? 'is-on' : ''}`} onClick={() => setLocation(l)}>{l}</button>)}
                    {location && <button type="button" className="chip" onClick={() => setLocation('')}>Temizle</button>}
                  </div>
                </div>
              )}
            </li>
            <li>
              <button type="button" className="cmp__row" onClick={() => setMusicOpen(true)} disabled={busy}>
                <Icon name="sparkles" size={19} />
                <span className="cmp__row-txt">{music ? tt('np.changeSong') : tt('music.add')}</span>
                <Icon name="chevronRight" size={16} />
              </button>
              {music && <div className="cmp__music"><MusicChip music={music} who="composer" onRemove={() => setMusic(null)} /></div>}
            </li>
            {!poll && (
              <li>
                <button type="button" className="cmp__row" onClick={() => setPoll({ q: '', options: ['', ''] })} disabled={busy}>
                  <Icon name="target" size={19} /><span className="cmp__row-txt">{tt('np.addPoll')}</span><Icon name="plus" size={16} />
                </button>
              </li>
            )}
            {!pickProject && (
              <li>
                <button type="button" className="cmp__row" onClick={() => setPickProject(true)} disabled={busy}>
                  <Icon name="briefcase" size={19} /><span className="cmp__row-txt">{tt('np.shareProject')}</span><Icon name="plus" size={16} />
                </button>
              </li>
            )}
            {pickProject && (
              <li>
                <button type="button" className="cmp__row" onClick={() => { setPickProject(false); setProjectId(''); }} disabled={busy}>
                  <Icon name="briefcase" size={19} /><span className="cmp__row-txt">{tt('np.removeProject')}</span><Icon name="x" size={16} />
                </button>
              </li>
            )}
            {(media.length === 0 && !video) && (
              <li>
                <button type="button" className="cmp__row" onClick={() => photoRef.current?.click()} disabled={busy}>
                  <Icon name="image" size={19} /><span className="cmp__row-txt">{tt('np.addPhotoVideo')}</span><Icon name="plus" size={16} />
                </button>
              </li>
            )}
            <li>
              <button type="button" className="cmp__row" onClick={() => setAdvOpen((v) => !v)} aria-expanded={advOpen} disabled={busy}>
                <Icon name="lock" size={19} />
                <span className="cmp__row-txt">{tt('np.advanced')}{(commentsOff || hideLikes) && <small>{[hideLikes && tt('post.likesHidden'), commentsOff && tt('post.commentsOff')].filter(Boolean).join(' · ')}</small>}</span>
                <Icon name={advOpen ? 'chevronUp' : 'chevronDown'} size={16} />
              </button>
              {advOpen && (
                <div className="cmp__adv">
                  <label className="switch-row">
                    <span><strong>{tt('post.hideLikes')}</strong><small>{tt('np.hideLikesHint')}</small></span>
                    <input type="checkbox" role="switch" checked={hideLikes} onChange={(e) => setHideLikes(e.target.checked)} />
                  </label>
                  <label className="switch-row">
                    <span><strong>{tt('post.turnOffComments')}</strong><small>{tt('np.commentsOffHint')}</small></span>
                    <input type="checkbox" role="switch" checked={commentsOff} onChange={(e) => setCommentsOff(e.target.checked)} />
                  </label>
                </div>
              )}
            </li>
          </ul>

          <p className="cmp__rules"><Icon name="shield" size={14} /> {tt('np.rules')}</p>
          {error && <p className="field__error" role="alert">{error}</p>}

          <div className="cmp__actions">
            <button type="button" className="btn btn--outline" onClick={cancel} disabled={busy}>{tt('common.cancel')}</button>
            <button type="submit" className="btn btn--primary" disabled={busy || empty || (editing && !dirty)}>
              {busy ? (<><span className="spinner spinner--sm" /> {media.some((m) => m.file) || video?.file ? tt('np.uploading') : tt('common.saving')}</>) : (<><Icon name="send" size={16} /> {editing ? tt('np.saveChanges') : tt('post.share')}</>)}
            </button>
          </div>

          <input ref={photoRef} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
          <input ref={videoRef} type="file" accept="video/mp4,video/webm,video/quicktime" hidden onChange={(e) => { addVideo(e.target.files?.[0]); e.target.value = ''; }} />
        </form>

        {/* ------------------------------ Canlı önizleme ------------------------------ */}
        <aside className="cmp__preview" aria-label={tt('np.preview')}>
          <p className="cmp__preview-label"><Icon name="eye" size={14} /> {tt('np.previewLabel')}</p>
          <div className="post-card spost cmp__card">
            <header className="post-card__header">
              <span className="post-card__author">
                <Avatar user={user} size={40} />
                <div>
                  <span className="post-card__name"><strong>{user.name}</strong></span>
                  <span className="spost__sub">{[tn(user.department), tn(user.year)].filter(Boolean).join(' · ') || 'FSMVÜ'}</span>
                  {location.trim() && <span className="spost__loc"><Icon name="mapPin" size={12} /> {location.trim()}</span>}
                </div>
              </span>
              <span className="post-card__meta"><time>{tt('time.now')}</time></span>
            </header>
            {text.trim() ? <div className="spost__text"><p>{text.length > 280 ? `${text.slice(0, 280)}… ${tt('prof.bioMore')}` : text}</p></div> : null}
            {tagged.length > 0 && <p className="spost__with"><Icon name="users" size={14} /><span>{people.slice(0, 2).map((u) => u.name).join(', ')}{tagged.length > 2 ? ` ${tt('common.and')} ${tc('post.morePeople', tagged.length - 2)}` : ''} {tt('post.withSuffix')}</span></p>}
            {media.length > 0 && <div className="spost__mediawrap"><PhotoCarousel key={media.map((m) => m.id).join()} media={previewMedia} /></div>}
            {video && <div className="spost__mediawrap"><VideoPlayer src={video.old ? video.src : video.url} poster={video.old ? video.poster : null} autoPlay={false} /></div>}
            {pollOk && (
              <div className="cmp__poll-prev">
                <strong>{poll.q}</strong>
                {cleanPoll.options.map((o) => <span key={o}>{o}</span>)}
              </div>
            )}
            {music && <div className="spost__music"><MusicChip music={music} who="composer-prev" /></div>}
            {chosen && <div className="cmp__poll-prev"><strong><Icon name="briefcase" size={14} /> {chosen.title}</strong><span>{chosen.type} · {chosen.status}</span></div>}
            {empty && <p className="cmp__preview-empty">{tt('np.previewEmpty')}</p>}
            <div className="pstats"><span className="pstats__none">{hideLikes ? tt('post.likesHidden') : tt('np.awaitingReaction')}</span><span className="pstats__none">{commentsOff ? tt('post.commentsOff') : ''}</span></div>
          </div>
        </aside>
      </div>

      <ImageCropper
        open={!!cropping}
        source={cropping?.file || cropping?.src}
        aspects={POST_ASPECTS}
        defaultAspectId="orig"
        outWidth={1600}
        title={tt('np.cropTitle')}
        onCancel={() => setCrop(null)}
        onDone={finishCrop}
      />
      <PeoplePicker open={peopleOpen} onClose={() => setPeopleOpen(false)} value={tagged} onChange={setTagged} />
      <MusicPicker open={musicOpen} onClose={() => setMusicOpen(false)} onPick={(t) => { setMusic(t); setMusicOpen(false); }} />
      <ConfirmDialog
        open={leaveAsk}
        danger
        title={editing ? tt('np.discardEditTitle') : tt('np.discardTitle')}
        message={editing ? tt('np.discardEditText') : tt('np.discardText')}
        confirmLabel={tt('np.discardConfirm')}
        cancelLabel={tt('np.keepEditing')}
        onConfirm={() => { done.current = true; setLeaveAsk(false); navigate(-1); }}
        onCancel={() => setLeaveAsk(false)}
      />
    </div>
  );
}
