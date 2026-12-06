import { createContext, useContext, useEffect, useState } from 'react';
import { Animated, Dimensions, Modal, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt } from './ui';
import { C, G, S } from '../lib/theme';
import { useSession } from '../lib/session';
import { initials } from '../lib/format';

const Ctx = createContext(() => {});
export const useDrawer = () => useContext(Ctx);

export function DrawerProvider({ children }) {
  const [open, setOpen] = useState(false);
  return <Ctx.Provider value={() => setOpen(true)}>{children}<SideDrawer open={open} close={() => setOpen(false)} /></Ctx.Provider>;
}

function SideDrawer({ open, close }) {
  const { user, config, signOut } = useSession();
  const insets = useSafeAreaInsets();
  const width = Math.min(Dimensions.get('window').width * 0.82, 340);
  const [x] = useState(() => new Animated.Value(-width));
  const [visible, setVisible] = useState(open);
  if (open && !visible) setVisible(true); // mount immediately when opened; unmount after the close animation

  useEffect(() => {
    if (open) Animated.timing(x, { toValue: 0, duration: 220, useNativeDriver: true }).start();
    else Animated.timing(x, { toValue: -width, duration: 180, useNativeDriver: true }).start(({ finished }) => finished && setVisible(false));
  }, [open, width, x]);

  const go = (href) => { close(); setTimeout(() => router.navigate(href), 120); };
  const items = [
    ['home-outline', 'Home', '/home'],
    ['receipt-outline', 'My Bids', '/bids'],
    ['pricetags-outline', 'Game Rates', '/game-rates'],
    ['person-circle-outline', 'My Profile', '/profile'],
    ['wallet-outline', 'Practice Wallet', '/wallet'],
    ...(config?.starline?.enabled ? [['star-outline', `${config.starline.name} Results`, '/slots/starline']] : []),
    ...(config?.jackpot?.enabled ? [['trophy-outline', `${config.jackpot.name} Results`, '/slots/jackpot']] : []),
    ['grid-outline', 'Jodi Chart', '/charts?t=jodi'],
    ['calendar-outline', 'Panel Chart', '/charts?t=panna'],
    ['stats-chart-outline', 'Number Statistics', '/stats'],
    ['notifications-outline', 'Notifications', '/notifications'],
    ['settings-outline', 'Notification Settings', '/settings'],
    ['chatbubbles-outline', 'My Support Requests', '/tickets'],
    ['key-outline', 'Change Password', '/password'],
    ['shield-checkmark-outline', 'About & Disclaimer', '/about'],
  ];
  const share = async () => { close(); try { await Share.share({ message: `${config?.appName || 'App'} — ${config?.tagline || ''}` }); } catch { /* cancelled */ } };

  if (!visible) return null;
  return (
    <Modal transparent visible animationType="none" onRequestClose={close} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={close} accessibilityLabel="Close menu" />
      <Animated.View style={[styles.panel, { width, transform: [{ translateX: x }] }]}>
        <LinearGradient colors={G.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.head, { paddingTop: insets.top + 22 }]}>
          <Pressable onPress={close} style={styles.x} hitSlop={8} accessibilityLabel="Close"><Ionicons name="close" size={20} color={C.ink} /></Pressable>
          <View style={styles.avatar}><Txt w="black" size={S.xl} color={C.deep}>{initials(user?.name)}</Txt></View>
          <Txt w="bold" size={S.lg} style={{ marginTop: 10 }} numberOfLines={1}>{user?.name}</Txt>
          <Txt w="medium" size={S.sm} color={C.brown}>+91 {user?.phone}</Txt>
        </LinearGradient>
        <ScrollView contentContainerStyle={{ paddingVertical: 8 }}>
          {items.map(([icon, label, href]) => (
            <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={() => go(href)} style={({ pressed }) => [styles.item, pressed && { backgroundColor: C.amberSoft }]}>
              <View style={styles.icon}><Ionicons name={icon} size={20} color={C.deep} /></View>
              <Txt w="medium" style={{ flex: 1 }}>{label}</Txt>
              <Ionicons name="chevron-forward" size={17} color="#C3BBB3" />
            </Pressable>
          ))}
          <Pressable onPress={share} style={({ pressed }) => [styles.item, pressed && { backgroundColor: C.amberSoft }]}>
            <View style={styles.icon}><Ionicons name="share-social-outline" size={20} color={C.deep} /></View>
            <Txt w="medium" style={{ flex: 1 }}>Share App</Txt>
          </Pressable>
          <Pressable onPress={() => { close(); signOut(); }} style={styles.item}>
            <View style={[styles.icon, { backgroundColor: C.redSoft }]}><Ionicons name="log-out-outline" size={20} color={C.red} /></View>
            <Txt w="semibold" color={C.red}>Logout</Txt>
          </Pressable>
        </ScrollView>
        <Txt size={S.xs} color={C.muted} style={[styles.foot, { paddingBottom: insets.bottom + 14 }]}>{config?.appName} • v{Constants.expoConfig?.version || '1.0.0'}{'\n'}Results and demo points</Txt>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(20,12,6,0.45)' },
  panel: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: '#fff', borderTopRightRadius: 26, borderBottomRightRadius: 26, overflow: 'hidden' },
  head: { paddingHorizontal: 22, paddingBottom: 22 },
  x: { position: 'absolute', right: 14, top: 14, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.45)', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  avatar: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'rgba(255,255,255,0.7)' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 11 },
  icon: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.amberSoft, alignItems: 'center', justifyContent: 'center' },
  foot: { textAlign: 'center', paddingTop: 10, borderTopWidth: 1, borderColor: C.line },
});
