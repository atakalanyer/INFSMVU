import React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, TextInput, TextInputProps, View, ViewStyle, StyleProp } from 'react-native';
import { Text } from './T';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, currentScheme, radius, shadow, space } from '../theme';
import { tp } from './T';

/** Scrollable screen with keyboard handling and pull-to-refresh. */
export function Screen({ children, onRefresh, refreshing, scroll = true, scrollEnabled = true, style, edges }: {
  children: React.ReactNode; onRefresh?: () => void; refreshing?: boolean; scroll?: boolean; scrollEnabled?: boolean; style?: StyleProp<ViewStyle>;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
}) {
  return (
    <SafeAreaView style={S().screen} edges={edges ?? ['left', 'right']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView
            contentContainerStyle={[{ padding: space.lg, paddingBottom: 40, gap: space.md }, style]}
            keyboardShouldPersistTaps="handled"
            scrollEnabled={scrollEnabled}
            refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} /> : undefined}
          >
            {children}
          </ScrollView>
        ) : <View style={[{ flex: 1 }, style]}>{children}</View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const C: any = onPress ? Pressable : View;
  return <C onPress={onPress} style={[S().card, style]}>{children}</C>;
}

export function Button({ title, onPress, variant = 'primary', loading, disabled, small, style, icon }: {
  title: string; onPress?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; loading?: boolean; disabled?: boolean;
  small?: boolean; style?: StyleProp<ViewStyle>; icon?: React.ReactNode;
}) {
  const bg = variant === 'primary' ? colors.primary : variant === 'danger' ? colors.danger : variant === 'secondary' ? colors.primarySoft : 'transparent';
  const fg = variant === 'primary' || variant === 'danger' ? '#fff' : colors.primary;
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={tp(title)} accessibilityState={{ disabled: !!off }}
      onPress={off ? undefined : onPress}
      style={({ pressed }) => [S().btn, small && { paddingVertical: 8, paddingHorizontal: 14 }, { backgroundColor: bg, opacity: off ? 0.55 : pressed ? 0.85 : 1 }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : <>{icon}<Text style={[S().btnText, { color: fg }, small && { fontSize: 13 }]}>{title}</Text></>}
    </Pressable>
  );
}

export function Field({ label, error, hint, style, ...rest }: TextInputProps & { label?: string; error?: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={S().label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.placeholder} accessibilityLabel={tp(label)}
        style={[S().input, !!error && { borderColor: colors.danger }, rest.multiline && { minHeight: 96, textAlignVertical: 'top' }, style]}
        {...rest}
        placeholder={tp(rest.placeholder)}
      />
      {error ? <Text style={S().err}>{error}</Text> : hint ? <Text style={S().hint}>{hint}</Text> : null}
    </View>
  );
}

