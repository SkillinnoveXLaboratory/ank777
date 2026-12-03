import { useState } from 'react';
import { View } from 'react-native';
import { Btn, Card, Txt } from './ui';
import { upiActivityMessage } from '../lib/upi-result';
import { C, S } from '../lib/theme';

const examples = [
  [
    ['Success', { resultCode: -1, extra: { response: 'Status=SUCCESS' } }],
    ['Failure', { resultCode: -1, extra: { response: 'Status=FAILURE' } }],
  ],
  [
    ['Pending', { resultCode: -1, extra: { response: 'Status=SUBMITTED' } }],
    ['Closed', { resultCode: 0 }],
  ],
];

export default function UpiResultPreview() {
  const [message, setMessage] = useState('');
  return (
    <Card style={{ gap: 10 }}>
      <Txt w="bold">UPI result preview</Txt>
      <Txt size={S.sm} color={C.sub}>Sample Android responses for development testing.</Txt>
      {examples.map((row) => (
        <View key={row[0][0]} style={{ flexDirection: 'row', gap: 8 }}>
          {row.map(([label, result]) => (
            <Btn key={label} title={label} kind="outline" small style={{ flex: 1 }} onPress={() => setMessage(upiActivityMessage(result))} />
          ))}
        </View>
      ))}
      {!!message && <Txt size={S.sm} accessibilityLiveRegion="polite">{message}</Txt>}
    </Card>
  );
}
