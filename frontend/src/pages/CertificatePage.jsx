import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

import { locale, t as tt, tj } from '../i18n';
import { tn } from '../i18n/names';
export default function CertificatePage() {
  const { eventId } = useParams();
  const { user } = useAuth();
  const [ev, setEv] = useState(undefined);

  useEffect(() => {
    (async () => {
      const { data: ck } = await supabase.from('event_checkins').select('created_at').eq('event_id', eventId).eq('user_id', user.id).maybeSingle();
      if (!ck) { setEv(null); return; }
      const { data: e } = await supabase.from('events').select('title,event_date,campus,clubs(name)').eq('id', eventId).maybeSingle();
      setEv(e ? { ...e, at: ck.created_at } : null);
    })();
  }, [eventId, user.id]);

  if (ev === undefined) return <div className="card checkin-card"><h2>{tt('common.loading')}</h2></div>;
  if (!ev) return <div className="card checkin-card"><h2>{tt('cert.notFound')}</h2><p className="muted">{tt('cert.notFoundText')}</p><Link to="/etkinlikler" className="btn btn--outline">{tt('nav.events')}</Link></div>;
  const date = new Date(ev.event_date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <>
      <div className="no-print" style={{ textAlign: 'center', marginTop: 12 }}>
        <button type="button" className="btn btn--primary" onClick={() => window.print()}>{tt('cert.print')}</button>
      </div>
      <div className="cert">
        <p>{tn('Fatih Sultan Mehmet Vakıf Üniversitesi').toLocaleUpperCase(locale())} · FSMVÜ SOSYAL AĞ</p>
        <h1>{tt('cert.title')}</h1>
        <p>{tt('cert.this')}</p>
        <h2>{user.name}</h2>
        <p>{tj('cert.line', { date: <strong>{date}</strong>, where: ev.campus ? tt('cert.where', { x: tn(ev.campus) }) : '', by: ev.clubs?.name ? tt('cert.by', { x: ev.clubs.name }) : '' })}</p>
        <h2>“{ev.title}”</h2>
        <p>{tt('cert.attended')}</p>
        <div className="cert__foot"><span>{tt('cert.no')}: {String(eventId).slice(0, 8).toUpperCase()}</span><span>{tt('cert.verified')}: {new Date(ev.at).toLocaleString(locale())}</span></div>
      </div>
    </>
  );
}
