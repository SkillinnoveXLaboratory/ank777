import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, G, S, shadow } from '../lib/theme';

export function Txt({ w = 'regular', size = S.base, color = C.ink, style, children, ...rest }) {
  return <Text {...rest} style={[{ fontFamily: F[w], fontSize: size, color, lineHeight: Math.round(size * 1.45) }, style]}>{children}</Text>;
}

export function Logo({ size = 96, ring = true }) {
  return (
    <View style={[ring && styles.logoRing, { width: size + (ring ? 16 : 0), height: size + (ring ? 16 : 0), borderRadius: (size + 16) / 2 }]}>
      <Image source={require('../../assets/ank777.png')} style={{ width: size, height: size, borderRadius: size / 2 }} accessibilityLabel="App logo" />
    </View>
  );
}

export function Header({ title, subtitle, right, back = true, plain = false }) {
  const insets = useSafeAreaInsets();
  const layout = [styles.header, { paddingTop: insets.top + 10 }];
  const content = (
    <>
      {back ? (
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} style={[styles.headerBtn, plain && styles.headerBtnPlain]} hitSlop={8} accessibilityLabel="Back">
          <Ionicons name="arrow-back" size={22} color={C.ink} />
        </Pressable>
      ) : <View style={{ width: 8 }} />}
      <View style={{ flex: 1 }}>
        <Txt w="bold" size={S.lg} numberOfLines={1}>{title}</Txt>
        {!!subtitle && <Txt size={S.xs} color={C.brown} numberOfLines={1}>{subtitle}</Txt>}
      </View>
      {right}
    </>
  );
  return plain ? <View style={[...layout, styles.headerPlain]}>{content}</View> : (
    <LinearGradient colors={G.header} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={layout}>{content}</LinearGradient>
  );
}

export function Btn({ title, onPress, kind = 'primary', icon, loading, disabled, style, small }) {
  const off = disabled || loading;
  const content = (
    <View style={[styles.btnInner, small && { height: 42 }]}>
      {loading ? <ActivityIndicator color={kind === 'primary' || kind === 'green' ? '#fff' : C.deep} /> : <>
        {icon && <Ionicons name={icon} size={small ? 17 : 19} color={kind === 'green' ? '#fff' : kind === 'primary' ? C.ink : C.deep} />}
        <Txt w="bold" size={small ? S.sm : S.base} color={kind === 'green' ? '#fff' : kind === 'primary' ? C.ink : C.deep} style={{ letterSpacing: 0.3 }}>{title}</Txt>
      </>}
    </View>
  );
  return (
    <Pressable onPress={onPress} disabled={off} style={({ pressed }) => [styles.btn, kind === 'outline' && styles.btnOutline, kind === 'green' && styles.btnGreen, kind === 'soft' && styles.btnSoft, off && { opacity: 0.55 }, pressed && { transform: [{ scale: 0.98 }] }, style]}>
      {kind === 'primary' ? <LinearGradient colors={G.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.btnGrad}>{content}</LinearGradient> : content}
    </Pressable>
  );
}

export function Field({ icon, right, error, style, inputStyle, ...props }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={style}>
      <View style={[styles.field, focus && styles.fieldFocus, !!error && styles.fieldError]}>
        {icon && <Ionicons name={icon} size={19} color={focus ? C.deep : C.muted} />}
        <TextInput placeholderTextColor="#A9A29B" {...props} onFocus={(e) => { setFocus(true); props.onFocus?.(e); }} onBlur={(e) => { setFocus(false); props.onBlur?.(e); }} style={[styles.input, inputStyle]} />
        {right}
      </View>
    </View>
  );
}

export function PasswordField(props) {
  const [show, setShow] = useState(false);
  return <Field icon="lock-closed-outline" secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} {...props}
    right={<Pressable onPress={() => setShow(!show)} hitSlop={10} accessibilityLabel="Show password"><Ionicons name={show ? 'eye-outline' : 'eye-off-outline'} size={20} color={C.sub} /></Pressable>} />;
}

export function PhoneField({ value, onChangeText, ...rest }) {
  return (
    <View style={styles.phoneRow}>
      <View style={styles.cc}><View style={styles.flag}><View style={{ flex: 1, backgroundColor: '#FF9933' }} /><View style={{ flex: 1, backgroundColor: '#fff' }} /><View style={{ flex: 1, backgroundColor: '#138808' }} /></View><Txt w="semibold">+91</Txt></View>
      <Field icon="call-outline" style={{ flex: 1 }} value={value} onChangeText={(t) => onChangeText(t.replace(/\D/g, '').slice(0, 10))} keyboardType="number-pad" placeholder="Mobile Number" maxLength={10} {...rest} />
    </View>
  );
}

export const Card = ({ children, style, onPress }) => onPress
  ? <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { transform: [{ scale: 0.99 }] }, style]}>{children}</Pressable>
  : <View style={[styles.card, style]}>{children}</View>;

