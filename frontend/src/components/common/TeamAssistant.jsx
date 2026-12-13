import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import RobotMascot, { greetingFor } from './RobotMascot';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { usePosts } from '../../context/PostsContext';
import { useClub } from '../../context/ClubContext';
import { listPeople } from '../../services/people';
import { DEPARTMENTS, SKILLS } from '../../services/mockData';
import { CAMPUSES } from '../../config/events';
import { isClubRep } from '../../utils/roles';
import { respond, respondFromAI } from '../../utils/assistantEngine';
import Avatar from './Avatar';
import Icon from './Icon';

/**
 * FSMVÜ Asistanı (sağ alt köşe): takım arkadaşı / proje / etkinlik arar, sitede yönlendirir ve
 * sık sorulan soruları yanıtlar. Yapay zekâ servisi veya ücret gerektirmez (bkz. utils/assistantEngine.js).
 */

const WELCOME = {
  from: 'bot',
  text: 'Merhaba! Ben FSMVÜ asistanıyım. Takım arkadaşı, proje ya da etkinlik arayabilir, sitede bir yere gitmene yardım edebilirim. Ne arıyorsun?',
  chips: ['Frontend bilen biri', 'Takım arayan projeler', 'Profilimi düzenle', 'Yaklaşan etkinlikler'],
};

/** Yapay zekâ katmanını (Netlify fonksiyonu) çağırır; ayarlı değilse ya da hata olursa null döner. */
async function askAI(message, role, history, context) {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 14000);
    const res = await fetch('/api/asistan', {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, role, skills: SKILLS, history, context }),
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    return data && data.reply ? data : null;
  } catch {
    return null;
  }
}

/** Telefonda ana düğmeleri (Gönder / Kaydet) örtmemesi için asistan düğmesinin gizlendiği sayfalar. */
const HIDE_ON_MOBILE = [/^\/mesajlar/, /^\/yeni-proje/, /^\/kulup-paneli/, /^\/geri-bildirim/, /^\/gonderi-ekle/];
const POS_KEY = 'fsmvu_ta_pos';

const isMobile = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 768px)').matches;

function readPos() {
  try {
    const raw = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
    if (raw && (raw.side === 'left' || raw.side === 'right') && Number.isFinite(raw.bottom)) return raw;
  } catch { /* yoksay */ }
  return null;
}

