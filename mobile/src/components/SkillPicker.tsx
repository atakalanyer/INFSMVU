import React, { useMemo, useState } from 'react';
import { Modal, Pressable, SectionList, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './T';
import { Chip } from './ui';
import { colors } from '../theme';
import { t } from '../i18n';
import { ALL_SKILLS, SKILL_TREE, locateDepartment, pathsOfSkill, roleSkillGroups } from '../lib/skills';

const tl = (s: string) => t(s);
const path = (p: string) => p.split(' › ').map(tl).join(' › ');

/**
 * Hierarchical skill picker, the mobile twin of the web SkillPicker: Category → Department → Skills, search across the
 * whole pool (600+ tags, shows where each one lives), "my department" shortcut, max limit, remove by tapping a selected chip.
 * Custom free-text skills are off for projects (same as web `allowCustom={false}`).
 */
export default function SkillPicker({ value, onChange, department = '', max = 20, label, error }: {
  value: string[]; onChange: (v: string[]) => void; department?: string; max?: number; label: string; error?: string;
}) {
  const initial = useMemo(() => locateDepartment(department), [department]);
  const [catId, setCatId] = useState<string | null>(initial?.categoryId || null);
  const [groupId, setGroupId] = useState<string | null>(initial?.groupId || null);
  const [query, setQuery] = useState('');
  const category = SKILL_TREE.find((c) => c.id === catId) || null;
  const group = category?.groups.find((g) => g.id === groupId) || null;
  const q = query.trim().toLocaleLowerCase('tr');
  const full = value.length >= max;
  const results = useMemo(() => (q ? ALL_SKILLS.filter((s) => s.toLocaleLowerCase('tr').includes(q) || tl(s).toLocaleLowerCase().includes(q)).slice(0, 60) : []), [q]);
  const toggle = (s: string) => {
    if (value.includes(s)) return onChange(value.filter((x) => x !== s));
    if (value.length >= max) return;
    onChange([...value, s]);
  };
  const chip = (s: string) => <Chip key={s} label={(value.includes(s) ? '✓ ' : '') + tl(s)} active={value.includes(s)} onPress={() => { if (value.includes(s) || !full) toggle(s); }} />;
  const crumb = (txt: string, on: () => void, current: boolean) => (
    <Pressable onPress={on} hitSlop={6}><Text style={{ color: current ? colors.heading : colors.primary, fontWeight: current ? '800' : '600' }}>{txt}</Text></Pressable>
  );
  const row = (title: string, sub: string, on: () => void, key: string) => (
    <Pressable key={key} onPress={on} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 11, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <View style={{ flex: 1 }}><Text style={{ fontWeight: '700', color: colors.heading }}>{title}</Text><Text style={{ color: colors.muted, fontSize: 12 }}>{sub}</Text></View>
      <Ionicons name="chevron-forward" size={16} color={colors.muted} />
    </Pressable>
  );
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontWeight: '700', color: colors.textSoft }}>{label} <Text style={{ color: colors.muted, fontWeight: '400' }}>({value.length}/{max})</Text></Text>
      {value.length > 0 ? (
        <View accessibilityLabel={t('Seçilen yetenekler')} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {value.map((s) => (
            <Pressable key={s} onPress={() => toggle(s)} accessibilityLabel={t('{x} yeteneğini kaldır', { x: tl(s) })} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.primarySoft, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 10 }}>
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>{tl(s)}</Text><Ionicons name="close" size={13} color={colors.primary} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {full ? <Text style={{ color: colors.gold, fontSize: 12 }}>{t('En fazla {n} yetenek seçebilirsin; yenisini eklemek için birini kaldır.', { n: max })}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: error ? colors.danger : colors.border, borderRadius: 12, paddingHorizontal: 10, backgroundColor: colors.surface }}>
        <Ionicons name="search" size={16} color={colors.muted} />
        <TextInput value={query} onChangeText={setQuery} placeholder={t('Tüm bölümlerde ara (örn. AutoCAD, Hukuk, Photoshop)')} placeholderTextColor={colors.placeholder} style={{ flex: 1, paddingVertical: 10, color: colors.text }} autoCapitalize="none" accessibilityLabel={t('Yetenek ara')} />
        {query ? <Pressable onPress={() => setQuery('')} hitSlop={8}><Ionicons name="close-circle" size={16} color={colors.muted} /></Pressable> : null}
      </View>
      {q ? (
        <View style={{ gap: 6 }}>
          {results.length === 0 ? <Text style={{ color: colors.muted }}>{t('Eşleşen yetenek yok')}</Text> : null}
          {results.map((s) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {chip(s)}
              {pathsOfSkill(s)[0] ? <Text style={{ color: colors.muted, fontSize: 11, flexShrink: 1 }}>{path(pathsOfSkill(s)[0])}</Text> : null}
            </View>
          ))}
        </View>
      ) : (
        <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, padding: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Ionicons name="layers-outline" size={14} color={colors.muted} />
            {crumb(t('Kategoriler'), () => { setCatId(null); setGroupId(null); }, !category)}
            {category ? <><Text style={{ color: colors.muted }}>›</Text>{crumb(tl(category.label), () => setGroupId(null), !group)}</> : null}
            {group ? <><Text style={{ color: colors.muted }}>›</Text><Text style={{ fontWeight: '800', color: colors.heading }}>{tl(group.label)}</Text></> : null}
            {initial && !(group && group.department === department) ? (
              <Pressable onPress={() => { setCatId(initial.categoryId); setGroupId(initial.groupId); setQuery(''); }} hitSlop={6} style={{ marginStart: 'auto', flexDirection: 'row', gap: 4, alignItems: 'center' }}>
                <Ionicons name="school-outline" size={14} color={colors.primary} /><Text style={{ color: colors.primary, fontWeight: '700' }}>{t('Bölümüm')}</Text>
              </Pressable>
            ) : null}
          </View>
          {!category ? SKILL_TREE.map((c) => {
            const n = c.groups.filter((g) => !g.common).length;
            return row(tl(c.label), n > 0 ? t('{n} bölüm / program', { n }) : t('Tüm bölümler için'), () => { setCatId(c.id); setGroupId(null); }, c.id);
          }) : null}
          {category && !group ? category.groups.map((g) => {
            const sel = g.skills.filter((x) => value.includes(x)).length;
            return row(tl(g.label), `${t('{n} yetenek', { n: g.skills.length })}${sel ? ` · ${t('{n} seçili', { n: sel })}` : ''}`, () => setGroupId(g.id), g.id);
          }) : null}
          {group ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 10 }}>{group.skills.map(chip)}</View> : null}
        </View>
      )}
      {error ? <Text style={{ color: colors.danger, fontSize: 12 }}>{error}</Text> : null}
    </View>
  );
}

