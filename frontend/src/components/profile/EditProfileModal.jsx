import { useEffect, useState } from 'react';
import { toast } from '../../utils/toast';
import { useAuth } from '../../context/AuthContext';
import { supabase, errText } from '../../lib/supabase';
import { inappropriateMsg, isInappropriate } from '../../utils/contentFilter';
import Modal from '../common/Modal';
import FormField from '../auth/FormField';
import SkillPicker from '../common/SkillPicker';
import ImageUploader from '../common/ImageUploader';
import Icon from '../common/Icon';

import { useT } from '../../i18n';
const URL_RE = /^https?:\/\/[^\s]+\.[^\s]+$/i;

export default function EditProfileModal({ open, onClose, profile, extra = null }) {
  const { updateProfile } = useAuth();
  const { t } = useT();
  const [form, setForm] = useState({
    name: '',
    avatar: '',
    cover: '',
    phone: '',
    headline: '',
    bio: '',
    skills: [],
    interests: '',
    github: '',
    linkedin: '',
    location: '',
    website: '',
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (open && profile) {
      setForm({
        name: profile.name || '',
        avatar: profile.avatar || '',
        cover: profile.cover || '',
        phone: profile.phone || '',
        headline: profile.headline || '',
        bio: profile.bio || '',
        skills: Array.isArray(profile.skills) ? profile.skills : [],
        interests: Array.isArray(profile.interests) ? profile.interests.join(', ') : (profile.interests || ''),
        github: profile.links?.github || '',
        linkedin: profile.links?.linkedin || '',
        location: extra?.location || '',
        website: extra?.website || '',
      });
      setErrors({});
      setSaveError('');
    }
  }, [open, profile]);

  const set = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const next = {};
    if ((form.name || '').trim().length < 2) next.name = t('ep.nameRequired');
    if (form.phone && !/^[+\d\s()-]{10,20}$/.test(form.phone)) next.phone = t('ep.phoneInvalid');
    if ((form.headline || '').trim().length < 3) next.headline = t('ep.headlineRequired');
    if (form.github && !URL_RE.test(form.github)) next.github = t('ep.urlInvalid');
    if (form.linkedin && !URL_RE.test(form.linkedin)) next.linkedin = t('ep.urlInvalid');
    if (form.website && !URL_RE.test(form.website)) next.website = t('ep.urlInvalid');
    if ([form.name, form.headline, form.bio, form.location].some((t) => t && isInappropriate(t))) {
      setSaveError(inappropriateMsg());
      return;
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    setSaving(true);
    setSaveError('');
    try {
      await updateProfile({
      name: form.name.trim(),
      avatar: form.avatar,
      cover: form.cover,
      phone: (form.phone || '').trim(),
      headline: (form.headline || '').trim(),
      bio: (form.bio || '').trim(),
      skills: form.skills || [],
      interests: (form.interests || '')
        .split(',')
        .map((i) => i.trim())
        .filter(Boolean)
        .slice(0, 8),
      links: { github: (form.github || '').trim(), linkedin: (form.linkedin || '').trim() },
      });
      // ek-10 alanları: yalnızca değiştiyse (SQL çalıştırılmadıysa eski alanlar yine kaydedilir)
      if (extra) {
        const patch = {};
        if (form.location.trim() !== (extra.location || '')) patch.location = form.location.trim() || null;
        if (form.website.trim() !== (extra.website || '')) patch.website = form.website.trim() || null;
        if (Object.keys(patch).length) {
          const { error } = await supabase.from('profiles').update(patch).eq('id', profile.id);
          if (error) throw new Error(/column|schema cache/i.test(error.message) ? t('ep.needsSql') : errText(error, t('ep.saveFailed')));
        }
      }
      toast(t('ep.saved'));
      onClose();
    } catch (err) {
      setSaveError(err.message || t('ep.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  const currentBio = form.bio || '';

  return (
    <Modal open={open} onClose={onClose} title={t('prof.edit')} size="lg">
      <form onSubmit={handleSubmit} noValidate>
        <ImageUploader
          label={t('ep.cover')}
          value={form.cover}
          onChange={(u) => set('cover', u)}
          bucket="covers"
          variant="wide"
          aspect={3}
          hint={t('ep.coverHint')}
        />
        <ImageUploader
          label={t('ep.avatar')}
          value={form.avatar}
          onChange={(u) => set('avatar', u)}
          bucket="avatars"
          variant="avatar"
          hint={t('ep.avatarHint')}
        />
        <FormField id="edit-name" label={t('ep.name')} maxLength={80} value={form.name || ''} error={errors.name} onChange={(e) => set('name', e.target.value)} />
        <FormField
          id="edit-headline"
          label={t('ep.headline')}
          maxLength={90}
          placeholder={t('ep.headlinePh')}
          value={form.headline || ''}
          error={errors.headline}
          onChange={(e) => set('headline', e.target.value)}
        />
        <div className="form-row">
          <FormField id="edit-location" label={t('ep.location')} icon="mapPin" maxLength={80} placeholder={t('ep.locationPh')} value={form.location || ''} onChange={(e) => set('location', e.target.value)} />
          <FormField id="edit-website" label={t('ep.website')} icon="link" placeholder="https://…" value={form.website || ''} error={errors.website} onChange={(e) => set('website', e.target.value)} />
        </div>
        <FormField
          id="edit-bio"
          label={t('ep.bio')}
          as="textarea"
          rows={4}
          maxLength={1200}
          hint={`${currentBio.length}/1200 · ${t('ep.bioHint')}`}
          value={currentBio}
          onChange={(e) => set('bio', e.target.value)}
        />

        <SkillPicker
          value={form.skills || []}
          onChange={(skills) => set('skills', skills)}
          department={profile?.department}
        />

        <FormField
          id="edit-interests"
          label={t('prof.interests')}
          placeholder={t('ep.interestsPh')}
          value={form.interests || ''}
          onChange={(e) => set('interests', e.target.value)}
        />

        <FormField
          id="edit-phone"
          label={t('ep.phone')}
          icon="phone"
          placeholder="0532 123 45 67"
          hint={t('ep.phoneHint')}
          value={form.phone || ''}
          error={errors.phone}
          onChange={(e) => set('phone', e.target.value)}
        />

        <div className="form-row">
          <FormField
            id="edit-github"
            label="GitHub"
            icon="link"
            placeholder={`https://github.com/${t('ep.username')}`}
            value={form.github || ''}
            error={errors.github}
            onChange={(e) => set('github', e.target.value)}
          />
          <FormField
            id="edit-linkedin"
            label="LinkedIn"
            icon="link"
            placeholder={`https://www.linkedin.com/in/${t('ep.username')}`}
            value={form.linkedin || ''}
            error={errors.linkedin}
            onChange={(e) => set('linkedin', e.target.value)}
          />
        </div>

        {saveError && <div className="alert alert--error" role="alert"><Icon name="alert" size={18} /><span>{saveError}</span></div>}
        <div className="modal__actions">
          <button type="button" className="btn btn--outline" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn--primary" disabled={saving}>
            {saving ? t('common.saving') : t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
