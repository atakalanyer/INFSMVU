import React, { useState } from 'react';
import { Modal, Platform, Pressable, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Text } from './T';
import { Button } from './ui';
import { colors, radius } from '../theme';
import { localeCode, t } from '../i18n';

const pad = (n: number) => String(n).padStart(2, '0');
/** 'YYYY-MM-DD' / 'HH:MM' <-> Date helpers (local time, no timezone shifts). */
export const parseISODate = (s: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12) : null; };
export const parseHHMM = (s: string) => { const m = /^([01]\d|2[0-3]):([0-5]\d)/.exec(s || ''); if (!m) return null; const d = new Date(); d.setHours(Number(m[1]), Number(m[2]), 0, 0); return d; };
export const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toHHMM = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Native date / time picker field (web uses <input type=date|time>); value stays a plain 'YYYY-MM-DD' or 'HH:MM' string. */
export default function DateTimeField({ label, value, onChange, mode, error }: { label: string; value: string; onChange: (v: string) => void; mode: 'date' | 'time'; error?: string }) {
  const [open, setOpen] = useState(false);
  const cur = (mode === 'date' ? parseISODate(value) : parseHHMM(value)) || new Date();
  const apply = (d: Date) => onChange(mode === 'date' ? toISODate(d) : toHHMM(d));
  const show = () => {
    if (Platform.OS === 'android') DateTimePickerAndroid.open({ value: cur, mode, is24Hour: true, onChange: (e, d) => { if (e.type === 'set' && d) apply(d); } });
    else setOpen(true);
  };
  const text = !value ? t('Seç') : mode === 'date' ? (parseISODate(value)?.toLocaleDateString(localeCode(), { day: 'numeric', month: 'long', year: 'numeric' }) || value) : value;
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.textSoft, fontWeight: '600' }}>{label}</Text>
      <Pressable onPress={show} accessibilityRole="button" accessibilityLabel={`${label}: ${text}`} style={{ borderWidth: 1, borderColor: error ? colors.danger : colors.border, borderRadius: radius.md, padding: 12, backgroundColor: colors.surface }}>
        <Text style={{ color: value ? colors.text : colors.placeholder }}>{text}</Text>
      </Pressable>
      {error ? <Text style={{ color: colors.danger, fontSize: 12 }}>{error}</Text> : null}
      {Platform.OS === 'ios' && open ? (
        <Modal transparent animationType="slide" onRequestClose={() => setOpen(false)}>
          <Pressable style={{ flex: 1, backgroundColor: '#0006', justifyContent: 'flex-end' }} onPress={() => setOpen(false)}>
            <Pressable onPress={() => {}} style={{ backgroundColor: colors.surface, padding: 12, borderTopLeftRadius: 20, borderTopRightRadius: 20 }}>
              <DateTimePicker value={cur} mode={mode} display="spinner" is24Hour onChange={(_e, d) => { if (d) apply(d); }} themeVariant={colors.bg === '#0a1020' ? 'dark' : 'light'} />
              <Button title="Tamam" onPress={() => setOpen(false)} />
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}
