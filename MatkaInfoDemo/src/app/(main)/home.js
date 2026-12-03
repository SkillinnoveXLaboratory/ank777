import { useCallback, useState } from 'react';
import { Dimensions, FlatList, Image, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pill, StateView, Txt } from '../../components/ui';
import Marquee from '../../components/Marquee';
import { useDrawer } from '../../components/Drawer';
import { openCall, openWhatsApp } from '../../components/SupportContent';
import { useSession } from '../../lib/session';
import { fmt12, practiceEntryLabel, useApi } from '../../lib/format';
import { C, G, S, STATUS, shadow } from '../../lib/theme';

export default function Home() {
  const insets = useSafeAreaInsets();
  const openDrawer = useDrawer();
  const { config, unread, refreshConfig, refreshUnread, notify } = useSession();
  const markets = useApi('/markets', { auth: false, pollMs: 60_000 });
  const [pulling, setPulling] = useState(false);

  const onRefresh = useCallback(async () => {
    setPulling(true);
    await Promise.all([markets.pull(), refreshConfig(), refreshUnread()]);
    setPulling(false);
  }, [markets, refreshConfig, refreshUnread]);

  const contacts = config?.contacts || {};
  const tryOpen = (fn) => async () => { try { await fn(); } catch { notify('Could not open this app on your phone.', 'err'); } };

  const header = (
    <View>
      {!!config?.announcement && <Marquee text={config.announcement} />}
      {(config?.starline?.enabled || config?.jackpot?.enabled) && (
        <View style={styles.quick}>
          {config.starline.enabled && <QuickButton label={config.starline.name} onPress={() => router.push('/slots/starline')} />}
          {config.jackpot.enabled && <QuickButton label={config.jackpot.name} onPress={() => router.push('/slots/jackpot')} />}
        </View>
      )}
      {(contacts.whatsapp || contacts.phone) && (
        <View style={styles.contacts}>
          {!!contacts.whatsapp && (
            <Pressable onPress={tryOpen(() => openWhatsApp(contacts.whatsapp))} style={styles.contact} accessibilityLabel="WhatsApp support">
              <View style={[styles.cIc, { backgroundColor: C.wa }]}><Ionicons name="logo-whatsapp" size={17} color="#fff" /></View>
              <Txt w="semibold" size={S.base}>{contacts.whatsapp}</Txt>
            </Pressable>
          )}
          {!!contacts.phone && (
            <Pressable onPress={tryOpen(() => openCall(contacts.phone))} style={styles.contact} accessibilityLabel="Call support">
              <View style={[styles.cIc, { backgroundColor: C.ink }]}><Ionicons name="call" size={15} color="#fff" /></View>
              <Txt w="semibold" size={S.base}>{contacts.phone}</Txt>
            </Pressable>
          )}
        </View>
      )}
      {config?.banners?.length > 0 && <Banners banners={config.banners} />}
      <View style={styles.listHead}>
        <Txt w="bold" size={S.md}>{"Today's Markets"}</Txt>
        {markets.data && <Txt size={S.xs} w="medium" color={C.muted}>{markets.data.length} markets</Txt>}
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <Pressable onPress={openDrawer} style={styles.burger} hitSlop={10} accessibilityLabel="Open menu">
          <View style={[styles.bar, { width: 24 }]} /><View style={[styles.bar, { width: 16 }]} /><View style={[styles.bar, { width: 24 }]} />
        </Pressable>
        <Txt w="black" size={S.xl} style={{ flex: 1, letterSpacing: 0.3 }} numberOfLines={1}>{config?.appName || ''}</Txt>
        <Pressable onPress={() => router.push('/wallet')} hitSlop={4} accessibilityRole="button" accessibilityLabel="Practice Wallet">
          <LinearGradient colors={G.brand} style={styles.headerIcon}>
            <Ionicons name="wallet-outline" size={21} color={C.ink} />
          </LinearGradient>
        </Pressable>
        <Pressable onPress={() => router.push('/notifications')} accessibilityLabel="Notifications">
          <LinearGradient colors={G.brand} style={styles.headerIcon}>
            <Ionicons name="notifications" size={21} color={C.ink} />
          </LinearGradient>
          {unread > 0 && <View style={styles.badge}><Txt w="bold" size={10} color="#fff" style={{ lineHeight: 13 }}>{unread > 9 ? '9+' : unread}</Txt></View>}
        </Pressable>
      </View>
      <FlatList
        data={markets.data || []}
        keyExtractor={(m) => m.id}
        ListHeaderComponent={header}
        renderItem={({ item }) => <MarketCard m={item} />}
        contentContainerStyle={{ paddingBottom: 24 }}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={onRefresh} colors={[C.orange]} tintColor={C.orange} />}
        ListEmptyComponent={<StateView loading={markets.loading} error={markets.error} onRetry={markets.reload} empty="No markets are available right now." emptyIcon="storefront-outline" />}
        ListFooterComponent={markets.data?.length ? <Txt size={S.xs} color={C.muted} style={styles.foot}>Pull down to refresh • Results update automatically</Txt> : null}
      />
    </View>
  );
}

