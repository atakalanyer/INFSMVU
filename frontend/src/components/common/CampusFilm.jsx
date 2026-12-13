import { useState } from 'react';
import Icon from './Icon';
import Modal from './Modal';
import { CAMPUS_FILM } from '../../config/campusMedia';

import { t } from '../../i18n';
const embed = (autoplay, id = CAMPUS_FILM.id) =>
  `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1${autoplay ? '&autoplay=1' : ''}`;

/** Resmi tanıtım filmi: önizleme resmi, tıklayınca oynatır (sayfa yüklenirken YouTube'u indirmez). */
export function CampusFilmPlayer({ videoId = CAMPUS_FILM.id, title = CAMPUS_FILM.title }) {
  const [on, setOn] = useState(false);
  return (
    <div className="film">
      {on ? (
        <iframe
          className="film__frame"
          src={embed(true, videoId)}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
        />
      ) : (
        <button type="button" className="film__poster" onClick={() => setOn(true)} aria-label={t('film.play', { x: title })}>
          <img src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`} alt="" referrerPolicy="no-referrer" loading="lazy" onError={(e) => { e.currentTarget.style.visibility = "hidden"; }} />
          <span className="film__play"><Icon name="play" size={30} /></span>
          <span className="film__label">{title}</span>
        </button>
      )}
      <a className="film__link" href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noopener noreferrer">
        {t('film.youtube')}
      </a>
    </div>
  );
}

/** Giriş sayfasındaki "Tanıtım filmini izle" düğmesi + açılır pencere. */
export default function CampusFilmButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="auth__film-btn" onClick={() => setOpen(true)}>
        <Icon name="play" size={16} /> {t('film.watch')}
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={CAMPUS_FILM.title} size="lg">
        {open && <CampusFilmPlayer />}
      </Modal>
    </>
  );
}
