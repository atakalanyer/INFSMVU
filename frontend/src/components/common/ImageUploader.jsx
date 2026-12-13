import { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { checkImageFile, importAvatar, randomAvatarUrl, uploadBlob, uploadRandomCover } from '../../utils/images';
import Icon from './Icon';
import PhotoCropEditor from './PhotoCropEditor';

import { t as tt } from '../../i18n';
/**
 * Fotoğraf yükleme: dosya seç / sürükle-bırak + "Rastgele seç" düğmesi.
 *  - value: mevcut görsel adresi, onChange(url|''): yeni adres
 *  - bucket: 'avatars' | 'covers' | 'media'
 *  - variant: 'avatar' (yuvarlak) | 'wide' (geniş kapak)
 *  - aspect: kırpma oranı (en/boy). Varsayılan: avatar 1, wide 3. Fotoğraf seçilince Instagram tarzı konumlandırma açılır.
 */
export default function ImageUploader({ label, value, onChange, bucket = 'media', variant = 'wide', random = true, hint, height = 150, randomKind, aspect, outWidth }) {
  const { user } = useAuth();
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [drag, setDrag] = useState(false);
  const [crop, setCrop] = useState(null); // { source }
  const ratio = aspect || (variant === 'avatar' ? 1 : 3);
  const outW = outWidth || (variant === 'avatar' ? 512 : ratio >= 2.5 ? 1500 : 1280);
  const kind = randomKind || (variant === 'avatar' ? 'avatar' : 'cover');

  const run = async (fn) => {
    setBusy(true); setError('');
    try { onChange(await fn()); } catch (e) { setError(e.message || tt('img.uploadFailed')); } finally { setBusy(false); }
  };

  const pick = (file) => {
    if (!file) return;
    try { checkImageFile(file); setError(''); setCrop({ source: file }); } catch (e) { setError(e.message); }
  };
  const finishCrop = async (blob) => {
    const url = await uploadBlob(blob, bucket, user.id);
    onChange(url);
    setCrop(null);
  };
  const randomize = () =>
    run(() => (kind === 'avatar' ? importAvatar(randomAvatarUrl(), user.id) : uploadRandomCover(bucket, user.id, variant === 'wide' ? { width: 1200, height: 400 } : undefined)));

  return (
    <div className={`imgup imgup--${variant}`}>
      {label && <span className="imgup__label">{label}</span>}
      <div
        className={`imgup__drop ${drag ? 'is-drag' : ''} ${busy ? 'is-busy' : ''}`}
        style={variant === 'wide' ? { aspectRatio: String(ratio), maxWidth: ratio < 2 ? 420 : undefined } : undefined}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); }}
      >
        {value ? (
          <img src={value} alt="" />
        ) : (
          <button type="button" className="imgup__empty" onClick={() => inputRef.current?.click()}>
            <Icon name={variant === 'avatar' ? 'camera' : 'image'} size={26} />
            <span>{variant === 'avatar' ? tt('np.addPhoto') : tt('img.dragOrPick')}</span>
          </button>
        )}
        {busy && <span className="imgup__busy"><span className="spinner" /></span>}
      </div>
      <div className="imgup__actions">
        <button type="button" className="btn btn--outline btn--sm" onClick={() => inputRef.current?.click()} disabled={busy}>
          <Icon name="upload" size={15} /> {value ? tt('img.change') : tt('img.upload')}
        </button>
        {random && (
          <button type="button" className="btn btn--outline btn--sm" onClick={randomize} disabled={busy}>
            <Icon name="shuffle" size={15} /> {tt('img.random')}
          </button>
        )}
        {value && (
          <button type="button" className="btn btn--outline btn--sm" onClick={() => setCrop({ source: value })} disabled={busy}>
            <Icon name="move" size={15} /> Konumu ayarla
          </button>
        )}
        {value && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => onChange('')} disabled={busy}>
            <Icon name="trash" size={15} /> {tt('np.remove')}
          </button>
        )}
      </div>
      {hint && !error && <small className="imgup__hint">{hint}</small>}
      {error && <small className="field__error" role="alert">{error}</small>}
      <PhotoCropEditor
        open={!!crop}
        source={crop?.source}
        aspect={ratio}
        shape={variant === 'avatar' ? 'round' : 'rect'}
        outWidth={outW}
        onCancel={() => setCrop(null)}
        onDone={finishCrop}
      />
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
    </div>
  );
}
