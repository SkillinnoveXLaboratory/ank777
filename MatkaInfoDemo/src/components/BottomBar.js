import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from './ui';
import { C, S } from '../lib/theme';

const tabs = [
  ['/home', 'Home', 'home-outline'],
  ['/bids', 'My Bids', 'receipt-outline'],
  ['/charts', 'Charts', 'grid-outline'],
  ['/wallet', 'Wallet', 'wallet-outline'],
  ['/support', 'Support', 'headset-outline'],
];

export default function BottomBar() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  if (path.startsWith('/play/')) return null;

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 6) }]}>
      {tabs.map(([href, label, icon]) => {
        const active = path === href;
        const color = active ? C.deep : C.sub;
        return (
          <Pressable key={href} style={styles.item} onPress={() => router.navigate(href)}
            accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={label}>
            <View style={[styles.icon, active && styles.active]}><Ionicons name={icon} size={19} color={color} /></View>
            <Txt w={active ? 'bold' : 'medium'} size={S.xs} color={color}>{label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: '#fff', borderTopWidth: 1, borderColor: C.line, paddingTop: 5 },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 48 },
  icon: { width: 36, height: 26, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  active: { backgroundColor: C.amberSoft },
});
