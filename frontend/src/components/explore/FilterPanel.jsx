import { DEPARTMENTS, FACULTIES, PROJECT_TYPES } from '../../services/mockData';
import { useAuth } from '../../context/AuthContext';
import Icon from '../common/Icon';
import SkillPicker from '../common/SkillPicker';

import { t as tt } from '../../i18n';
import { tn } from '../../i18n/names';
/**
 * Eşleşme filtreleri: yetenek (çoklu), fakülte/bölüm, proje türü (çoklu), takım arayanlar.
 * Tüm durum üst bileşendeki useProjectFilters hook'undan gelir.
 */
export default function FilterPanel({ filters, actions }) {
  const { user } = useAuth();
  const departmentOptions = filters.faculty
    ? (FACULTIES.find((f) => f.name === filters.faculty)?.departments || []).map((name) => ({ name }))
    : DEPARTMENTS;

  return (
    <div className="filter-panel">
      <section className="filter-group">
        <h3>Yetenek &amp; Teknoloji</h3>
        <p className="filter-group__hint">{tt('fil.hint')}</p>
        <SkillPicker
          label={tt('fil.selected')}
          value={filters.skills}
          onChange={(list) => actions.setSkills(list)}
          department={user?.department}
          allowCustom={false}
          max={15}
        />
      </section>

      <section className="filter-group">
        <h3>{tt('fil.facDept')}</h3>
        <label className="select-field">
          <span>{tt('fil.faculty')}</span>
          <select value={filters.faculty} onChange={(e) => actions.setFaculty(e.target.value)}>
            <option value="">{tt('fil.allFaculties')}</option>
            {FACULTIES.map((f) => (
              <option key={f.id} value={f.name}>
                {tn(f.name)}
              </option>
            ))}
          </select>
        </label>
        <label className="select-field">
          <span>{tt('pd.dept')}</span>
          <select value={filters.department} onChange={(e) => actions.setDepartment(e.target.value)}>
            <option value="">{tt('fil.allDepts')}</option>
            {departmentOptions.map((d) => (
              <option key={d.name} value={d.name}>
                {tn(d.name)}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="filter-group">
        <h3>{tt('npj.type')}</h3>
        <div className="check-list">
          {PROJECT_TYPES.map((type) => (
            <label key={type} className="check-row">
              <input
                type="checkbox"
                checked={filters.types.includes(type)}
                onChange={() => actions.toggleType(type)}
              />
              <span>{tn(type)}</span>
            </label>
          ))}
        </div>
      </section>

      <section className="filter-group">
        <label className="switch-row">
          <span>
            <strong>{tt('fil.recruiting')}</strong>
            <small>{tt('fil.recruitingHint')}</small>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={filters.recruitingOnly}
            onChange={(e) => actions.setRecruitingOnly(e.target.checked)}
          />
        </label>
      </section>
    </div>
  );
}
