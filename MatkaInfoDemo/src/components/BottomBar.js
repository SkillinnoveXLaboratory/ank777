import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from './ui';
import { C, G, S, shadow } from '../lib/theme';
import { useSession } from '../lib/session';

const TABS = [
  { href: '/charts', label: 'Charts', icon: 'grid-outline', on: 'grid' },
  { href: '/stats', label: 'Stats', icon: 'stats-chart-outline', on: 'stats-chart' },
  { href: '/home', label: 'Home', icon: 'home', center: true },
  { href: '/notifications', label: 'Alerts', icon: 'notifications-outline', on: 'notifications' },
  { href: '/support', label: 'Support', icon: 'headset-outline', on: 'headset' },
];

export const BAR_HEIGHT = 68;

export default function BottomBar() {
  const path = usePathname();
  const insets = useSafeAreaInsets();
  const { unread } = useSession();
  const go = (href) => { if (path !== href) router.navigate(href); };
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 6), height: BAR_HEIGHT + Math.max(insets.bottom, 6) }]}>
      {TABS.map((t) => {
        const active = path === t.href || (t.href === '/home' && path === '/');
        if (t.center) {
          return (
            <Pressable key={t.href} onPress={() => go(t.href)} style={styles.item} accessibilityLabel="Home">
              <LinearGradient colors={G.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.center}>
                <Ionicons name="home" size={26} color={C.ink} />
              </LinearGradient>
            </Pressable>
          );
        }
        return (
          <Pressable key={t.href} onPress={() => go(t.href)} style={styles.item} accessibilityLabel={t.label}>
            <View>
              <Ionicons name={active ? t.on : t.icon} size={23} color={active ? C.deep : '#4A433E'} />
              {t.href === '/notifications' && unread > 0 && <View style={styles.badge}><Txt w="bold" size={10} color="#fff" style={{ lineHeight: 13 }}>{unread > 9 ? '9+' : unread}</Txt></View>}
            </View>
            <Txt w={active ? 'bold' : 'medium'} size={S.xs - 0.5} color={active ? C.deep : '#4A433E'} style={{ marginTop: 2 }}>{t.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: '#fff', borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 8, ...shadow(3) },
  item: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  center: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginTop: -34, borderWidth: 5, borderColor: '#fff', ...shadow(3) },
  badge: { position: 'absolute', top: -5, right: -10, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: '#fff' },
});
