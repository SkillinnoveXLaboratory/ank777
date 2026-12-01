import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Card, Section, StateView, Txt } from './ui';
import { C, G, S, shadow } from '../lib/theme';
import { useSession } from '../lib/session';

export const openWhatsApp = (n) => Linking.openURL(`https://wa.me/${n.length === 10 ? `91${n}` : n.replace(/\D/g, '')}`);
export const openCall = (n) => Linking.openURL(`tel:${n}`);

/** Contacts + FAQ, all from the admin-managed app settings. */
export default function SupportContent() {
  const { config, notify } = useSession();
  const [open, setOpen] = useState(0);
  if (!config) return <StateView loading />;
  const { whatsapp, phone, email, hours } = config.contacts || {};
  const safe = (fn) => async () => { try { await fn(); } catch { notify('Could not open this app on your phone.', 'err'); } };
  const cards = [
    whatsapp && { key: 'wa', icon: 'logo-whatsapp', color: C.wa, label: 'WhatsApp', value: whatsapp, onPress: safe(() => openWhatsApp(whatsapp)) },
    phone && { key: 'call', icon: 'call', color: C.deep, label: 'Call us', value: phone, onPress: safe(() => openCall(phone)) },
    email && { key: 'mail', icon: 'mail', color: C.blue, label: 'Email', value: email, onPress: safe(() => Linking.openURL(`mailto:${email}`)) },
  ].filter(Boolean);
  return (
    <View>
      <LinearGradient colors={G.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroIc}><Ionicons name="headset" size={28} color={C.ink} /></View>
        <View style={{ flex: 1 }}>
          <Txt w="bold" size={S.md}>{"We're here to help"}</Txt>
          <Txt size={S.sm} color={C.brown}>{hours ? `Support hours: ${hours}` : 'Reach us any time'}</Txt>
        </View>
      </LinearGradient>
      {cards.length > 0 && (
        <View style={styles.cards}>
          {cards.map((c) => (
            <Pressable key={c.key} onPress={c.onPress} style={({ pressed }) => [styles.contact, pressed && { transform: [{ scale: 0.97 }] }]}>
              <View style={[styles.cIc, { backgroundColor: c.color }]}><Ionicons name={c.icon} size={20} color="#fff" /></View>
              <Txt w="bold" size={S.sm}>{c.label}</Txt>
              <Txt size={S.xs} color={C.muted} numberOfLines={1}>{c.value}</Txt>
            </Pressable>
          ))}
        </View>
      )}
      {config.faqs?.length > 0 && <>
        <Section title="Frequently Asked Questions" />
        {config.faqs.map((f, i) => (
          <Card key={i} style={styles.faq} onPress={() => setOpen(open === i ? -1 : i)}>
            <View style={styles.faqHead}>
              <Txt w="semibold" style={{ flex: 1 }}>{f.q}</Txt>
              <Ionicons name={open === i ? 'chevron-up' : 'chevron-down'} size={19} color={C.sub} />
            </View>
            {open === i && <Txt size={S.sm} color={C.sub} style={{ marginTop: 8 }}>{f.a}</Txt>}
          </Card>
        ))}
      </>}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 20, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14, ...shadow(2) },
  heroIc: { width: 54, height: 54, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.55)', alignItems: 'center', justifyContent: 'center' },
  cards: { flexDirection: 'row', gap: 10, marginTop: 14 },
  contact: { flex: 1, backgroundColor: '#fff', borderRadius: 18, paddingVertical: 16, paddingHorizontal: 6, alignItems: 'center', gap: 4, ...shadow(1) },
  cIc: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  faq: { marginBottom: 10, paddingVertical: 14 },
  faqHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
