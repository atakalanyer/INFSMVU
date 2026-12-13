import { useState } from 'react';
import { useSocial } from '../../context/SocialContext';

import { t, tc } from '../../i18n';
/** Gönderideki anket: oy verince yüzdeler görünür; oy değiştirilemez. */
export default function PostPoll({ post }) {
  const { polls, votePoll } = useSocial();
  const [err, setErr] = useState('');
  const st = polls[post.id];
  const counts = st?.counts || post.poll.options.map(() => 0);
  const total = counts.reduce((a, b) => a + b, 0);
  const voted = st?.mine != null;
  const vote = async (i) => {
    setErr('');
    try { await votePoll(post.id, i); } catch (e) { setErr(e.message); }
  };
  return (
    <div className="poll" role="group" aria-label={`Anket: ${post.poll.q}`}>
      <strong className="poll__q">{post.poll.q}</strong>
      <ul>
        {post.poll.options.map((o, i) => {
          const pct = total ? Math.round((counts[i] / total) * 100) : 0;
          return (
            <li key={i}>
              {voted ? (
                <div className={`poll__res ${st.mine === i ? 'is-mine' : ''}`}>
                  <i style={{ width: `${pct}%` }} />
                  <span>{o}{st.mine === i ? ' ✓' : ''}</span>
                  <b>%{pct}</b>
                </div>
              ) : (
                <button type="button" className="poll__opt" onClick={() => vote(i)}>{o}</button>
              )}
            </li>
          );
        })}
      </ul>
      <small className="muted">{tc('poll.votes', total)}{voted ? '' : ` · ${t('poll.voteToSee')}`}</small>
      {err && <p className="field__error" role="alert">{err}</p>}
    </div>
  );
}
