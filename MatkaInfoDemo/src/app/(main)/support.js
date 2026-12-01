import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Btn, Card, Header, Section, Txt } from '../../components/ui';
import SupportContent from '../../components/SupportContent';
import { api } from '../../lib/api';
import { useSession } from '../../lib/session';
import { C, F, S } from '../../lib/theme';

export default function Support() {
  const { notify } = useSession();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (message.trim().length < 5) return notify('Please describe your issue (at least 5 characters).', 'err');
    setBusy(true);
    try {
      await api('/me/tickets', { method: 'POST', body: { message: message.trim() } });
      setMessage(''); notify('Request sent. We will reply soon.');
    } catch (e) { notify(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title="Help & Support" />
      <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        <SupportContent />
        <Section title="Send us a message" right={
          <Pressable onPress={() => router.push('/tickets')} style={styles.link}><Txt w="bold" size={S.sm} color={C.deep}>My requests</Txt><Ionicons name="chevron-forward" size={16} color={C.deep} /></Pressable>
        } />
        <Card>
          <TextInput value={message} onChangeText={setMessage} placeholder="Describe your issue…" placeholderTextColor="#A9A29B" multiline maxLength={1000} style={styles.textarea} />
          <Txt size={S.xs} color={C.muted} style={{ textAlign: 'right', marginVertical: 6 }}>{message.length}/1000</Txt>
          <Btn title="Submit Request" icon="send" onPress={send} loading={busy} />
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  link: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  textarea: { minHeight: 110, borderWidth: 1.2, borderColor: C.line, borderRadius: 14, padding: 14, textAlignVertical: 'top', fontFamily: F.regular, fontSize: S.base, color: C.ink },
});
