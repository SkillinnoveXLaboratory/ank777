import { ScrollView, View } from 'react-native';
import { Header } from '../../components/ui';
import SupportContent from '../../components/SupportContent';
import { C } from '../../lib/theme';

export default function Help() {
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Help & Support" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}><SupportContent /></ScrollView>
    </View>
  );
}
