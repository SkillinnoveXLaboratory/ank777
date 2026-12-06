import { useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Chips, Header, StateView, Txt } from '../../components/ui';
import { api } from '../../lib/api';
import { timeAgo, useApi } from '../../lib/format';
import { useSession } from '../../lib/session';
import { C, S, shadow } from '../../lib/theme';

const ICON = { practice: ['trophy-outline', C.deep, C.amberSoft], result: ['trophy', C.deep, C.amberSoft], market: ['time', C.blue, C.blueSoft], announce: ['megaphone', C.green, C.greenSoft] };

export default function Notifications() {
  const { setUnread } = useSession();
  const { data, error, loading, refreshing, reload, pull, setData } = useApi('/me/notifications');
  const [tab, setTab] = useState('all');
  useEffect(() => { if (data) setUnread(data.unread); }, [data, setUnread]);

  const markRead = async (ids, all = false) => {
    if (!data) return;
    const items = data.items.map((n) => (all || ids.includes(n.id) ? { ...n, read: true } : n));
    setData({ items, unread: items.filter((n) => !n.read).length });
    try { await api('/me/notifications/read', { method: 'POST', body: all ? { all: true } : { ids } }); } catch { /* next refresh fixes */ }
  };
  const open = (n) => {
    if (!n.read) markRead([n.id]);
    if (n.type === 'practice') router.push({ pathname: '/bids', params: { marketId: n.marketId, status: 'won' } });
    else if (n.marketId) router.push(`/market/${n.marketId}`);
  };
  const items = (data?.items || []).filter((n) => tab === 'all' || n.type === tab);

  return (
    <View style={{ flex: 1 }}>
      <Header title="Notifications" subtitle={data ? `${data.unread} unread` : ''} right={data?.unread ? (
        <Pressable onPress={() => markRead([], true)} style={styles.markAll}><Txt w="bold" size={S.xs}>Mark all read</Txt></Pressable>
      ) : null} />
      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        contentContainerStyle={{ padding: 14, paddingBottom: 24 }}
        ListHeaderComponent={<Chips options={[['all', 'All'], ['result', 'Results'], ['practice', 'Wins'], ['market', 'Market'], ['announce', 'News']]} value={tab} onChange={setTab} style={{ marginBottom: 12 }} />}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pull} colors={[C.orange]} />}
        ListEmptyComponent={<StateView loading={loading && !data} error={error} onRetry={reload} empty="No notifications yet. You'll see results and announcements here." emptyIcon="notifications-off-outline" />}
        renderItem={({ item: n }) => {
          const [icon, fg, bg] = ICON[n.type] || ICON.announce;
          return (
            <Pressable onPress={() => open(n)} style={({ pressed }) => [styles.card, !n.read && styles.unread, pressed && { transform: [{ scale: 0.99 }] }]}>
              <View style={[styles.ic, { backgroundColor: bg }]}><Ionicons name={icon} size={20} color={fg} /></View>
              <View style={{ flex: 1 }}>
                <Txt w={n.read ? 'semibold' : 'bold'} style={{ paddingRight: 14 }}>{n.title}</Txt>
                <Txt size={S.sm} color={C.sub}>{n.body}</Txt>
                <Txt size={S.xs} color={C.muted} style={{ marginTop: 4 }}>{timeAgo(n.createdAt)}</Txt>
              </View>
              {!n.read && <View style={styles.dot} />}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  markAll: { backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16 },
  card: { flexDirection: 'row', gap: 12, backgroundColor: '#fff', borderRadius: 18, padding: 14, marginBottom: 10, ...shadow(1) },
  unread: { backgroundColor: '#FFFBF2', borderLeftWidth: 4, borderLeftColor: C.orange },
  ic: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 16, right: 14, width: 9, height: 9, borderRadius: 5, backgroundColor: C.red },
});
