import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Logo } from './ui';
import { C } from '../lib/theme';

// Uses plain Text so it can render before custom fonts finish loading.
export default function Splash({ name, tagline, error, onRetry }) {
  return (
    <View style={styles.wrap}>
      <Logo size={150} ring={false} />
      {!!name && <Text style={styles.name}>{name}</Text>}
      {!!tagline && <Text style={styles.tag}>{tagline}</Text>}
      {error ? (
        <>
          <Text style={styles.err}>{error}</Text>
          <Text style={styles.retry} onPress={onRetry}>Tap to retry</Text>
        </>
      ) : <ActivityIndicator color={C.orange} style={{ marginTop: 30 }} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', padding: 24 },
  name: { fontSize: 30, fontWeight: '800', color: C.ink, marginTop: 18, letterSpacing: 1 },
  tag: { fontSize: 14, color: C.muted, marginTop: 4 },
  err: { color: C.red, marginTop: 26, textAlign: 'center', fontSize: 14 },
  retry: { color: C.deep, fontWeight: '700', marginTop: 10, fontSize: 15 },
});
