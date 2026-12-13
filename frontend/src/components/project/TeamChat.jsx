import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, errText } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';

import { t as tt } from '../../i18n';
const PAGE = 100;
const hm = (iso) => new Date(iso).toLocaleString('tr-TR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Proje ekibinin grup sohbeti. Yalnızca takım üyeleri okuyup yazabilir (veritabanı kuralıyla da korunur). */
export default function TeamChat({ project }) {
  const { user, getUser } = useAuth();
  const [msgs, setMsgs] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const listRef = useRef(null);
  const stick = useRef(true);

  const load = useCallback(async () => {
    const { data, error: err } = await supabase
      .from('project_chat_messages').select('*').eq('project_id', project.id)
      .order('id', { ascending: false }).limit(PAGE);
    if (err) setError(errText(err, tt('tc.loadFailed')));
    else { setError(''); setMsgs((data || []).reverse()); }
    setLoading(false);
  }, [project.id]);

  useEffect(() => {
    load();
    const ch = supabase
      .channel(`tchat-${project.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'project_chat_messages', filter: `project_id=eq.${project.id}` },
        (p) => setMsgs((prev) => (prev.some((m) => m.id === p.new.id) ? prev : [...prev, p.new])))
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'project_chat_messages' },
        (p) => setMsgs((prev) => prev.filter((m) => m.id !== p.old.id)))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [project.id, load]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [msgs.length]);

  const onScroll = () => {
    const el = listRef.current;
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const send = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true); setError('');
    const { data, error: err } = await supabase
      .from('project_chat_messages').insert({ project_id: project.id, user_id: user.id, body }).select().single();
    setSending(false);
    if (err) { setError(errText(err, tt('dm.err.send'))); return; }
    stick.current = true;
    setText('');
    setMsgs((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]));
  };

  const remove = async (id) => {
    setMsgs((prev) => prev.filter((m) => m.id !== id));
    await supabase.from('project_chat_messages').delete().eq('id', id);
  };

  return (
    <div className="tchat">
      <div className="tchat__list" ref={listRef} onScroll={onScroll} aria-live="polite">
        {loading && <div className="tchat__empty"><span className="spinner" /></div>}
        {!loading && msgs.length === 0 && !error && (
          <p className="tchat__empty">{tt('tc.empty')}</p>
        )}
        {msgs.map((m) => {
          const mine = m.user_id === user.id;
          const p = getUser(m.user_id);
          return (
            <div key={m.id} className={`tchat__row ${mine ? 'is-mine' : ''}`}>
              {!mine && <Avatar user={p} size={32} />}
              <div className="tchat__bubble">
                {!mine && <Link to={`/profil/${m.user_id}`} className="tchat__name">{p?.name || tt('user.fallbackName')}</Link>}
                <p>{m.body}</p>
                <time>{hm(m.created_at)}</time>
                {mine && (
                  <button type="button" className="tchat__del" onClick={() => remove(m.id)} aria-label={tt('tc.delete')} title={tt('common.delete')}>
                    <Icon name="trash" size={13} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {error && <p className="field__error" role="alert">{error}</p>}
      <form className="tchat__form" onSubmit={send}>
        <input
          value={text} onChange={(e) => setText(e.target.value)} maxLength={2000}
          placeholder={tt('tc.ph')} aria-label={tt('tc.aria')}
        />
        <button type="submit" className="btn btn--primary btn--sm" disabled={!text.trim() || sending}>
          <Icon name="send" size={16} /> {tt('common.send')}
        </button>
      </form>
    </div>
  );
}
