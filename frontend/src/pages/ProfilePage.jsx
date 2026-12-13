import { useCallback, useEffect, useMemo, useState } from 'react';
import CountUp from '../components/common/CountUp';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { usePosts } from '../context/PostsContext';
import { useClub } from '../context/ClubContext';
import { useStories } from '../context/StoriesContext';
import { useMessages } from '../context/MessagesContext';
import { supabase } from '../lib/supabase';
import { PROFILE_COLUMNS, PROJECT_SELECT, toProject } from '../lib/mappers';
import { useFounderTitle } from '../lib/founders';
import Avatar from '../components/common/Avatar';
import Icon from '../components/common/Icon';
import Modal from '../components/common/Modal';
import RoleBadge from '../components/common/RoleBadge';
import FounderBadge from '../components/common/FounderBadge';
import ShareDialog from '../components/common/ShareDialog';
import ActionSheet from '../components/common/ActionSheet';
import ConfirmDialog from '../components/common/ConfirmDialog';
import ProjectCard from '../components/explore/ProjectCard';
import EditProfileModal from '../components/profile/EditProfileModal';
import ProfileSections from '../components/profile/ProfileSections';
import ProfileHighlights from '../components/profile/ProfileHighlights';
import { computeBadges } from '../components/profile/ProfileExtras';
import ProfilePosts from '../components/social/ProfilePosts';
import { FollowButton, FollowListModal, FollowSuggestions } from '../components/social/FollowKit';
import { tTr, useT } from '../i18n';
import { tn } from '../i18n/names';

const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

function Cover({ src }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`pf-cover ${!src || failed ? 'pf-cover--fallback' : ''}`}>
      {src && !failed && <img src={src} alt="" onError={() => setFailed(true)} />}
    </div>
  );
}