export function Chips({ options, value, onChange, style }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[{ flexGrow: 0 }, style]} contentContainerStyle={styles.chips}>
      {options.map(([k, label]) => (
        <Pressable key={String(k)} onPress={() => onChange(k)} style={[styles.chip, value === k && styles.chipOn]}>
          <Txt w={value === k ? 'bold' : 'medium'} size={S.sm} color={value === k ? C.ink : C.sub}>{label}</Txt>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function Segmented({ options, value, onChange }) {
  return (
    <View style={styles.seg}>
      {options.map(([k, label]) => (
        <Pressable key={k} onPress={() => onChange(k)} style={styles.segItem}>
          {value === k ? <LinearGradient colors={G.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.segOn}><Txt w="bold">{label}</Txt></LinearGradient> : <Txt w="medium" color={C.sub}>{label}</Txt>}
        </Pressable>
      ))}
    </View>
  );
}

export function Toggle({ value, onChange }) {
  return (
    <Pressable onPress={() => onChange(!value)} style={[styles.toggle, value && { backgroundColor: C.orange }]} accessibilityRole="switch" accessibilityState={{ checked: value }}>
      <View style={[styles.knob, value && { transform: [{ translateX: 20 }] }]} />
    </Pressable>
  );
}

export function StateView({ loading, error, onRetry, empty, emptyIcon = 'file-tray-outline' }) {
  if (loading) return <View style={styles.state}><ActivityIndicator size="large" color={C.orange} /></View>;
  if (error) return (
    <View style={styles.state}>
      <Ionicons name="cloud-offline-outline" size={44} color={C.muted} />
      <Txt color={C.sub} style={{ textAlign: 'center', marginVertical: 10 }}>{error}</Txt>
      {onRetry && <Btn title="Try again" kind="outline" small onPress={onRetry} style={{ width: 160 }} />}
    </View>
  );
  if (empty) return <View style={styles.state}><Ionicons name={emptyIcon} size={44} color={C.muted} /><Txt color={C.sub} style={{ textAlign: 'center', marginTop: 10 }}>{empty}</Txt></View>;
  return null;
}

export const Section = ({ title, right, style }) => (
  <View style={[styles.section, style]}><Txt w="bold" size={S.md}>{title}</Txt>{right}</View>
);

export function Pill({ label, fg, bg, style }) {
  return <View style={[styles.pill, { backgroundColor: bg }, style]}><Txt w="bold" size={S.xs} color={fg}>{label}</Txt></View>;
}

export const ErrorText = ({ children }) => (children ? <View style={styles.errorBox}><Ionicons name="alert-circle" size={17} color={C.red} /><Txt size={S.sm} w="medium" color={C.red} style={{ flex: 1 }}>{children}</Txt></View> : null);

export const styles = StyleSheet.create({
  logoRing: { backgroundColor: 'rgba(255,255,255,0.55)', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 14 },
  headerPlain: { borderBottomWidth: 1, borderColor: C.line, backgroundColor: '#fff', paddingBottom: 10 },
  headerBtnPlain: { backgroundColor: C.amberSoft, borderRadius: 10 },
  headerBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.5)', alignItems: 'center', justifyContent: 'center' },
  btn: { borderRadius: 14, overflow: 'hidden' },
  btnGrad: { borderRadius: 14 },
  btnInner: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18 },
  btnOutline: { borderWidth: 1.5, borderColor: C.amber, backgroundColor: '#fff' },
  btnGreen: { backgroundColor: C.green, ...shadow(2) },
  btnSoft: { backgroundColor: C.amberSoft },
  field: { height: 54, borderWidth: 1.2, borderColor: C.line, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, backgroundColor: '#fff' },
  fieldFocus: { borderColor: C.orange, backgroundColor: '#FFFCF7' },
  fieldError: { borderColor: C.red },
  input: { flex: 1, height: '100%', fontFamily: F.medium, fontSize: S.base, color: C.ink, outlineStyle: 'none' },
  phoneRow: { flexDirection: 'row', gap: 10 },
  cc: { width: 96, height: 54, borderWidth: 1.2, borderColor: C.line, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#fff' },
  flag: { width: 20, height: 14, borderRadius: 2, overflow: 'hidden', borderWidth: 0.5, borderColor: '#ddd' },
  card: { backgroundColor: C.card, borderRadius: 18, padding: 16, ...shadow(1) },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { height: 38, paddingHorizontal: 16, borderRadius: 19, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  chipOn: { backgroundColor: C.gold, borderColor: C.amber },
  seg: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 16, padding: 5, ...shadow(1) },
  segItem: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  segOn: { ...StyleSheet.absoluteFillObject, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  toggle: { width: 48, height: 28, borderRadius: 14, backgroundColor: '#D9D2CA', padding: 3 },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff', ...shadow(1) },
  state: { paddingVertical: 50, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center' },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 10 },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20, alignSelf: 'flex-start' },
  errorBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.redSoft, padding: 12, borderRadius: 12 },
});
