import { LANGS, Lang } from '../i18n';

export const isRtlLang = (l: Lang) => !!LANGS.find((x) => x.id === l)?.rtl;

/** Decides whether switching to `next` needs the native layout direction changed (which requires an app reload). */
export function directionPlan(nativeIsRtl: boolean, next: Lang) {
  const target = isRtlLang(next);
  return { target, needsReload: nativeIsRtl !== target };
}
