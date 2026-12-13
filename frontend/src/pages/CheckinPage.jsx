import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Icon from '../components/common/Icon';

import { t as tt } from '../i18n';
export default function CheckinPage() {
  const { eventId } = useParams();
  const [params] = useSearchParams();
  const [state, setState] = useState({ phase: 'loading' });

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.rpc('event_checkin', { p_event: eventId, p_code: params.get('k') || '' });
      if (error) setState({ phase: 'error', msg: error.message });
      else setState({ phase: 'ok', info: data });
    })();
  }, [eventId, params]);

  return (
    <div className="card checkin-card">
      {state.phase === 'loading' && <h2>{tt('chk.loading')}</h2>}
      {state.phase === 'error' && (<><Icon name="alert" size={36} /><h2>{tt('chk.failed')}</h2><p className="muted">{state.msg}</p><Link to="/etkinlikler" className="btn btn--outline">{tt('chk.back')}</Link></>)}
      {state.phase === 'ok' && (
        <>
          <Icon name="check" size={40} />
          <h2>{tt('chk.ok')} ✅</h2>
          <p><strong>{state.info?.title}</strong></p>
          <Link to={`/belge/${eventId}`} className="btn btn--primary"><Icon name="award" size={16} /> {tt('chk.seeCert')}</Link>
          <Link to="/etkinlikler" className="btn btn--outline">{tt('chk.back')}</Link>
        </>
      )}
    </div>
  );
}
