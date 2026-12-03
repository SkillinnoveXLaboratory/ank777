import { View } from 'react-native';
import { Btn, Field } from './ui';

const presets = [[300, 500], [1000, 10000]];

export default function PointAmountFields({ amount, onChange, disabled, maxPoints }) {
  return (
    <>
      {presets.map((row) => (
        <View key={row[0]} style={{ flexDirection: 'row', gap: 8 }}>
          {row.map((preset) => (
            <Btn key={preset} title={preset.toLocaleString()} kind={Number(amount) === preset ? 'primary' : 'outline'}
              onPress={() => onChange(String(preset))} disabled={disabled || preset > maxPoints} small style={{ flex: 1 }} />
          ))}
        </View>
      ))}
      <Field value={amount} onChangeText={onChange} keyboardType="number-pad" placeholder="Or enter a custom amount"
        accessibilityLabel="Custom points amount" editable={!disabled} />
    </>
  );
}
