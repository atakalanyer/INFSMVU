import { directionPlan, isRtlLang } from '../src/lib/direction';

// Simulates the native I18nManager.isRTL after each (reloaded) switch.
function run(path: Array<'tr' | 'en' | 'ar'>) {
  let native = false; const reloads: boolean[] = [];
  for (const l of path) { const p = directionPlan(native, l); reloads.push(p.needsReload); native = p.target; }
  return { reloads, native };
}
describe('layout direction', () => {
  it('only Arabic is RTL', () => { expect(isRtlLang('ar')).toBe(true); expect(isRtlLang('tr')).toBe(false); expect(isRtlLang('en')).toBe(false); });
  it('tr -> ar -> tr: reloads into RTL, then reloads back to LTR', () => { expect(run(['ar', 'tr'])).toEqual({ reloads: [true, true], native: false }); });
  it('tr -> ar -> en: ends LTR with a reload on each direction change', () => { expect(run(['ar', 'en'])).toEqual({ reloads: [true, true], native: false }); });
  it('tr <-> en never reloads', () => { expect(run(['en', 'tr', 'en'])).toEqual({ reloads: [false, false, false], native: false }); });
  it('ar -> ar does not reload again', () => { expect(run(['ar', 'ar']).reloads).toEqual([true, false]); });
});
