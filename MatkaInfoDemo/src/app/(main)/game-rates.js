import { ScrollView, StyleSheet, View } from 'react-native';
import { Header, StateView, Txt } from '../../components/ui';
import { useApi } from '../../lib/format';
import { C, S } from '../../lib/theme';

export default function GameRates() {
  const { data, error, loading, reload } = useApi('/play/games/rates', { pollMs: 30_000 });
  return (
    <View style={{ flex: 1 }}>
      <Header plain title="Game Rates" />
      <ScrollView contentContainerStyle={styles.content}>
        <StateView loading={loading && !data} error={error} onRetry={reload} />
        {data && <>
          <View style={styles.heading}>
            <Txt w="bold">Game</Txt>
            <Txt w="bold">Win per {data.cost} pts</Txt>
          </View>
          {Object.entries(data.games).map(([key, rule]) => (
            <View style={styles.row} key={key}>
              <Txt w="semibold" size={S.sm} style={{ flex: 1 }}>{rule.label}</Txt>
              <Txt w="bold" color={C.deep}>{rule.award.toLocaleString('en-IN')} pts</Txt>
            </View>
          ))}
          <Txt size={S.sm} color={C.sub}>Win points scale with the amount entered. Motor games charge per generated Panna and pay the rate for a matching Panna.</Txt>
        </>}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, gap: 8, paddingBottom: 28 },
  heading: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: C.amberSoft, padding: 12, borderRadius: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: C.line, borderRadius: 8, backgroundColor: '#fff', padding: 12 },
});
