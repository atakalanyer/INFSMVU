import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import Icon from '../common/Icon';
import Modal from '../common/Modal';

import { t as tt } from '../../i18n';
/** Etkinlik sahibi: QR kodu gösterir, yoklama listesini sayar. */
export default function CheckinPanel({ event, onClose }) {
  const { getUser } = useAuth();
  const [qr, setQr] = useState('');
  const [url, setUrl] = useState('');
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    const { data } = await supabase.from('event_checkins').select('user_id,created_at').eq('event_id', event.id).order('created_at');
    setRows(data || []);
  }, [event.id]);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from('event_checkin_codes').select('code').eq('event_id', event.id).maybeSingle();
      if (error || !data) { setErr(tt('chk.noCode')); return; }
      const link = `${window.location.origin}/yoklama/${event.id}?k=${data.code}`;
      setUrl(link);
      setQr(await QRCode.toDataURL(link, { margin: 1, width: 480 }));
    })();
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [event.id, load]);

  return (
    <Modal open onClose={onClose} title={`Yoklama · ${event.title}`} size="md">
      {err ? <div className="alert alert--error"><Icon name="alert" size={18} /><span>{err}</span></div> : (
        <div className="qr-box">
          {qr && <img src={qr} alt="Yoklama QR kodu" />}
          <p className="muted" style={{ textAlign: 'center' }}>{tt('chk.info')}</p>
          {url && <button type="button" className="btn btn--outline btn--sm" onClick={() => navigator.clipboard?.writeText(url)}>{tt('common.copyLink')}</button>}
        </div>
      )}
      <h3 style={{ marginTop: 12 }}>{tt('chk.attendees', { n: rows.length })}</h3>
      {rows.length === 0 ? <p className="muted">{tt('chk.none')}</p> : (
        <ul className="pos-list">
          {rows.map((r) => <li key={r.user_id}><span><strong>{getUser(r.user_id).name}</strong><small>{new Date(r.created_at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</small></span></li>)}
        </ul>
      )}
    </Modal>
  );
}
