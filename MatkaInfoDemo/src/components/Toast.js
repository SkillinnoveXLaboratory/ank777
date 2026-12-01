import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from './ui';
import { C, S, shadow } from '../lib/theme';
import { useSession } from '../lib/session';

export default function Toast() {
  const { toast } = useSession();
  const insets = useSafeAreaInsets();
  if (!toast) return null;
  const err = toast.tone === 'err';
  return (
    <View pointerEvents="none" style={[styles.toast, { bottom: insets.bottom + 96 }, err && { backgroundColor: C.red }]}>
      <Ionicons name={err ? 'alert-circle' : 'checkmark-circle'} size={20} color={err ? '#fff' : C.gold} />
      <Txt w="semibold" size={S.sm} color="#fff" style={{ flexShrink: 1 }}>{toast.text}</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: { position: 'absolute', left: 20, right: 20, backgroundColor: C.ink, borderRadius: 14, paddingVertical: 13, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, zIndex: 999, ...shadow(4) },
});
