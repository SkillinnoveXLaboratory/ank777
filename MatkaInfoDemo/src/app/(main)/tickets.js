import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, Header, Pill, StateView, Txt } from '../../components/ui';
import { timeAgo, useApi } from '../../lib/format';
import { C, S } from '../../lib/theme';

const TONE = { open: ['Waiting', C.blue, C.blueSoft], answered: ['Answered', C.green, C.greenSoft], closed: ['Closed', C.gray, C.graySoft] };

export default function Tickets() {
  const { data, error, loading, refreshing, reload, pull } = useApi('/me/tickets');
  return (
    <View style={{ flex: 1 }}>
      <Header title="My Support Requests" />
      <FlatList
        data={data || []}
        keyExtractor={(t) => t._id}
        contentContainerStyle={{ padding: 14, paddingBottom: 24, gap: 10 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pull} colors={[C.orange]} />}
        ListEmptyComponent={<StateView loading={loading && !data} error={error} onRetry={reload} empty="You haven't sent any requests yet." emptyIcon="chatbubbles-outline" />}
        renderItem={({ item: t }) => {
          const [label, fg, bg] = TONE[t.status] || TONE.open;
          return (
            <Card>
              <View style={styles.head}><Txt w="bold" style={{ flex: 1 }}>{t.subject}</Txt><Pill label={label} fg={fg} bg={bg} /></View>
              <Txt size={S.sm} color={C.sub} style={{ marginTop: 6 }}>{t.message}</Txt>
              <Txt size={S.xs} color={C.muted} style={{ marginTop: 6 }}>{timeAgo(t.createdAt)}</Txt>
              {!!t.reply && (
                <View style={styles.reply}>
                  <Ionicons name="return-down-forward" size={18} color={C.green} />
                  <View style={{ flex: 1 }}><Txt w="semibold" size={S.sm} color={C.green}>Support team</Txt><Txt size={S.sm}>{t.reply}</Txt></View>
                </View>
              )}
            </Card>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reply: { flexDirection: 'row', gap: 10, backgroundColor: C.greenSoft, borderRadius: 14, padding: 12, marginTop: 12 },
});
