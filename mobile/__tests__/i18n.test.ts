import { t, setLangValue, getLang } from '../src/i18n';
import { extras } from '../src/i18n/extras';
import dict from '../src/i18n/web-dict.json';

describe('i18n', () => {
  afterEach(() => setLangValue('tr'));
  it('keeps Turkish source text in tr', () => {
    expect(t('Kabul et')).toBe('Kabul et');
  });
  it('translates mobile extras to English and Arabic', () => {
    setLangValue('en'); expect(t('Kabul et')).toBe('Accept');
    setLangValue('ar'); expect(t('Kabul et')).toBe('قبول');
  });
  it('translates strings coming from the web dictionaries', () => {
    setLangValue('en');
    expect(t('Kapat')).toBe('Close');
    setLangValue('ar');
    expect(t('Kapat')).toBe('إغلاق');
  });
  it('preserves surrounding whitespace and label punctuation', () => {
    setLangValue('en');
    expect(t(' Kabul et ')).toBe(' Accept ');
    expect(t('Kabul et:')).toBe('Accept:');
  });
  it('falls back to the Turkish text for unknown strings and interpolates variables', () => {
    setLangValue('en');
    expect(t('Bilinmeyen bir cümle')).toBe('Bilinmeyen bir cümle');
    expect(t('{n} kişi', { n: 3 })).toContain('3');
    expect(getLang()).toBe('en');
  });
  it('has both languages for every extras entry', () => {
    for (const [k, v] of Object.entries(extras)) { expect(v.en).toBeTruthy(); expect(v.ar).toBeTruthy(); expect(k).toBeTruthy(); }
  });
  it('ships a large web-derived dictionary', () => {
    expect(Object.keys(dict).length).toBeGreaterThan(1500);
  });
});
