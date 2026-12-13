import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../common/Icon';

const ICON = { success: 'circleCheck', error: 'alertCircle', info: 'info' };

/** Sitenin ortak bildirim balonları (en fazla 3, en yenisi altta). */
export default function ToastHost() {
  const [list, setList] = useState([]);
  useEffect(() => {
    const timers = new Map();
    const on = (e) => {
      const t = e.detail;
      setList((l) => [...l.filter((x) => x.message !== t.message), t].slice(-3));
      timers.set(t.id, setTimeout(() => setList((l) => l.map((x) => (x.id === t.id ? { ...x, leaving: true } : x))), t.duration));
      timers.set(`${t.id}r`, setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), t.duration + 300));
    };
    window.addEventListener('toast:goster', on);
    return () => { window.removeEventListener('toast:goster', on); timers.forEach((x) => clearTimeout(x)); };
  }, []);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={`toast toast--${t.type} ${t.leaving ? 'is-leaving' : ''}`}>
          <Icon name={ICON[t.type] || 'info'} size={19} />
          <span>{t.message}</span>
          {t.action && <Link to={t.action.to} className="toast__act" onClick={() => setList((l) => l.filter((x) => x.id !== t.id))}>{t.action.label}</Link>}
        </div>
      ))}
    </div>
  );
}
