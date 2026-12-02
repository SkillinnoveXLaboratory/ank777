import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Btn, Field, Segmented, StateView, Txt } from './ui';
import { useApi } from '../lib/format';
import { C, S } from '../lib/theme';

const tiles = [
  { game: 'ank', label: 'Single Ank', icon: 'dice-outline', background: ['#E5EFFF', '#F9FBFF'], ink: '#244987' },
  { game: 'jodi', label: 'Jodi Digit', icon: 'copy-outline', background: ['#EFE5FF', '#FCF9FF'], ink: '#6236A0' },
  { game: 'single', label: 'Single Panna', icon: 'diamond-outline', background: ['#E0F6FF', '#F7FCFF'], ink: '#075A75' },
  { game: 'double', label: 'Double Panna', icon: 'layers-outline', background: ['#E1F6F0', '#F9FFFD'], ink: '#176350' },
  { game: 'triple', label: 'Triple Panna', icon: 'albums-outline', background: ['#E6F2DE', '#F9FCF6'], ink: '#375D23' },
  { game: 'sp_motor', label: 'SP Motor', icon: 'settings-outline', background: ['#FFF0D3', '#FFFBF4'], ink: '#81470A' },
  { game: 'dp_motor', label: 'DP Motor', icon: 'construct-outline', background: ['#FFE5DE', '#FFF9F5'], ink: '#913B29' },
  { game: 'half_open', label: 'Half Sangam', icon: 'heart-half-outline', background: ['#FFE5F1', '#FFF9FC'], ink: '#8C345E' },
  { game: 'full', label: 'Full Sangam', icon: 'heart-outline', background: ['#FFE7E9', '#FFFAFA'], ink: '#9B3445' },
];
const digits = [...'0123456789'];

export function PracticeGameGrid({ games, selected, onChange }) {
  return (
    <View style={styles.gameGrid}>
      {tiles.filter(({ game }) => games[game]).map(({ game, label, icon, background, ink }) => {
        const active = selected === game || (game === 'half_open' && selected === 'half_close');
        return (
          <Pressable key={game} onPress={() => onChange(game)} accessibilityRole="button" accessibilityState={{ selected: active }}
            accessibilityLabel={label} style={({ pressed }) => [styles.gameTile, active && styles.gameTileActive, pressed && styles.pressed]}>
            <LinearGradient colors={background} style={styles.gameInterior}>
              <View style={styles.icon}>
                <Ionicons name={icon} size={22} color={ink} />
              </View>
              <Txt w={active ? 'bold' : 'semibold'} size={S.xs} color={ink} style={styles.gameLabel}>{label}</Txt>
            </LinearGradient>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PracticeNumberPicker({ game, rule, value, onChange }) {
  const [mode, setMode] = useState('presets');
  const [input, setInput] = useState('');
  const [filter, setFilter] = useState({ prefix: '', page: 1 });
  const showPresets = mode === 'presets';
  const toggleDigit = (digit) => {
    const next = value.includes(digit) ? value.replace(digit, '') : value + digit;
    onChange([...new Set(next)].sort().join(''));
  };

  return (
    <View style={styles.picker}>
      <Segmented options={[[ 'presets', 'Select number' ], [ 'custom', 'Custom entry' ]]} value={mode}
        onChange={(next) => { if (next !== mode) { onChange(''); setMode(next); } }} />
      {showPresets ? (
        <>
          {rule.digits > 1 && (
            <>
              <View style={styles.searchRow}>
                <Field style={styles.searchInput} value={input} onChangeText={(text) => setInput(text.replace(/\D/g, ''))}
                  keyboardType="number-pad" maxLength={rule.digits} placeholder="Starts with…" accessibilityLabel="Search by starting digits"
                  onSubmitEditing={() => setFilter({ prefix: input, page: 1 })} />
                <Btn title="Find" kind="outline" small onPress={() => setFilter({ prefix: input, page: 1 })} />
              </View>
              {!!filter.prefix && <Btn title="Clear search" small kind="soft" onPress={() => { setInput(''); setFilter({ prefix: '', page: 1 }); }} />}
            </>
          )}
          <PresetPage key={`${filter.prefix}:${filter.page}`} game={game} filter={filter}
            value={value} onChange={onChange} onPage={(page) => setFilter({ ...filter, page })} />
        </>
      ) : (
        <>
          {!!rule.motor && (
            <>
              <Txt size={S.sm}>Tap digits to build your pool.</Txt>
              <View style={styles.numberGrid}>
                {digits.map((digit) => <NumberButton key={digit} value={digit} active={value.includes(digit)} onPress={() => toggleDigit(digit)} />)}
              </View>
            </>
          )}
          <Field value={value} onChangeText={(text) => onChange(text.replace(/\D/g, ''))}
            keyboardType="number-pad" maxLength={rule.digits} placeholder={rule.motor ? 'Enter your digit pool' : 'Enter your number'}
            accessibilityLabel={rule.motor ? 'Custom digit pool' : 'Custom number'} />
        </>
      )}
    </View>
  );
}

function PresetPage({ game, filter, value, onChange, onPage }) {
  const path = `/play/games/${game}/numbers?prefix=${filter.prefix}&page=${filter.page}`;
  const { data, loading, error, reload } = useApi(path, { pollMs: 15_000 });
  return (
    <>
      <StateView loading={loading && !data} error={error} onRetry={reload} />
      {data && (
        <>
          {data.numbers.length ? (
            <View style={styles.numberGrid}>
              {data.numbers.map((number) => (
                <NumberButton key={number} value={number} active={value === number} onPress={() => onChange(number)} />
              ))}
            </View>
          ) : <Txt size={S.sm} color={C.sub}>No presets found. Try a different search or enter a custom number.</Txt>}
          {data.pages > 1 && (
            <View style={styles.pages}>
              <Btn title="Back" kind="outline" small disabled={data.page <= 1} onPress={() => onPage(data.page - 1)} />
              <Txt size={S.xs} color={C.sub}>{data.page} / {data.pages}</Txt>
              <Btn title="Next" kind="outline" small disabled={data.page >= data.pages} onPress={() => onPage(data.page + 1)} />
            </View>
          )}
        </>
      )}
    </>
  );
}

function NumberButton({ value, active, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.number, active && styles.numberActive, pressed && styles.pressed]}>
      <Txt w={active ? 'bold' : 'semibold'} size={S.sm}>{value}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  gameGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  gameTile: { width: '32%', minHeight: 83, borderRadius: 15, borderWidth: 2, borderColor: C.line, overflow: 'hidden' },
  gameTileActive: { borderColor: C.orange },
  gameInterior: { flex: 1, gap: 5, paddingVertical: 8, paddingHorizontal: 3, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 37, height: 37, borderRadius: 12, backgroundColor: '#FFFFFFCC', alignItems: 'center', justifyContent: 'center' },
  gameLabel: { textAlign: 'center' },
  pressed: { opacity: 0.75 },
  picker: { gap: 9 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1 },
  numberGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  number: { minWidth: 42, minHeight: 44, paddingHorizontal: 9, borderRadius: 12, borderWidth: 1,
    borderColor: C.line, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  numberActive: { borderColor: C.deep, backgroundColor: C.amberSoft },
  pages: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