export function Avatar({ uri, name, size = 40 }: { uri?: string; name?: string; size?: number }) {
  const initials = (name || '?').split(/\s+/).slice(0, 2).map((s) => s[0]?.toUpperCase()).join('');
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.border }} contentFit="cover" transition={150} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.navy700, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.38 }}>{initials}</Text>
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  return <View style={S().center}><ActivityIndicator size="large" color={colors.primary} />{label ? <Text style={S().hint}>{label}</Text> : null}</View>;
}
export function EmptyState({ title, text, action }: { title: string; text?: string; action?: React.ReactNode }) {
  return (
    <View style={[S().center, { paddingVertical: 48, gap: 6 }]}>
      <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text, textAlign: 'center' }}>{title}</Text>
      {text ? <Text style={[S().hint, { textAlign: 'center' }]}>{text}</Text> : null}
      {action}
    </View>
  );
}
export function ErrorBanner({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  if (!message) return null;
  return (
    <View style={S().errBanner} accessibilityRole="alert">
      <Text style={{ color: colors.danger, flex: 1 }}>{message}</Text>
      {onRetry ? <Pressable onPress={onRetry}><Text style={{ color: colors.primary, fontWeight: '700' }}>Tekrar dene</Text></Pressable> : null}
    </View>
  );
}
export function Notice({ message }: { message?: string }) {
  if (!message) return null;
  return <View style={S().okBanner}><Text style={{ color: colors.success }}>{message}</Text></View>;
}
export function Chip({ label, active, onPress, tone }: { label: string; active?: boolean; onPress?: () => void; tone?: 'gold' | 'success' | 'danger' }) {
  const bg = active ? colors.primary : tone === 'gold' ? colors.goldBg : tone === 'success' ? colors.successBg : tone === 'danger' ? colors.dangerBg : colors.surface2;
  const fg = active ? '#fff' : tone === 'gold' ? colors.gold : tone === 'success' ? colors.success : tone === 'danger' ? colors.danger : colors.textSoft;
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: active ? colors.primary : colors.border }}>
      <Text style={{ color: fg, fontSize: 13, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}
export function Segmented({ options, value, onChange }: { options: { id: string; label: string }[]; value: string; onChange: (id: string) => void }) {
  return (
    <View style={S().seg}>
      {options.map((o) => (
        <Pressable key={o.id} onPress={() => onChange(o.id)} style={[S().segItem, value === o.id && { backgroundColor: colors.surface, ...shadow }]}>
          <Text style={{ fontWeight: '700', color: value === o.id ? colors.primary : colors.muted, fontSize: 13 }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
export const SectionTitle = ({ children }: { children: React.ReactNode }) => <Text style={{ fontSize: 17, fontWeight: '800', color: colors.heading }}>{children}</Text>;
export const Row = ({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space.sm }, style]}>{children}</View>;

let cached: any; let cachedScheme = '';
function S() {
  const sc = currentScheme();
  if (!cached || cachedScheme !== sc) { cached = build(); cachedScheme = sc; }
  return cached as ReturnType<typeof build>;
}
const build = () => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, padding: space.lg, borderWidth: 1, borderColor: colors.border, ...shadow },
  btn: { flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingVertical: 13, paddingHorizontal: 20, borderRadius: radius.md, minHeight: 44 },
  btnText: { fontSize: 15, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '700', color: colors.textSoft },
  input: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radius.md, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: colors.text },
  err: { color: colors.danger, fontSize: 12 },
  hint: { color: colors.muted, fontSize: 12 },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.xl },
  errBanner: { flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.dangerBg, borderRadius: radius.md, padding: 12 },
  okBanner: { backgroundColor: colors.successBg, borderRadius: radius.md, padding: 12 },
  seg: { flexDirection: 'row', backgroundColor: colors.border, borderRadius: radius.md, padding: 3 },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: radius.md - 3 },
});

import { Modal, FlatList } from 'react-native';
/** Modal select list (faculty, department, year, category…). */
export function SelectField({ label, value, options, onChange, placeholder = 'Seç', error }: { label?: string; value: string; options: string[]; onChange: (v: string) => void; placeholder?: string; error?: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label ? <Text style={S().label}>{label}</Text> : null}
      <Pressable onPress={() => setOpen(true)} style={[S().input, { flexDirection: 'row', justifyContent: 'space-between' }, !!error && { borderColor: colors.danger }]} accessibilityRole="button" accessibilityLabel={label}>
        <Text style={{ color: value ? colors.text : colors.placeholder, flex: 1 }} numberOfLines={1}>{value || placeholder}</Text>
        <Text style={{ color: colors.muted }}>▾</Text>
      </Pressable>
      {error ? <Text style={S().err}>{error}</Text> : null}
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)} transparent>
        <View style={{ flex: 1, backgroundColor: '#0009', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '75%', paddingBottom: 24 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', padding: 16 }}>
              <Text style={{ fontWeight: '800', fontSize: 16, color: colors.heading }}>{label || 'Seç'}</Text>
              <Pressable onPress={() => setOpen(false)}><Text style={{ color: colors.primary, fontWeight: '700' }}>Kapat</Text></Pressable>
            </View>
            <FlatList data={options} keyExtractor={(o) => o} renderItem={({ item }) => (
              <Pressable onPress={() => { onChange(item); setOpen(false); }} style={{ paddingVertical: 14, paddingHorizontal: 20, backgroundColor: item === value ? colors.primaryFaint : undefined }}>
                <Text style={{ color: item === value ? colors.primary : colors.text, fontWeight: item === value ? '700' : '400' }}>{item}</Text>
              </Pressable>
            )} />
          </View>
        </View>
      </Modal>
    </View>
  );
}