function QuickButton({ label, onPress }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ flex: 1 }, pressed && { transform: [{ scale: 0.97 }] }]}>
      <LinearGradient colors={G.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.quickBtn}>
        <View style={styles.quickPlay}><Ionicons name="play" size={14} color="#fff" style={{ marginLeft: 2 }} /></View>
        <Txt w="bold" size={S.base} numberOfLines={1} style={{ flex: 1 }}>{label}</Txt>
      </LinearGradient>
    </Pressable>
  );
}

function Banners({ banners }) {
  const w = Dimensions.get('window').width - 28;
  return (
    <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ marginTop: 14 }} contentContainerStyle={{ paddingHorizontal: 14, gap: 10 }}>
      {banners.map((b, i) => (
        <Pressable key={i} disabled={!b.link} onPress={() => Linking.openURL(b.link).catch(() => {})}>
          <Image source={{ uri: b.imageUrl }} style={{ width: w, height: w * 0.38, borderRadius: 18, backgroundColor: C.amberSoft }} resizeMode="cover" accessibilityLabel={b.title || 'Banner'} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

function MarketCard({ m }) {
  const canPlay = !!(m.entryWindow?.open || m.entryWindow?.close);
  const st = m.entryWindow
    ? STATUS[canPlay ? 'running' : m.entryWindow.reason === 'holiday' ? 'holiday' : 'closed']
    : STATUS[m.status] || STATUS.closed;
  const declared = m.result?.complete;
  return (
    <Pressable onPress={() => router.push(`/market/${m.id}`)} style={({ pressed }) => [styles.card, pressed && { transform: [{ scale: 0.99 }] }]}>
      <View style={[styles.accent, { backgroundColor: st.fg }]} />
      <View style={{ flex: 1, paddingLeft: 6 }}>
        <Txt w="bold" size={S.md} numberOfLines={1} style={{ letterSpacing: 0.3 }}>{m.name}</Txt>
        <Txt w="black" size={S.lg + 1} color={declared ? C.deep : m.result ? C.orange : '#C9A66B'} style={{ letterSpacing: 2, marginVertical: 2 }}>{m.text}</Txt>
        <View style={styles.times}>
          <View><Txt size={S.xs} color={C.muted}>Open Time</Txt><Txt w="semibold" size={S.sm}>{fmt12(m.openTime)}</Txt></View>
          <View style={styles.divider} />
          <View><Txt size={S.xs} color={C.muted}>Close Time</Txt><Txt w="semibold" size={S.sm}>{fmt12(m.closeTime)}</Txt></View>
        </View>
        {canPlay && (
          <Pressable onPress={(event) => { event.stopPropagation(); router.push(`/play/${m.id}`); }}
            accessibilityRole="button" accessibilityLabel={`Play ${m.name}`} style={styles.practiceButton}>
            <Ionicons name="game-controller-outline" size={16} color={C.brown} />
            <Txt w="bold" size={S.xs} color={C.brown}>Play</Txt>
          </Pressable>
        )}
      </View>
      <View style={styles.side}>
        <Pill label={m.entryWindow ? practiceEntryLabel(m.entryWindow) : m.statusLabel} fg={st.fg} bg={st.bg} style={{ alignSelf: 'center' }} />
        <Pressable onPress={() => router.push(`/charts?m=${m.id}`)} hitSlop={6} accessibilityLabel={`${m.name} chart`}>
          <LinearGradient colors={G.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.play}>
            <Ionicons name="play" size={22} color="#fff" style={{ marginLeft: 3 }} />
          </LinearGradient>
        </Pressable>
        <Txt w="semibold" size={S.xs} color={C.sub}>View Chart</Txt>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingBottom: 12, backgroundColor: '#fff', ...shadow(1), zIndex: 2 },
  burger: { gap: 5, paddingVertical: 4 },
  bar: { height: 3, borderRadius: 2, backgroundColor: C.ink },
  headerIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: '#fff' },
  quick: { flexDirection: 'row', gap: 12, paddingHorizontal: 14, paddingTop: 14, backgroundColor: '#fff' },
  quickBtn: { height: 48, borderRadius: 24, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 7, paddingRight: 12, ...shadow(2) },
  quickPlay: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  contacts: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 14, backgroundColor: '#fff', borderBottomLeftRadius: 22, borderBottomRightRadius: 22, ...shadow(1) },
  contact: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  cIc: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  listHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, marginTop: 18, marginBottom: 10 },
  card: { flexDirection: 'row', backgroundColor: '#fff', marginHorizontal: 14, marginBottom: 12, borderRadius: 18, paddingVertical: 14, paddingRight: 12, paddingLeft: 12, overflow: 'hidden', ...shadow(1) },
  accent: { position: 'absolute', left: 0, top: 16, bottom: 16, width: 4, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  times: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 2 },
  practiceButton: { alignSelf: 'flex-start', flexDirection: 'row', gap: 6, alignItems: 'center',
    marginTop: 8, paddingHorizontal: 12, minHeight: 44, borderRadius: 12, backgroundColor: C.amberSoft },
  divider: { width: 1, height: 28, backgroundColor: C.line },
  side: { width: 84, alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  play: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: C.amberSoft },
  foot: { textAlign: 'center', marginTop: 4 },
});
