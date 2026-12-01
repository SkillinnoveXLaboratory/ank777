import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from './ui';
import { C, S, shadow } from '../lib/theme';
import { fmt12 } from '../lib/format';

/** Dropdown-style button that opens a bottom sheet of markets. */
export default function MarketPicker({ markets, value, onChange }) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const current = markets.find((m) => m.id === value);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} style={styles.button} accessibilityLabel="Choose market">
        <Ionicons name="storefront-outline" size={19} color={C.deep} />
        <Txt w="bold" style={{ flex: 1 }} numberOfLines={1}>{current?.name || 'Choose market'}</Txt>
        <Ionicons name="chevron-down" size={19} color={C.sub} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.scrim} onPress={() => setOpen(false)} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 10 }]}>
          <View style={styles.handle} />
          <Txt w="bold" size={S.md} style={{ paddingHorizontal: 20, marginBottom: 6 }}>Select market</Txt>
          <FlatList
            data={markets}
            keyExtractor={(m) => m.id}
            renderItem={({ item }) => (
              <Pressable onPress={() => { onChange(item.id); setOpen(false); }} style={({ pressed }) => [styles.row, pressed && { backgroundColor: C.amberSoft }]}>
                <View style={{ flex: 1 }}>
                  <Txt w={item.id === value ? 'bold' : 'medium'}>{item.name}</Txt>
                  <Txt size={S.xs} color={C.muted}>{fmt12(item.openTime)} – {fmt12(item.closeTime)}</Txt>
                </View>
                {item.id === value && <Ionicons name="checkmark-circle" size={22} color={C.orange} />}
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  button: { height: 52, borderRadius: 14, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, ...shadow(1) },
  scrim: { flex: 1, backgroundColor: 'rgba(20,12,6,0.4)' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 26, borderTopRightRadius: 26, maxHeight: '72%', paddingTop: 10 },
  handle: { width: 44, height: 5, borderRadius: 3, backgroundColor: '#E4DDD5', alignSelf: 'center', marginBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 12, borderBottomWidth: 1, borderColor: '#F4F0EB' },
});
