import { useAuth } from '../../context/AuthContext';
import { useStories } from '../../context/StoriesContext';
import Avatar from '../common/Avatar';
import Icon from '../common/Icon';

/** Akışın en üstündeki hikâye şeridi: "Hikâyen" + hikâyesi olan kişiler (izlenmemişler renkli halkalı). */
export default function StoriesRail() {
  const { user, getUser } = useAuth();
  const { groups, openStories, startCreate } = useStories();
  const mine = groups.find((g) => g.mine);
  const others = groups.filter((g) => !g.mine);

  return (
    <section className="rail rail--stories card" aria-label="Hikâyeler">
      <ul className="rail__list">
        <li>
          <span className="rail__item rail__item--me">
            <span className="rail__wrap">
              {/* Hikâye yalnızca "+" ile eklenir; avatar yalnızca kendi hikâyeni izletir */}
              {mine ? (
                <button type="button" className="rail__ring is-live" onClick={() => openStories(user.id)} aria-label="Hikâyeni izle">
                  <Avatar user={user} size={58} />
                </button>
              ) : (
                <span className="rail__ring rail__ring--me"><Avatar user={user} size={58} /></span>
              )}
              <button type="button" className="rail__plus" onClick={startCreate} aria-label="Hikâye ekle" title="Hikâye ekle"><Icon name="plus" size={13} /></button>
            </span>
            <span className="rail__name">Hikâyen</span>
          </span>
        </li>
        {others.map((g) => {
          const u = getUser(g.authorId);
          return (
            <li key={g.authorId}>
              <button type="button" className="rail__item rail__btn2" onClick={() => openStories(g.authorId)} title={u?.name}>
                <span className={`rail__ring ${g.unseen ? 'is-live' : 'is-seen'}`}><Avatar user={u} size={58} /></span>
                <span className="rail__name">{u?.name?.split(' ')[0]}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
