import React, { useSyncExternalStore } from 'react';
import { Text as RNText, TextProps, TextInputProps } from 'react-native';
import { subscribeLang, getLang, t, isRtl } from '../i18n';

/** Subscribe a component to language changes (re-render on switch). */
export function useLang() {
  useSyncExternalStore(subscribeLang, getLang);
  return { lang: getLang(), rtl: isRtl(), t };
}

const tr = (c: React.ReactNode): React.ReactNode => {
  if (typeof c === 'string') return t(c);
  if (Array.isArray(c)) return c.map((x, i) => (typeof x === 'string' ? t(x) : x));
  return c;
};

/** Drop-in for react-native Text: translates string children. */
export function Text(props: TextProps) {
  useSyncExternalStore(subscribeLang, getLang);
  return <RNText {...props}>{tr(props.children)}</RNText>;
}

export const tp = (p?: string) => (p ? t(p) : p);
export type { TextInputProps };
