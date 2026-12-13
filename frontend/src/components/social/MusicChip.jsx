import { useEffect } from 'react';
import Icon from '../common/Icon';
import { pauseClip, playClip, useClipPlaying } from '../../utils/audioBus';
import { markUserPaused, setFeedSound, useFeedSound } from '../../utils/feedSound';

import { t } from '../../i18n';
/**
 * Gönderiye/hikâyeye eklenmiş şarkıyı gösterir: kapak, ad, sanatçı, oynat/duraklat.
 * Dokununca 30 saniyelik resmî önizleme çalar (aynı anda tek şarkı).
 * auto: akışta kendiliğinden çalan şarkı (ses aç/kapat düğmesi görünür).
 * onRemove verilirse (oluştururken) kaldırma düğmesi çıkar.
 */
export default function MusicChip({ music, who, onRemove, auto = false, className = '' }) {
  const playing = useClipPlaying(who);
  const { soundOn } = useFeedSound();
  useEffect(() => () => pauseClip(who), [who]);
  if (!music) return null;
  const toggle = () => {
    if (playing) { pauseClip(who); if (auto) markUserPaused(who, true); return; }
    if (auto) markUserPaused(who, false);
    playClip(music.preview, who, { loop: true });
  };
  const flipSound = () => {
    const next = !soundOn;
    setFeedSound(next);
    if (!next) pauseClip(who);
  };
  return (
    <div className={`mchip ${playing ? 'is-playing' : ''} ${className}`}>
      <button type="button" className="mchip__main" onClick={toggle} aria-pressed={playing} aria-label={`${playing ? t('music.pause') : t('music.play')}: ${music.title} – ${music.artist}`}>
        <span className="mchip__art">
          {music.artwork ? <img src={music.artwork} alt="" loading="lazy" /> : <Icon name="sparkles" size={18} />}
          <span className="mchip__state"><Icon name={playing ? 'pause' : 'play'} size={14} filled={!playing} /></span>
        </span>
        <span className="mchip__text">
          <strong>{music.title}</strong>
          <small>{music.artist}</small>
        </span>
        <span className="mchip__eq" aria-hidden="true"><i /><i /><i /><i /></span>
      </button>
      {auto && (
        <button
          type="button"
          className={`mchip__snd ${soundOn ? 'is-on' : ''}`}
          onClick={flipSound}
          aria-pressed={soundOn}
          aria-label={soundOn ? t('music.autoOff') : t('music.autoOn')}
          title={soundOn ? t('music.autoIsOn') : t('music.autoIsOff')}
        >
          <Icon name={soundOn ? 'volume' : 'volumeOff'} size={17} />
        </button>
      )}
      {onRemove && <button type="button" className="mchip__x" onClick={onRemove} aria-label={t('music.remove')}><Icon name="x" size={15} /></button>}
    </div>
  );
}