function ReportUser({ open, onClose, person }) {
  const { reportTarget } = useMessages();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const { t } = useT();
  // Neden metni yöneticiye TÜRKÇE kaydedilir (tTr); ekranda seçili dilde gösterilir
  const REASONS = ['fake', 'harass', 'content', 'spam', 'other'];
  useEffect(() => { if (open) { setReason(''); setNote(''); } }, [open]);
  const send = async (e) => {
    e.preventDefault();
    if (!reason) return;
    setBusy(true);
    try { await reportTarget('user', person.id, [tTr(`report.user.${reason}`), note.trim()].filter(Boolean).join(' — ').slice(0, 480)); setNote('ok'); }
    catch (err) { setNote(err.message); }
    setBusy(false);
  };
  return (
    <Modal open={open} onClose={onClose} title={t('report.userTitle', { ad: person.name })} size="sm">
      {note === 'ok' ? (
        <div className="report-form"><p>{t('report.sent')}</p><div className="modal__actions"><button type="button" className="btn btn--primary" onClick={onClose}>{t('common.ok')}</button></div></div>
      ) : (
        <form className="report-form" onSubmit={send}>
          <div className="report-form__list" role="radiogroup">
            {REASONS.map((r) => (
              <label key={r} className={`report-form__opt ${reason === r ? 'is-on' : ''}`}><input type="radio" name="rpu" checked={reason === r} onChange={() => setReason(r)} /><span>{t(`report.user.${r}`)}</span></label>
            ))}
          </div>
          <textarea rows={3} maxLength={300} value={note.startsWith('ok') ? '' : note} onChange={(e) => setNote(e.target.value)} placeholder={t('report.notePh')} aria-label={t('report.note')} />
          <div className="modal__actions">
            <button type="button" className="btn btn--outline" onClick={onClose}>{t('common.cancel')}</button>
            <button type="submit" className="btn btn--primary" disabled={!reason || busy}>{t('common.send')}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export default function ProfilePage() {
  const { userId } = useParams();
  const { user: me, getUser, cacheProfiles } = useAuth();
  const stories = useStories();
  const { fetchUserProjects } = usePosts();
  const { clubs } = useClub();
  const { blocked, blockUser, unblockUser } = useMessages();
  const navigate = useNavigate();
  const { t, tc } = useT();
  const [searchParams, setSearchParams] = useSearchParams();

  const profile = userId ? getUser(userId) : me;
  const profileId = profile?.id;
  const isMe = profileId === me.id;
  const founder = useFounderTitle(profileId);

  const [ownedList, setOwnedList] = useState([]);
  const [joinedList, setJoinedList] = useState([]);
  const [counts, setCounts] = useState({ followers: 0, following: 0, base: false });
  const [followsMe, setFollowsMe] = useState(false);
  const [mutual, setMutual] = useState({ ids: [], total: 0 });
  const [extra, setExtra] = useState({ location: '', website: '' });
  const [checkins, setCheckins] = useState([]);
  const [postCount, setPostCount] = useState({ n: 0, more: false });
  const [tab, setTab] = useState('posts');
  const [list, setList] = useState(null); // followers | following
  const [menu, setMenu] = useState(false);
  const [share, setShare] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [askBlock, setAskBlock] = useState(false);
  const [bioMore, setBioMore] = useState(false);
  const [note, setNote] = useState('');
  const [editing, setEditing] = useState(() => !userId && searchParams.get('duzenle') === '1');

  useEffect(() => { if (!userId && searchParams.get('duzenle') === '1') setEditing(true); }, [userId, searchParams]);
  useEffect(() => { setTab(!userId && searchParams.get('sekme') === 'kaydedilenler' ? 'saved' : 'posts'); setBioMore(false); }, [profileId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Projeler
  useEffect(() => {
    if (!profileId || profile.placeholder) return undefined;
    let alive = true;
    (async () => {
      const mine = await fetchUserProjects(profileId);
      const { data: rows } = await supabase.from('project_team').select('project_id').eq('user_id', profileId);
      const ids = (rows || []).map((r) => r.project_id).filter((id) => !mine.some((p) => p.id === id));
      let joined = [];
      if (ids.length) {
        const { data } = await supabase.from('projects').select(PROJECT_SELECT).in('id', ids);
        joined = (data || []).map(toProject);
      }
      if (alive) { setOwnedList(mine); setJoinedList(joined); }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, profile?.placeholder]);

  // Takip sayıları, beni takip ediyor mu, ortak bağlantılar, ek profil alanları, etkinlik katılımları
  const loadSocial = useCallback(async () => {
    if (!profileId) return;
    const [a, b, c, d, e, f] = await Promise.all([
      supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', profileId),
      supabase.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', profileId),
      isMe ? { data: [] } : supabase.from('follows').select('follower_id').eq('follower_id', profileId).eq('following_id', me.id),
      supabase.from('profiles').select('location,website').eq('id', profileId).maybeSingle(),
      isMe ? { data: [] } : supabase.rpc('mutual_followers', { target: profileId, lim: 3 }),
      supabase.from('event_checkins').select('event_id,created_at,events(id,title,event_date)').eq('user_id', profileId),
    ]);
    setCounts({ followers: a.count || 0, following: b.count || 0, base: true });
    setFollowsMe(Boolean(c.data?.length));
    setExtra(d.error || !d.data ? { location: '', website: '' } : { location: d.data.location || '', website: d.data.website || '' });
    const mrows = e.error ? [] : e.data || [];
    if (mrows.length) {
      const { data: profs } = await supabase.from('profiles').select(PROFILE_COLUMNS).in('id', mrows.map((r) => r.id));
      cacheProfiles(profs || []);
    }
    setMutual({ ids: mrows.map((r) => r.id), total: mrows[0]?.total || 0 });
    setCheckins(f.data || []);
  }, [profileId, isMe, me.id, cacheProfiles]);
  useEffect(() => { loadSocial(); }, [loadSocial]);

  const { owned, joined, totalLikes } = useMemo(() => ({
    owned: ownedList, joined: joinedList, totalLikes: ownedList.reduce((sum, p) => sum + p.likes, 0),
  }), [ownedList, joinedList]);

  if (!profile || (profile.placeholder && !isMe)) {
    return (
      <div className="empty card">
        <span className="empty__icon"><Icon name="user" size={28} /></span>
        <h3>{t('prof.notFound')}</h3>
        <p>{t('prof.notFoundText')}</p>
        <Link to="/" className="btn btn--primary btn--sm">{t('prof.backToFeed')}</Link>
      </div>
    );
  }

  const links = profile.links || {};
  const profileClub = clubs.find((c) => c.ownerId === profile.id);
  const isBlocked = blocked.includes(profile.id);
  const storyGroup = stories?.groups.find((x) => x.authorId === profile.id);
  const badges = computeBadges({ founder, owned: owned.length, joined: joined.length, likes: totalLikes, checkins: checkins.length });
  const bio = profile.bio || '';
  const longBio = bio.length > 220 || bio.split('\n').length > 4;
  const url = `${window.location.origin}/profil/${profile.id}`;
  const projectsN = owned.length + joined.length;
  const tabs = [
    { id: 'posts', label: t('prof.tab.posts'), icon: 'grid' },
    { id: 'about', label: t('prof.tab.about'), icon: 'user' },
    { id: 'projects', label: t('prof.tab.projects'), icon: 'briefcase', n: projectsN },
    { id: 'tagged', label: t('prof.tab.tagged'), icon: 'users' },
    ...(isMe ? [{ id: 'saved', label: t('prof.tab.saved'), icon: 'bookmark' }] : []),
  ];
  const closeEdit = () => {
    setEditing(false);
    if (searchParams.has('duzenle')) setSearchParams({}, { replace: true });
    loadSocial();
  };
  const copyLink = async () => {
    try { await navigator.clipboard.writeText(url); setNote(t('prof.linkCopied')); } catch { setNote(url); }
    setTimeout(() => setNote(''), 3000);
  };
  const doBlock = async () => {
    try {
      if (isBlocked) await unblockUser(profile.id); else await blockUser(profile.id);
      setNote(isBlocked ? t('prof.unblocked') : t('prof.blocked'));
    } catch (e) { setNote(e.message); }
    setAskBlock(false);
    setTimeout(() => setNote(''), 4000);
  };
  // Takip sayısını anında güncelle (takip et / bırak)
  const onFollowChange = (now) => setCounts((c) => ({ ...c, followers: Math.max(0, c.followers + (now ? 1 : -1)) }));

  return (
    <div className="pf">
      {/* =============================== Başlık kartı =============================== */}
      <section className="card pf-head">
        <Cover src={profile.cover} />
        <div className="pf-head__body">
          <div className="pf-head__top">
            <div className="pf-avatar">
              {storyGroup ? (
                <button type="button" className={`pf-avatar__ring ${storyGroup.unseen || storyGroup.mine ? 'is-live' : 'is-seen'}`} onClick={() => stories.openStories(profile.id)} aria-label={t('prof.watchStory', { ad: profile.name })}>
                  <Avatar user={profile} size={132} />
                </button>
              ) : (
                <span className="pf-avatar__ring"><Avatar user={profile} size={132} /></span>
              )}
              {isMe && stories?.startCreate && (
                <button type="button" className="pf-avatar__add" onClick={stories.startCreate} aria-label={t('prof.addStory')} title={t('prof.addStory')}>
                  <Icon name="plus" size={16} />
                </button>
              )}
            </div>

            <ul className="pf-stats" aria-label={t('prof.stats')}>
              <li><button type="button" onClick={() => setTab('posts')}><strong><CountUp value={postCount.n} duration={800} />{postCount.more ? '+' : ''}</strong><span>{tc('prof.lblPosts', postCount.n)}</span></button></li>
              <li><button type="button" onClick={() => setList('followers')}><strong><CountUp value={counts.followers} duration={800} /></strong><span>{tc('prof.lblFollowers', counts.followers)}</span></button></li>
              <li><button type="button" onClick={() => setList('following')}><strong><CountUp value={counts.following} duration={800} /></strong><span>{t('prof.statFollowing')}</span></button></li>
              <li><button type="button" onClick={() => setTab('projects')}><strong><CountUp value={projectsN} duration={800} /></strong><span>{tc('prof.lblProjects', projectsN)}</span></button></li>
            </ul>
          </div>

          <div className="pf-id">
            <h1>{profile.name} <FounderBadge userId={profile.id} /></h1>
            <div className="pf-id__badges">
              <RoleBadge role={profile.role} />
              {!isMe && followsMe && <span className="pf-pill">{t('prof.followsYou')}</span>}
            </div>
            {profile.headline && <p className="pf-id__headline">{profile.headline}</p>}
            <p className="pf-id__meta">
              {[profile.department, profile.year].filter(Boolean).length > 0 && <span><Icon name="graduation" size={15} /> {[tn(profile.department), tn(profile.year)].filter(Boolean).join(' · ')}</span>}
              {profile.faculty && <span>{tn(profile.faculty)}</span>}
              {extra.location && <span><Icon name="mapPin" size={14} /> {extra.location}</span>}
              {profileClub && <span><Icon name="building" size={14} /> <Link to={`/kulup/${profileClub.id}`}>{profileClub.name}</Link></span>}
            </p>
            {bio && (
              <p className="pf-id__bio">
                {longBio && !bioMore ? `${bio.slice(0, 220).trimEnd()}… ` : bio}
                {longBio && <button type="button" className="link-btn" onClick={() => setBioMore((v) => !v)}>{bioMore ? ` ${t('prof.bioLess')}` : ` ${t('prof.bioMore')}`}</button>}
              </p>
            )}
            {(extra.website || links.linkedin || links.github) && (
              <p className="pf-id__links">
                {extra.website && <a href={extra.website} target="_blank" rel="noopener noreferrer nofollow"><Icon name="link" size={14} /> {host(extra.website)}</a>}
                {links.linkedin && <a href={links.linkedin} target="_blank" rel="noopener noreferrer nofollow"><Icon name="linkedin" size={14} /> LinkedIn</a>}
                {links.github && <a href={links.github} target="_blank" rel="noopener noreferrer nofollow"><Icon name="link" size={14} /> GitHub</a>}
              </p>
            )}
            {!isMe && mutual.total > 0 && (
              <button type="button" className="pf-mutual" onClick={() => setList('followers')}>
                <span className="pf-mutual__avs">{mutual.ids.map((id) => <Avatar key={id} user={getUser(id)} size={22} />)}</span>
                <span>{mutual.total > mutual.ids.length ? t('prof.mutualMore', { ad: mutual.ids.map((id) => getUser(id).name.split(' ')[0]).join(', '), n: mutual.total - mutual.ids.length }) : t('prof.mutual', { ad: mutual.ids.map((id) => getUser(id).name.split(' ')[0]).join(', ') })}</span>
              </button>
            )}
          </div>

          <div className="pf-cta">
            {isMe ? (
              <>
                <button type="button" className="btn btn--primary" onClick={() => setEditing(true)}><Icon name="edit" size={16} /> {t('prof.edit')}</button>
                <Link className="btn btn--outline" to="/gonderi-ekle"><Icon name="plus" size={16} /> {t('prof.addPost')}</Link>
                <button type="button" className="btn btn--outline pf-cta__icon" onClick={() => setShare(true)} aria-label={t('prof.share')}><Icon name="share" size={16} /></button>
                <Link className="btn btn--outline pf-cta__icon" to="/ayarlar/bildirimler" aria-label={t('prof.notifSettings')} title={t('prof.notifSettings')}><Icon name="bell" size={16} /></Link>
              </>
            ) : isBlocked ? (
              <button type="button" className="btn btn--outline" onClick={() => setAskBlock(true)}><Icon name="ban" size={16} /> {t('prof.unblock')}</button>
            ) : (
              <>
                <FollowButton userId={profile.id} size="md" onChange={onFollowChange} />
                <Link className="btn btn--outline" to={`/mesajlar/${profile.id}`}><Icon name="send" size={16} /> {t('prof.message')}</Link>
                <button type="button" className="btn btn--outline pf-cta__icon" onClick={() => setMenu(true)} aria-label={t('prof.moreOptions')}><Icon name="more" size={18} /></button>
              </>
            )}
          </div>
          {note && <p className="spost__note" role="status">{note}</p>}
        </div>

        <ProfileHighlights ownerId={profile.id} isMe={isMe} />
      </section>

      {/* =============================== Gövde =============================== */}
      <div className="pf-layout">
        <div className="pf-main">
          <div className="pf-tabs" role="tablist" aria-label={t('prof.sections')}>
            {tabs.map((tb) => (
              <button key={tb.id} type="button" role="tab" aria-selected={tab === tb.id} className={tab === tb.id ? 'is-on' : ''} onClick={() => setTab(tb.id)}>
                <Icon name={tb.icon} size={16} /> <span>{tb.label}</span>{tb.n > 0 && <small>{tb.n}</small>}
              </button>
            ))}
          </div>

          {tab === 'posts' && <ProfilePosts key={`own-${profile.id}`} profileId={profile.id} isMe={isMe} source="own" onCount={(n, more) => setPostCount({ n, more })} />}
          {tab === 'tagged' && <ProfilePosts key={`tag-${profile.id}`} profileId={profile.id} isMe={isMe} source="tagged" />}
          {tab === 'saved' && isMe && <ProfilePosts key="saved" profileId={profile.id} isMe source="saved" />}

          {tab === 'about' && (
            <div className="pf-about">
              <section className="card pf-card">
                <header className="pf-card__head"><h2>{t('prof.tab.about')}</h2>{isMe && <button type="button" className="icon-btn" onClick={() => setEditing(true)} aria-label={t('prof.editAbout')}><Icon name="edit" size={18} /></button>}</header>
                {bio ? <p className="pf-card__text">{bio}</p> : <p className="muted pf-card__empty">{isMe ? t('prof.bioEmptyMe') : t('prof.bioEmpty')}</p>}
              </section>
              <ProfileSections userId={profile.id} isMe={isMe} />
              <section className="card pf-card">
                <header className="pf-card__head"><h2>{t('prof.skills')}</h2>{isMe && <button type="button" className="icon-btn" onClick={() => setEditing(true)} aria-label={t('prof.editSkills')}><Icon name="edit" size={18} /></button>}</header>
                {profile.skills?.length ? (
                  <ul className="pf-skills">
                    {profile.skills.map((s) => <li key={s}><Link to={`/kesfet?skill=${encodeURIComponent(s)}`} className="tag tag--solid">{tn(s)}</Link></li>)}
                  </ul>
                ) : <p className="muted pf-card__empty">{isMe ? t('prof.skillsEmptyMe') : t('prof.skillsEmpty')}</p>}
                {profile.interests?.length > 0 && (
                  <>
                    <h3 className="pf-card__sub">{t('prof.interests')}</h3>
                    <ul className="pf-skills">{profile.interests.map((i) => <li key={i}><span className="tag tag--soft">{i}</span></li>)}</ul>
                  </>
                )}
              </section>
              {badges.length > 0 && (
                <section className="card pf-card">
                  <header className="pf-card__head"><h2>{t('prof.badges')}</h2></header>
                  <div className="badge-row">{badges.map((b) => <span key={b.id} className="user-badge"><Icon name={b.icon} size={14} /> {b.label}</span>)}</div>
                </section>
              )}
              {isMe && checkins.length > 0 && (
                <section className="card pf-card">
                  <header className="pf-card__head"><h2>{t('prof.certificates')}</h2></header>
                  <ul className="pos-list">
                    {checkins.map((c) => c.events && (
                      <li key={c.event_id}>
                        <span><strong>{c.events.title}</strong><small>{c.events.event_date}</small></span>
                        <Link className="btn btn--outline btn--sm" to={`/belge/${c.event_id}`}>{t('prof.certificate')}</Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}

          {tab === 'projects' && (
            <div className="pf-about">
              <section>
                <h2 className="section-title">{isMe ? t('prof.myProjects') : t('prof.theirProjects')} <span>{owned.length}</span></h2>
                {owned.length === 0 ? (
                  <div className="empty card">
                    <span className="empty__icon"><Icon name="briefcase" size={28} /></span>
                    <h3>{t('prof.noProjects')}</h3>
                    <p>{isMe ? t('prof.noProjectsMe') : t('prof.noProjectsThem')}</p>
                    {isMe && <Link to="/yeni-proje" className="btn btn--primary btn--sm">{t('prof.newProject')}</Link>}
                  </div>
                ) : <div className="project-grid">{owned.map((p) => <ProjectCard key={p.id} project={p} />)}</div>}
              </section>
              {joined.length > 0 && (
                <section>
                  <h2 className="section-title">{t('prof.joinedProjects')} <span>{joined.length}</span></h2>
                  <div className="project-grid">{joined.map((p) => <ProjectCard key={p.id} project={p} />)}</div>
                </section>
              )}
            </div>
          )}
        </div>

        <aside className="pf-side">
          {profile.skills?.length > 0 && tab !== 'about' && (
            <section className="card pf-card">
              <header className="pf-card__head"><h2>{t('prof.topSkills')}</h2></header>
              <ul className="pf-skills">{profile.skills.slice(0, 8).map((s) => <li key={s}><Link to={`/kesfet?skill=${encodeURIComponent(s)}`} className="tag tag--solid">{tn(s)}</Link></li>)}</ul>
              {profile.skills.length > 8 && <button type="button" className="link-btn" onClick={() => setTab('about')}>{t('prof.allSkills', { n: profile.skills.length })}</button>}
            </section>
          )}
          {badges.length > 0 && tab !== 'about' && (
            <section className="card pf-card">
              <header className="pf-card__head"><h2>{t('prof.badges')}</h2></header>
              <div className="badge-row">{badges.map((b) => <span key={b.id} className="user-badge"><Icon name={b.icon} size={14} /> {b.label}</span>)}</div>
            </section>
          )}
          <FollowSuggestions limit={5} title={isMe ? t('prof.suggestions') : t('prof.similar')} exclude={[profile.id]} />
        </aside>
      </div>

      <FollowListModal open={Boolean(list)} onClose={() => setList(null)} userId={profile.id} kind={list || 'followers'} />
      <ShareDialog open={share} onClose={() => setShare(false)} url={url} title={`${profile.name} · FSMVÜ Sosyal Ağ`} text={profile.headline || t('prof.shareText')} />
      <ActionSheet
        open={menu}
        onClose={() => setMenu(false)}
        title={profile.name}
        items={[
          { key: 'share', label: t('prof.shareDots'), icon: 'share', onClick: () => setShare(true) },
          { key: 'copy', label: t('prof.copyLink'), icon: 'link', onClick: copyLink },
          { key: 'msg', label: t('prof.sendMessage'), icon: 'send', onClick: () => navigate(`/mesajlar/${profile.id}`) },
          { key: 'report', label: t('prof.report'), icon: 'flag', danger: true, onClick: () => setReporting(true) },
          { key: 'block', label: isBlocked ? t('prof.unblock') : t('prof.block'), icon: 'ban', danger: !isBlocked, onClick: () => setAskBlock(true) },
        ]}
      />
      <ReportUser open={reporting} onClose={() => setReporting(false)} person={profile} />
      <ConfirmDialog
        open={askBlock}
        danger={!isBlocked}
        title={isBlocked ? t('prof.unblockTitle', { ad: profile.name }) : t('prof.blockTitle', { ad: profile.name })}
        message={isBlocked ? t('prof.unblockText') : t('prof.blockText')}
        confirmLabel={isBlocked ? t('prof.unblock') : t('prof.block')}
        onConfirm={doBlock}
        onCancel={() => setAskBlock(false)}
      />
      {isMe && <EditProfileModal open={editing} onClose={closeEdit} profile={profile} extra={extra} />}
    </div>
  );
}
