import { useMemo, useState } from 'react';
import { SKILL_TREE, ALL_SKILLS, canonicalSkill, locateDepartment, pathsOfSkill } from '../../services/skillTree';
import Icon from './Icon';

import { t as tt, tc } from '../../i18n';
import { tn } from '../../i18n/names';
/**
 * Kademeli yetenek seçici:  Kategori (ör. Mühendislikler)  →  Bölüm (ör. Bilgisayar Mühendisliği)  →  Yetenekler.
 * - Kullanıcının bölümü biliniyorsa doğrudan o bölümün yetenekleri açılır; "Kategoriler" ile her yere gidilebilir.
 * - Arama tüm havuzda (600+ etiket) çalışır ve sonucun hangi bölümde geçtiğini gösterir.
 * - Listede olmayan yetenek serbestçe eklenebilir (allowCustom). `max` her zaman uygulanır.
 */
export default function SkillPicker({
  value = [],
  onChange,
  department = '',
  max = 20,
  allowCustom = true,
  label = 'Yetenekler',
  error,
}) {
  const initial = useMemo(() => locateDepartment(department), [department]);
  const [catId, setCatId] = useState(initial?.categoryId || null);
  const [groupId, setGroupId] = useState(initial?.groupId || null);
  const [query, setQuery] = useState('');
  const [custom, setCustom] = useState('');

  const category = SKILL_TREE.find((c) => c.id === catId) || null;
  const group = category?.groups.find((g) => g.id === groupId) || null;
  const q = query.trim().toLocaleLowerCase('tr');
  const full = value.length >= max;

  const results = useMemo(
    () => (q ? ALL_SKILLS.filter((s) => s.toLocaleLowerCase('tr').includes(q) || tn(s).toLocaleLowerCase().includes(q)).slice(0, 60) : []),
    [q]
  );

  const toggle = (skill) => {
    if (value.includes(skill)) return onChange(value.filter((s) => s !== skill));
    if (value.length >= max) return;
    onChange([...value, skill]);
  };

  const addCustom = () => {
    const name = custom.trim().replace(/\s+/g, ' ').slice(0, 30);
    if (!name) return;
    const final = canonicalSkill(name) || name;
    if (!value.includes(final) && value.length < max) onChange([...value, final]);
    setCustom('');
  };

  const goHome = () => { setCatId(null); setGroupId(null); };
  const goMine = () => { if (initial) { setCatId(initial.categoryId); setGroupId(initial.groupId); setQuery(''); } };

  const chip = (skill) => {
    const active = value.includes(skill);
    return (
      <button
        key={skill}
        type="button"
        className={`filter-chip ${active ? 'is-active' : ''}`}
        aria-pressed={active}
        disabled={!active && full}
        onClick={() => toggle(skill)}
      >
        {active && <Icon name="check" size={14} />}
        {tn(skill)}
      </button>
    );
  };

  return (
    <div className={`field skill-picker ${error ? 'field--error' : ''}`}>
      <span className="field__label">
        {label} <small className="skill-picker__count">({value.length}/{max})</small>
      </span>

      {value.length > 0 && (
        <ul className="skill-picker__selected" aria-label={tt('sp.selected')}>
          {value.map((s) => (
            <li key={s}>
              <button type="button" className="skill-pill" onClick={() => toggle(s)} aria-label={tt('sp.remove', { x: tn(s) })}>
                {tn(s)}
                <Icon name="x" size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {full && <p className="skill-picker__hint skill-picker__hint--warn">{tt('sp.max', { n: max })}</p>}

      <div className="skill-picker__search">
        <Icon name="search" size={16} />
        <input
          type="search"
          placeholder={tt('sp.searchPh')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Yetenek ara"
        />
      </div>

      {q ? (
        <div className="chip-grid skill-picker__results" role="group" aria-label={tt('sp.results')}>
          {results.length === 0 && <p className="skill-picker__hint">{tt('sp.noMatch')}</p>}
          {results.map((skill) => {
            const where = pathsOfSkill(skill)[0];
            return (
              <span key={skill} className="skill-picker__result">
                {chip(skill)}
                {where && <small>{where.split(' › ').map((x) => tn(x)).join(' › ')}</small>}
              </span>
            );
          })}
        </div>
      ) : (
        <>
          <nav className="skill-nav" aria-label={tt('sp.categories')}>
            <button type="button" className={`skill-nav__crumb ${!category ? 'is-current' : ''}`} onClick={goHome}>
              <Icon name="layers" size={14} /> {tt('sp.cats')}
            </button>
            {category && (
              <>
                <Icon name="chevronRight" size={14} />
                <button type="button" className={`skill-nav__crumb ${!group ? 'is-current' : ''}`} onClick={() => setGroupId(null)}>
                  {tn(category.label)}
                </button>
              </>
            )}
            {group && (
              <>
                <Icon name="chevronRight" size={14} />
                <span className="skill-nav__crumb is-current">{tn(group.label)}</span>
              </>
            )}
            {initial && !(group && group.department === department) && (
              <button type="button" className="skill-nav__mine" onClick={goMine}>
                <Icon name="graduation" size={14} /> {tt('sp.myDept')}
              </button>
            )}
          </nav>

          {!category && (
            <ul className="skill-nav__list" aria-label={tt('sp.pickCat')}>
              {SKILL_TREE.map((c) => (
                <li key={c.id}>
                  <button type="button" className="skill-nav__item" onClick={() => { setCatId(c.id); setGroupId(null); }}>
                    <span>
                      <strong>{tn(c.label)}</strong>
                      <small>{c.groups.filter((g) => !g.common).length > 0 ? tc('sp.programs', c.groups.filter((g) => !g.common).length) : tt('sp.allDepts')}</small>
                    </span>
                    <Icon name="chevronRight" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {category && !group && (
            <ul className="skill-nav__list" aria-label={tt('sp.pickDept')}>
              {category.groups.map((g) => (
                <li key={g.id}>
                  <button type="button" className={`skill-nav__item ${g.common ? 'is-common' : ''}`} onClick={() => setGroupId(g.id)}>
                    <span>
                      <strong>{tn(g.label)}</strong>
                      <small>{tc('sp.skillsN', g.skills.length)}{g.skills.filter((x) => value.includes(x)).length ? ` · ${tt('sp.selectedN', { n: g.skills.filter((x) => value.includes(x)).length })}` : ''}</small>
                    </span>
                    <Icon name="chevronRight" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {group && (
            <div className="chip-grid" role="group" aria-label={tt('sp.groupSkills', { x: tn(group.label) })}>
              {group.skills.map(chip)}
            </div>
          )}
        </>
      )}

      {allowCustom && (
        <div className="skill-picker__custom">
          <input
            type="text"
            maxLength={30}
            placeholder={tt('sp.customPh')}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addCustom();
              }
            }}
            aria-label={tt('sp.custom')}
          />
          <button type="button" className="btn btn--outline btn--sm" onClick={addCustom} disabled={!custom.trim() || full}>
            <Icon name="plus" size={16} /> {tt('np.add')}
          </button>
        </div>
      )}
      {error && <p className="field__error">{error}</p>}
    </div>
  );
}
