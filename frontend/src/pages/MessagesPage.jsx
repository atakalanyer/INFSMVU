import { useCallback, useEffect, useRef } from 'react';
import { t as tt } from '../i18n';
import { useNavigate, useParams } from 'react-router-dom';
import { useMessages } from '../context/MessagesContext';
import Icon from '../components/common/Icon';
import ChatList from '../components/messages/ChatList';
import ChatThread from '../components/messages/ChatThread';

/** Sohbet seçilmemişken sağ panel: özgün çizim + kısa yönlendirme */
function EmptyPane({ onNew, hasChats }) {
  return (
    <div className="dm-empty">
      <svg className="dm-empty__art" viewBox="0 0 260 190" aria-hidden="true">
        <defs>
          <linearGradient id="dmg1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#c9475b" /><stop offset="1" stopColor="#7a1226" /></linearGradient>
          <linearGradient id="dmg2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#223a6a" /><stop offset="1" stopColor="#0c1730" /></linearGradient>
        </defs>
        <ellipse cx="130" cy="172" rx="96" ry="10" fill="var(--art-c)" />
        {/* kampüs silueti: kubbe + iki minare + sütunlar */}
        <g className="dm-empty__campus" fill="none" stroke="var(--art-a)" strokeWidth="2.2" strokeLinecap="round" opacity=".35">
          <path d="M70 168v-34a26 26 0 0 1 52 0v34M96 108v-8M58 168v-52l3-8 3 8v52M128 168v-52l3-8 3 8v52M52 168h88" />
          <path d="M150 168v-26h56v26M156 142v26M168 142v26M180 142v26M192 142v26M146 142l32-14 32 14" />
        </g>
        <g className="dm-empty__b1">
          <rect x="30" y="34" width="118" height="62" rx="20" fill="url(#dmg2)" />
          <path d="M52 96l-8 18 24-18z" fill="#17294f" />
          <rect x="48" y="52" width="70" height="8" rx="4" fill="#fff" opacity=".85" />
          <rect x="48" y="68" width="46" height="8" rx="4" fill="#fff" opacity=".5" />
        </g>
        <g className="dm-empty__b2">
          <rect x="120" y="72" width="112" height="56" rx="20" fill="url(#dmg1)" />
          <path d="M208 128l8 16-24-16z" fill="#7a1226" />
          <circle cx="152" cy="100" r="6" fill="#fff" /><circle cx="176" cy="100" r="6" fill="#fff" /><circle cx="200" cy="100" r="6" fill="#fff" />
        </g>
        <path className="dm-empty__spark" d="M222 30l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="#f6c95e" />
        <path className="dm-empty__spark dm-empty__spark--2" d="M24 120l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#f6c95e" />
      </svg>
      <h2>{hasChats ? tt('msg.pick') : tt('msg.here')}</h2>
      <p>{tt('msg.hereText')}</p>
      <button type="button" className="btn btn--primary" onClick={onNew}><Icon name="edit" size={17} /> {tt('msg.new')}</button>
      <ul className="dm-empty__tips">
        <li><Icon name="shield" size={15} /> {tt('dm.onlyYouTwo')}</li>
        <li><Icon name="keyboard" size={15} /> <kbd>Enter</kbd> {tt('dm.kbSend')} · <kbd>Shift</kbd>+<kbd>Enter</kbd> {tt('dm.kbNewline')}</li>
        <li><Icon name="smilePlus" size={15} /> {tt('dm.dblHeart')}: ❤️</li>
      </ul>
    </div>
  );
}

/**
 * Mesajlar: solda sohbet listesi, sağda sohbet. Telefonda sohbet tam ekran açılır (geri düğmeli);
 * klavye açılınca görünür alan yüksekliği izlenir, yazma alanı klavyenin üstünde kalır.
 */
export default function MessagesPage() {
  const { personId } = useParams();
  const navigate = useNavigate();
  const { inbox, refreshInbox } = useMessages();
  const searchRef = useRef(null);
  const rootRef = useRef(null);

  useEffect(() => { refreshInbox(); }, [refreshInbox]);

  // Telefon klavyesi: görünür alan yüksekliğini CSS değişkenine yaz
  useEffect(() => {
    const vv = window.visualViewport;
    const el = rootRef.current;
    if (!vv || !el) return undefined;
    const apply = () => {
      el.style.setProperty('--dm-vh', `${Math.round(vv.height)}px`);
      el.style.setProperty('--dm-top', `${Math.round(vv.offsetTop)}px`);
    };
    apply();
    vv.addEventListener('resize', apply);
    vv.addEventListener('scroll', apply);
    return () => { vv.removeEventListener('resize', apply); vv.removeEventListener('scroll', apply); };
  }, []);

  // Telefonda sohbet açıkken sayfa arkada kaymasın
  useEffect(() => {
    if (!personId) return undefined;
    document.documentElement.classList.add('dm-open');
    return () => document.documentElement.classList.remove('dm-open');
  }, [personId]);

  const go = useCallback((id) => navigate(`/mesajlar/${id}`), [navigate]);
  const startNew = useCallback(() => {
    if (personId && window.matchMedia('(max-width: 768px)').matches) navigate('/mesajlar');
    setTimeout(() => searchRef.current?.focus(), 60);
  }, [personId, navigate]);

  return (
    <div className={`dm ${personId ? 'has-thread' : ''}`} ref={rootRef}>
      <ChatList activeId={personId} onPick={go} onNew={startNew} searchRef={searchRef} />
      <div className="dm-main">
        {personId
          ? <ChatThread key={personId} personId={personId} onBack={() => navigate('/mesajlar')} />
          : <EmptyPane onNew={startNew} hasChats={inbox.length > 0} />}
      </div>
    </div>
  );
}