/** Per-role skill dropdown (web `<select>` with optgroups): the user's department group first, searchable by typing. */
export function RoleSkillSelect({ value, onChange, department, label }: { value: string; onChange: (v: string) => void; department?: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const groups = useMemo(() => roleSkillGroups(department), [department]);
  const sections = useMemo(() => {
    const s = q.trim().toLocaleLowerCase('tr');
    return groups.map((g) => ({ title: path(g.label), data: s ? g.skills.filter((x) => x.toLocaleLowerCase('tr').includes(s) || tl(x).toLocaleLowerCase().includes(s)) : g.skills, key: g.id })).filter((g) => g.data.length);
  }, [groups, q]);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityLabel={label} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 12, backgroundColor: colors.surface }}>
        <Text style={{ color: value ? colors.text : colors.placeholder, flex: 1 }} numberOfLines={1}>{value ? tl(value) : t('Seç')}</Text>
        <Text style={{ color: colors.muted }}>▾</Text>
      </Pressable>
      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, backgroundColor: '#0009', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '80%', paddingBottom: 20 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 16 }}>
              <Text style={{ fontWeight: '800', fontSize: 16, color: colors.heading }}>{label}</Text>
              <Pressable onPress={() => setOpen(false)}><Text style={{ color: colors.primary, fontWeight: '700' }}>{t('Kapat')}</Text></Pressable>
            </View>
            <TextInput value={q} onChangeText={setQ} placeholder={t('Yetenek ara')} placeholderTextColor={colors.placeholder} style={{ marginHorizontal: 16, marginBottom: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 10, padding: 10, color: colors.text }} />
            <SectionList
              sections={sections} keyExtractor={(i, idx) => `${i}-${idx}`} keyboardShouldPersistTaps="handled"
              renderSectionHeader={({ section }) => <Text style={{ backgroundColor: colors.surface2, color: colors.muted, fontWeight: '800', fontSize: 12, paddingVertical: 6, paddingHorizontal: 16 }}>{section.title}</Text>}
              renderItem={({ item }) => (
                <Pressable onPress={() => { onChange(item); setOpen(false); setQ(''); }} style={{ paddingVertical: 12, paddingHorizontal: 20, backgroundColor: item === value ? colors.primarySoft : undefined }}>
                  <Text style={{ color: item === value ? colors.primary : colors.text, fontWeight: item === value ? '700' : '400' }}>{tl(item)}</Text>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}
