import React from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from './T';
import { colors } from '../theme';

export type SheetAction = { key: string; label: string; icon?: any; danger?: boolean; hidden?: boolean; onPress: () => void };

/** Bottom sheet menu. (Android's Alert supports at most 3 buttons, so longer menus must not use Alert.) */
export function ActionSheet({ visible, title, actions, onClose }: { visible: boolean; title?: string; actions: SheetAction[]; onClose: () => void }) {
  const list = actions.filter((a) => !a.hidden);
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: colors.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '80%' }}>
          <SafeAreaView edges={['bottom']}>
            {title ? <Text style={{ padding: 16, paddingBottom: 6, color: colors.muted, fontWeight: '700' }}>{title}</Text> : <View style={{ height: 8 }} />}
            <ScrollView keyboardShouldPersistTaps="handled">
              {list.map((a) => (
                <Pressable key={a.key} onPress={() => { onClose(); setTimeout(a.onPress, 50); }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 20, backgroundColor: pressed ? colors.surface2 : undefined })} accessibilityRole="button">
                  {a.icon ? <Ionicons name={a.icon} size={20} color={a.danger ? colors.danger : colors.textSoft} /> : null}
                  <Text style={{ color: a.danger ? colors.danger : colors.text, fontSize: 16 }}>{a.label}</Text>
                </Pressable>
              ))}
              <Pressable onPress={onClose} style={{ padding: 16, alignItems: 'center' }}><Text style={{ color: colors.muted, fontWeight: '700' }}>Vazgeç</Text></Pressable>
            </ScrollView>
          </SafeAreaView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
