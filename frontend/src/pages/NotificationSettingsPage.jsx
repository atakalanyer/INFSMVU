import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase, errText } from '../lib/supabase';
import usePush from '../hooks/usePush';
import Icon from '../components/common/Icon';

import { useT } from '../i18n';
/** Bildirim grupları → veritabanındaki bildirim türleri (notify() bu türlere bakar). */
const GROUPS = [
  { id: 'likes', icon: 'heart', types: ['post_like', 'comment_like', 'like'] },
  { id: 'comments', icon: 'comment', types: ['post_comment', 'comment'] },
  { id: 'tags', icon: 'users', types: ['post_tag', 'story_mention', 'post_mention'] },
  { id: 'follows', icon: 'userPlus', types: ['follow'] },
  { id: 'messages', icon: 'send', types: ['message', 'team_chat'] },
  { id: 'projects', icon: 'briefcase', types: ['join', 'application', 'application_result'] },
  { id: 'clubs', icon: 'building', types: ['club_join', 'club_result', 'club_announcement', 'event_reminder'] },
];

/** Ayarlar > Bildirimler sekmesinin içeriği (sayfa başlığı SettingsPage'de). */
export default function NotificationSettingsPage() {
  const { user } = useAuth();
  const { t: tx } = useT();
  const push = usePush(user.id);
  const [muted, setMuted] = useState(null); // string[]
  const [emailOn, setEmailOn] = useState(true);
  const [pushOn, setPushOn] = useState(true);
  const [needSql, setNeedSql] = useState(false);
  const [saved, setSaved] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    (async () => {
      const r = await supabase.from('notification_prefs').select('email_on,muted_types,push_on').eq('user_id', user.id).maybeSingle();
      if (r.error) {
        // ek-10 çalışmadıysa yalnızca e-posta tercihi vardır
        setNeedSql(true);
        const r2 = await supabase.from('notification_prefs').select('email_on').eq('user_id', user.id).maybeSingle();
        setEmailOn(r2.data ? r2.data.email_on : true);
        setMuted([]);
        return;
      }
      setEmailOn(r.data ? r.data.email_on : true);
      setPushOn(r.data ? r.data.push_on !== false : true);
      setMuted(r.data?.muted_types || []);
    })();
  }, [user.id]);

  const save = async (patch, revert) => {
    setErr(''); setSaved('');
    const { error } = await supabase.from('notification_prefs').upsert({ user_id: user.id, ...patch, updated_at: new Date().toISOString() });
    if (error) { revert(); setErr(/column|schema cache/i.test(error.message) ? tx('soc.needsSql') : errText(error, tx('common.saveFailed'))); return; }
    setSaved(tx('common.saved'));
    setTimeout(() => setSaved(''), 1600);
  };

  const toggleGroup = (g) => {
    const off = g.types.every((t) => muted.includes(t));
    const next = off ? muted.filter((t) => !g.types.includes(t)) : [...new Set([...muted, ...g.types])];
    const prev = muted;
    setMuted(next);
    save({ muted_types: next }, () => setMuted(prev));
  };
  const toggleEmail = () => { const n = !emailOn; setEmailOn(n); save({ email_on: n }, () => setEmailOn(!n)); };
  const togglePushOn = () => { const n = !pushOn; setPushOn(n); save({ push_on: n }, () => setPushOn(!n)); };

  const pushText = {
    'ios-ekle': tx('nf.push.ios'),
    engelli: tx('nf.push.blocked'),
    ayarsiz: tx('nf.push.unset'),
    kapali: tx('ns.pushOffDevice'),
    acik: tx('nf.push.on'),
    yok: tx('ns.pushUnsupported'),
  }[push.state];

  return (
    <div className="set-notif">
      {saved && <span className="settings__saved" role="status"><Icon name="check" size={14} /> {saved}</span>}
      {needSql && <p className="cmp__warn"><Icon name="alert" size={14} /> {tx('ns.needSql')}</p>}
      {err && <p className="field__error" role="alert">{err}</p>}

      <section className="card settings__card">
        <h2>{tx('ns.where')}</h2>
        <div className="settings__row">
          <span className="settings__ic"><Icon name="bell" size={19} /></span>
          <span className="settings__txt"><strong>{tx('ns.pushDevice')}</strong><small>{pushText}</small>{push.error && <small className="field__error">{push.error}</small>}</span>
          {push.state === 'kapali' && <button type="button" className="btn btn--primary btn--sm" onClick={push.enable} disabled={push.busy}>{tx('ns.on')}</button>}
          {push.state === 'acik' && <button type="button" className="btn btn--outline btn--sm" onClick={push.disable} disabled={push.busy}>{tx('common.close')}</button>}
        </div>
        {!needSql && (
          <label className="settings__row">
            <span className="settings__ic"><Icon name="phone" size={19} /></span>
            <span className="settings__txt"><strong>{tx('ns.pushAll')}</strong><small>{tx('ns.pushAllText')}</small></span>
            <input type="checkbox" role="switch" checked={pushOn} onChange={togglePushOn} />
          </label>
        )}
        <label className="settings__row">
          <span className="settings__ic"><Icon name="mail" size={19} /></span>
          <span className="settings__txt"><strong>{tx('au.st.email')}</strong><small>{tx('ns.emailText')}</small></span>
          <input type="checkbox" role="switch" checked={emailOn} onChange={toggleEmail} />
        </label>
      </section>

      <section className="card settings__card">
        <h2>{tx('ns.what')}</h2>
        {muted === null && <div className="boot-loader boot-loader--inline"><span className="spinner" /></div>}
        {muted !== null && GROUPS.map((g) => {
          const on = !g.types.every((t) => muted.includes(t));
          return (
            <label key={g.id} className="settings__row">
              <span className="settings__ic"><Icon name={g.icon} size={19} /></span>
              <span className="settings__txt"><strong>{tx(`ns.g.${g.id}`)}</strong><small>{tx(`ns.g.${g.id}.text`)}</small></span>
              <input type="checkbox" role="switch" checked={on} onChange={() => toggleGroup(g)} disabled={needSql} aria-label={tx(`ns.g.${g.id}`)} />
            </label>
          );
        })}
        <p className="muted settings__foot"><Icon name="shield" size={13} /> {tx('ns.foot')}</p>
      </section>
    </div>
  );
}
