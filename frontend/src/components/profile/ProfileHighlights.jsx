import { useCallback, useEffect, useState } from 'react';
import { useStories } from '../../context/StoriesContext';
import Icon from '../common/Icon';
import HighlightModal, { StoryThumb } from '../story/HighlightModal';

import { t } from '../../i18n';
/** Profildeki öne çıkan hikâyeler şeridi (Instagram). Kendi profilinde "Yeni" ve düzenleme. */
export default function ProfileHighlights({ ownerId, isMe }) {
  const stories = useStories();
  const [list, setList] = useState(null);
  const [edit, setEdit] = useState(null); // { highlight|null }

  const load = useCallback(async () => {
    if (!stories) return;
    setList(await stories.fetchHighlights(ownerId).catch(() => []));
  }, [stories?.fetchHighlights, ownerId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load, stories?.highlightTick]);

  if (!stories || list === null) return null;
  if (!isMe && list.length === 0) return null;

  return (
    <section className="hl-row" aria-label={t('hl.title')}>
      <ul>
        {isMe && (
          <li>
            <button type="button" className="hl-row__item" onClick={() => setEdit({ highlight: null })} aria-label={t('hl.create')}>
              <span className="hl-ring hl-ring--new"><Icon name="plus" size={24} /></span>
              <span className="hl-row__name">{t('common.new')}</span>
            </button>
          </li>
        )}
        {list.map((h) => (
          <li key={h.id} className="hl-row__li">
            <button type="button" className="hl-row__item" onClick={() => (h.stories.length ? stories.openHighlight(h) : setEdit({ highlight: h }))} aria-label={t('hl.watch', { x: h.title })}>
              <span className="hl-ring"><StoryThumb story={h.cover} /></span>
              <span className="hl-row__name">{h.title}</span>
            </button>
            {isMe && (
              <button type="button" className="hl-row__edit" onClick={() => setEdit({ highlight: h })} aria-label={t('hl.edit', { x: h.title })} title={t('common.edit')}>
                <Icon name="edit" size={12} />
              </button>
            )}
          </li>
        ))}
      </ul>
      {isMe && (
        <HighlightModal
          open={Boolean(edit)}
          onClose={() => setEdit(null)}
          mode="edit"
          highlight={edit?.highlight || null}
          ownerId={ownerId}
          onSaved={() => { stories.bumpHighlights(); load(); }}
        />
      )}
    </section>
  );
}
