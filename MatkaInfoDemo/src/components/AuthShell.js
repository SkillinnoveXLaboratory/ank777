import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo, Txt } from './ui';
import { C, G, S } from '../lib/theme';
import { useSession } from '../lib/session';

/** Orange top with the round logo badge and a white sheet below — matches the login design. */
export default function AuthShell({ title, subtitle, back = true, children }) {
  const insets = useSafeAreaInsets();
  const { config } = useSession();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#fff' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
        <LinearGradient colors={G.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.top, { paddingTop: insets.top + 24 }]}>
          <View style={[styles.circle, { width: 240, height: 240, right: -80, top: -70 }]} />
          <View style={[styles.circle, { width: 130, height: 130, left: -45, bottom: 40 }]} />
          <View style={[styles.circle, { width: 60, height: 60, right: 40, bottom: 70, opacity: 0.7 }]} />
          {back && (
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))} style={[styles.back, { top: insets.top + 14 }]} accessibilityLabel="Back">
              <Ionicons name="chevron-back" size={22} color={C.ink} />
            </Pressable>
          )}
          <View style={styles.badgeOuter}><Logo size={112} /></View>
          {!!config?.appName && <Txt w="black" size={S.xl} style={{ marginTop: 10, letterSpacing: 1 }}>{config.appName}</Txt>}
        </LinearGradient>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 28 }]}>
          <Txt w="black" size={S.xxl - 2} style={{ textAlign: 'center' }}>{title}</Txt>
          {!!subtitle && <Txt size={S.sm} color={C.sub} style={{ textAlign: 'center', marginTop: 4, marginBottom: 22 }}>{subtitle}</Txt>}
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'center', paddingBottom: 54, overflow: 'hidden' },
  circle: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.14)' },
  back: { position: 'absolute', left: 18, width: 44, height: 44, borderRadius: 22, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  badgeOuter: { padding: 10, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)' },
  sheet: { flex: 1, backgroundColor: '#fff', borderTopLeftRadius: 32, borderTopRightRadius: 32, marginTop: -30, paddingHorizontal: 22, paddingTop: 28 },
});