export default function TeamAssistant() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { posts } = usePosts();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [messages, setMessages] = useState([WELCOME]);
  const [typing, setTyping] = useState(false);
  const [memory, setMemory] = useState(null);
  const endRef = useRef(null);
  const timer = useRef(null);

  const { allEvents } = useClub();

  /* ---- Robot selam balonu: hesap başına bir kez (kapatınca ya da açınca bir daha çıkmaz) ---- */
  const helloKey = user ? `asistan:selam:${user.id}` : '';
  const [hello, setHello] = useState(false);
  const [waveNow, setWaveNow] = useState(false);
  useEffect(() => {
    if (!user || open) return undefined;
    let seen = '1';
    try { seen = localStorage.getItem(helloKey); } catch { /* yoksay */ }
    if (seen) return undefined;
    const t = setTimeout(() => { setHello(true); setWaveNow(true); }, 4200);
    return () => clearTimeout(t);
  }, [user, helloKey, open]);
  const closeHello = useCallback(() => {
    setHello(false);
    try { localStorage.setItem(helloKey, '1'); } catch { /* yoksay */ }
  }, [helloKey]);
  // Telefonda balon kısa süre sonra kendiliğinden kapanır (ekranı kapatmasın)
  useEffect(() => {
    if (!hello) return undefined;
    const t = setTimeout(closeHello, isMobile() ? 9000 : 16000);
    return () => clearTimeout(t);
  }, [hello, closeHello]);
  const [pool, setPool] = useState([]);

  // Panel her açıldığında gerçek kullanıcı listesi veritabanından tazelenir.
  useEffect(() => {
    if (!open || !user) return undefined;
    let alive = true;
    listPeople().then((list) => alive && setPool(list));
    return () => { alive = false; };
  }, [open, user]);

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages, typing, open]);

  useEffect(() => () => clearTimeout(timer.current), []);

  /* ---- Telefon: düğme sürüklenebilir; yazı alanına odaklanınca (klavye açıkken) gizlenir ---- */
  const [pos, setPos] = useState(readPos); // { side: 'left'|'right', bottom: px }
  const [typingFocus, setTypingFocus] = useState(false);
  const drag = useRef(null);
  const wrapRef = useRef(null);
  const blurTimer = useRef(null);
  const suppressClick = useRef(false);

  useEffect(() => {
    const isField = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
    const onIn = (e) => {
      if (!isMobile() || !isField(e.target) || wrapRef.current?.contains(e.target)) return;
      clearTimeout(blurTimer.current);
      setTypingFocus(true);
    };
    const onOut = () => {
      clearTimeout(blurTimer.current);
      // Gönder'e basarken düğme tam o noktaya geri gelip tıklamayı yutmasın diye kısa gecikme
      blurTimer.current = setTimeout(() => setTypingFocus(false), 450);
    };
    document.addEventListener('focusin', onIn);
    document.addEventListener('focusout', onOut);
    return () => {
      document.removeEventListener('focusin', onIn);
      document.removeEventListener('focusout', onOut);
      clearTimeout(blurTimer.current);
    };
  }, []);

  const onFabDown = (e) => {
    if (!isMobile()) return;
    drag.current = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onFabMove = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
    d.moved = true;
    const h = window.innerHeight;
    const bottom = Math.min(h - 80, Math.max(86, h - e.clientY - 28));
    const side = e.clientX < window.innerWidth / 2 ? 'left' : 'right';
    setPos({ side, bottom });
  };
  const onFabUp = (e) => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) {
      e.preventDefault();
      setPos((p) => {
        if (p) { try { localStorage.setItem(POS_KEY, JSON.stringify(p)); } catch { /* yoksay */ } }
        return p;
      });
      // Sürükleme sonrası oluşan "click" paneli açmasın
      suppressClick.current = true;
      setTimeout(() => { suppressClick.current = false; }, 350);
    }
  };
  if (!user) return null;

  const hiddenMobile = !open && (typingFocus || HIDE_ON_MOBILE.some((r) => r.test(pathname)));
  const wrapStyle = pos && isMobile()
    ? { [pos.side]: 12, [pos.side === 'left' ? 'right' : 'left']: 'auto', bottom: pos.bottom, alignItems: pos.side === 'left' ? 'flex-start' : 'flex-end' }
    : undefined;

  const ask = (raw) => {
    const q = raw.trim();
    if (!q || typing) return;
    setMessages((m) => [...m.map((x) => ({ ...x, chips: undefined })), { from: 'me', text: q }]);
    setText('');
    setTyping(true);
    const ctx = { pool, projects: posts, events: allEvents, selfId: user.id, isClubRep: isClubRep(user), memory };
    const history = messages.filter((m) => m.text).map((m) => ({ from: m.from, text: m.text }));
    timer.current = setTimeout(async () => {
      let reply;
      try {
        reply = respond(q, ctx);
        // Kural motoru emin değilse (anlayamadıysa) yapay zekâya sor; olmazsa kural cevabı kalır.
        if (reply.unsure || reply.chat) {
          const ai = await askAI(q, user.role, history, buildContext());
          if (ai) reply = respondFromAI(ai, ctx);
        }
      } catch {
        reply = { text: 'Bir sorun oluştu, lütfen tekrar dener misin?' };
      }
      setMemory(reply.memory || null);
      setMessages((m) => [...m, { from: 'bot', ...reply }]);
      setTyping(false);
    }, 450);
  };

  /** Yapay zekâya verilen, sitenin GERÇEK verisinden derlenmiş kısa bağlam (uydurmayı önlemek için). */
  const buildContext = () => {
    const today = new Date().toISOString().slice(0, 10);
    return {
      user: { name: user.name, department: user.department || '', year: user.year || '' },
      today,
      campuses: CAMPUSES,
      departments: [...new Set(DEPARTMENTS.map((d) => d.name))].slice(0, 90),
      events: (allEvents || [])
        .filter((e) => (e.dateISO || '') >= today)
        .slice(0, 15)
        .map((e) => ({ title: e.title, date: e.dateISO, time: e.timeStart || '', campus: e.campus || '', place: e.location || '', club: e.club || '' })),
      clubs: [...new Map((allEvents || []).filter((e) => e.club).map((e) => [e.club, e.club])).values()].slice(0, 25),
      projectCount: posts.length,
      peopleCount: pool.length,
    };
  };

  const go = (to) => {
    setOpen(false);
    navigate(to);
  };

  return (
    <div className={`ta ${hiddenMobile ? 'ta--hide-m' : ''} ${pathname.startsWith('/mesajlar') && !open ? 'ta--hide' : ''}`} ref={wrapRef} style={wrapStyle}>
      {open && (
        <section className="ta__panel" role="dialog" aria-label="FSMVÜ asistanı">
          <header className="ta__head">
            <span className="ta__head-title">
              <Icon name="sparkles" size={18} /> FSMVÜ Asistanı
            </span>
            <button type="button" className="ta__close" onClick={() => setOpen(false)} aria-label="Kapat">
              <Icon name="x" size={18} />
            </button>
          </header>

          <div className="ta__body">
            {messages.map((m, i) => (
              <div key={i} className={`ta__msg ta__msg--${m.from}`}>
                <p>{m.text}</p>

                {m.people && (
                  <ul className="ta__people">
                    {m.people.map(({ user: u, have }) => (
                      <li key={u.id}>
                        <Link to={`/profil/${u.id}`} onClick={() => setOpen(false)} className="ta__person">
                          <Avatar user={u} size={38} />
                          <span className="ta__person-info">
                            <strong>{u.name}</strong>
                            <small>{[u.department, u.year].filter(Boolean).join(' · ')}</small>
                            <span className="ta__chips">
                              {have.map((s) => (
                                <span key={s} className="ta__chip">{s}</span>
                              ))}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}

                {m.projects && (
                  <ul className="ta__people">
                    {m.projects.map(({ project: p, roles }) => (
                      <li key={p.id}>
                        <Link to={`/proje/${p.id}`} onClick={() => setOpen(false)} className="ta__person ta__person--col">
                          <strong>{p.title}</strong>
                          <small>{[p.type, p.department].filter(Boolean).join(' · ')}</small>
                          <span className="ta__chips">
                            {roles.slice(0, 3).map((r) => (
                              <span key={r.role} className="ta__chip">{r.role}</span>
                            ))}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}

                {m.events && (
                  <ul className="ta__people">
                    {m.events.map((ev) => (
                      <li key={ev.id}>
                        <Link to="/etkinlikler" onClick={() => setOpen(false)} className="ta__person ta__person--col">
                          <strong>{ev.title}</strong>
                          <small>{[ev.date, ev.campus].filter(Boolean).join(' · ')}</small>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}

                {m.links && (
                  <div className="ta__links">
                    {m.links.map((l) => (
                      <button key={l.to + l.label} type="button" onClick={() => go(l.to)}>
                        {l.label} →
                      </button>
                    ))}
                  </div>
                )}

                {m.chips && m.chips.length > 0 && i === messages.length - 1 && (
                  <div className="ta__examples">
                    {m.chips.map((c) => (
                      <button key={c} type="button" onClick={() => ask(c)}>
                        {c}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {typing && (
              <div className="ta__msg ta__msg--bot" aria-live="polite">
                <p className="ta__typing"><i /><i /><i /></p>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <form
            className="ta__form"
            onSubmit={(e) => {
              e.preventDefault();
              ask(text);
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Bir şey yaz: “React bilen biri”, “profilimi düzenle”…"
              aria-label="Asistana yaz"
              maxLength={200}
            />
            <button type="submit" aria-label="Gönder" disabled={!text.trim() || typing}>
              <Icon name="send" size={18} />
            </button>
          </form>
        </section>
      )}

      {hello && !open && !hiddenMobile && (
        <div className="ta__hello" role="status">
          <button type="button" className="ta__hello-x" onClick={closeHello} aria-label="Selamı kapat"><Icon name="x" size={14} /></button>
          <strong>{greetingFor(user.name)} 👋</strong>
          <p>Ben FSMVÜ asistanın. Proje, takım arkadaşı ya da etkinlik bulmana yardım edebilirim.</p>
          <button type="button" className="ta__hello-go" onClick={() => { closeHello(); setOpen(true); }}>Sohbete başla</button>
        </div>
      )}
      <button
        type="button"
        className="ta__fab"
        onPointerDown={onFabDown}
        onPointerMove={onFabMove}
        onPointerUp={onFabUp}
        onPointerCancel={() => { drag.current = null; }}
        onClick={() => { if (suppressClick.current) return; if (hello) closeHello(); setOpen((o) => !o); }}
        aria-expanded={open}
        aria-label={open ? 'Asistanı kapat' : 'FSMVÜ asistanını aç'}
        title={open ? 'Asistanı kapat' : 'FSMVÜ asistanı'}
      >
        <RobotMascot open={open} wave={waveNow} />
        {open && <span className="ta__fab-x" aria-hidden="true"><Icon name="x" size={12} /></span>}
      </button>
    </div>
  );
}
