import { ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { Card, Header, Logo, Txt } from '../../components/ui';
import { useSession } from '../../lib/session';
import { C, S } from '../../lib/theme';

export default function About() {
  const { config } = useSession();
  return (
    <View style={{ flex: 1 }}>
      <Header title="About & Disclaimer" />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }}>
        <View style={{ alignItems: 'center', paddingVertical: 18 }}>
          <Logo size={100} ring={false} />
          <Txt w="black" size={S.xl} style={{ marginTop: 10 }}>{config?.appName}</Txt>
          {!!config?.tagline && <Txt color={C.sub}>{config.tagline}</Txt>}
          <Txt size={S.xs} color={C.muted} style={{ marginTop: 4 }}>Version {Constants.expoConfig?.version || '1.0.0'}</Txt>
        </View>
        {!!config?.about && (
          <Card style={{ marginBottom: 12 }}>
            <Txt w="bold" size={S.md} style={{ marginBottom: 6 }}>About the app</Txt>
            <Txt color={C.sub}>{config.about}</Txt>
          </Card>
        )}
        {!!config?.disclaimer && (
          <Card style={{ backgroundColor: '#FFF8EC', borderWidth: 1, borderColor: C.amberLine }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <Ionicons name="shield-checkmark" size={20} color={C.brown} />
              <Txt w="bold" size={S.md} color={C.brown}>Disclaimer</Txt>
            </View>
            <Txt color={C.sub}>{config.disclaimer}</Txt>
          </Card>
        )}
      </ScrollView>
    </View>
  );
}
