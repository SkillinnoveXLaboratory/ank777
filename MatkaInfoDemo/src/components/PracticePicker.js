import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Btn, Field, StateView, Txt } from './ui';
import { useApi } from '../lib/format';
import { C, S } from '../lib/theme';

const tiles = [
  { game: 'ank', label: 'Single Ank', icon: 'dice-outline', background: ['#E5EFFF', '#F9FBFF'], ink: '#244987' },
  { game: 'jodi', label: 'Jodi Digit', icon: 'copy-outline', background: ['#EFE5FF', '#FCF9FF'], ink: '#6236A0' },
  { game: 'jodi', mode: 'bulk', label: 'Jodi Bulk', icon: 'grid-outline' },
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
      {tiles.filter(({ game }) => games[game]).map(({ game, mode, label, icon }) => {
        const active = !mode && (selected === game || (game === 'half_open' && selected === 'half_close'));
        return (
          <Pressable key={mode ? `${game}:${mode}` : game} onPress={() => onChange(game, mode)} accessibilityRole="button" accessibilityState={{ selected: active }}
            accessibilityLabel={label} style={({ pressed }) => [styles.gameTile, active && styles.gameTileActive, pressed && styles.pressed]}>
            <View style={styles.gameInterior}>
              <View style={styles.icon}>
                <Ionicons name={icon} size={22} color={C.deep} />
              </View>
              <Txt w={active ? 'bold' : 'semibold'} size={S.sm} color={C.ink} style={styles.gameLabel}>{label}</Txt>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PracticeNumberPicker({ game, rule, value, onChange }) {
  const [suggest, setSuggest] = useState(false);
  const enter = (number) => {
    onChange(number);
    setSuggest(true);
  };
  const toggleDigit = (digit) => {
    const next = value.includes(digit) ? value.replace(digit, '') : value + digit;
    enter([...new Set(next)].sort().join(''));
  };

  return (
    <View style={styles.picker}>
      {!!rule.motor && (
        <>
          <Txt size={S.sm}>Tap digits to build your pool.</Txt>
          <View style={styles.numberGrid}>
            {digits.map((digit) => <NumberButton key={digit} value={digit} active={value.includes(digit)} onPress={() => toggleDigit(digit)} />)}
          </View>
        </>
      )}
      <Field value={value} onChangeText={(text) => enter(text.replace(/\D/g, ''))}
        keyboardType="number-pad" maxLength={rule.digits} placeholder={rule.motor ? 'Enter your digit pool' : 'Enter your number'}
        accessibilityLabel={rule.motor ? 'Custom digit pool' : 'Custom number'} />
      {suggest && !!value && (
        <NumberSuggestions key={value} game={game} prefix={value} onChange={(number) => {
          onChange(number);
          setSuggest(false);
        }} />
      )}
    </View>
  );
}

export function JodiBulkPicker({ values, onChange }) {
  const [input, setInput] = useState('');
  const [inputError, setInputError] = useState('');
  const prefix = /^\d{1,2}$/.test(input.trim()) ? input.trim() : '';
  const add = (numbers) => onChange([...new Set([...values, ...numbers])].sort());
  const toggle = (number) => {
    if (values.includes(number)) onChange(values.filter((value) => value !== number));
    else add([number]);
    if (prefix) setInput('');
    setInputError('');
  };
  const addCustom = () => {
    const numbers = input.trim().split(/[\s,]+/);
    if (!numbers.every((number) => /^\d{2}$/.test(number))) {
      setInputError('Enter two digits per Jodi. Separate numbers with spaces or commas.');
      return;
    }
    add(numbers);
    setInput('');
    setInputError('');
  };
  return (
    <View style={styles.picker}>
      <View style={styles.searchRow}>
        <Field style={styles.searchInput} value={input} onChangeText={(next) => { setInput(next); setInputError(''); }}
          maxLength={600} placeholder="e.g. 00, 05, 42" accessibilityLabel="Custom Jodi numbers"
          onSubmitEditing={addCustom} />
        <Btn title="Add" kind="outline" small onPress={addCustom} disabled={!input.trim()} />
      </View>
      {!!inputError && <Txt size={S.sm} color={C.red}>{inputError}</Txt>}
      <NumberSuggestions key={prefix} game="jodi" prefix={prefix} values={values} onChange={toggle} onSelectPage={add} />
      <View style={styles.pages}>
        <Txt size={S.sm} w="semibold">{values.length} selected</Txt>
        {!!values.length && <Btn title="Clear selection" small kind="soft" onPress={() => onChange([])} />}
      </View>
      {!!values.length && <Txt size={S.sm}>{values.join(' · ')}</Txt>}
    </View>
  );
}

function NumberSuggestions({ game, prefix, values, onChange, onSelectPage }) {
  const [page, setPage] = useState(1);
  const [ready, setReady] = useState(!prefix);
  useEffect(() => {
    if (!prefix) return;
    const timer = setTimeout(() => setReady(true), 180);
    return () => clearTimeout(timer);
  }, [prefix]);
  if (!ready) return null;

  return (
    <PresetPage key={page} game={game} prefix={prefix} page={page} values={values}
      onChange={onChange} onPage={setPage} onSelectPage={onSelectPage} />
  );
}

function PresetPage({ game, prefix, page, values, onChange, onPage, onSelectPage }) {
  const path = `/play/games/${game}/numbers?prefix=${prefix}&page=${page}`;
  const { data, loading, error, reload } = useApi(path, { pollMs: 15_000 });
  return (
    <>
      <StateView loading={loading && !data} error={error} onRetry={reload} />
      {data && (
        <>
          {data.numbers.length ? (
            <View style={styles.numberGrid}>
              {data.numbers.map((number) => (
                <NumberButton key={number} value={number} active={!!values?.includes(number)} onPress={() => onChange(number)} />
              ))}
            </View>
          ) : <Txt size={S.sm} color={C.sub}>No matching presets.</Txt>}
          {!!(onSelectPage && data.numbers.length) && (
            <Btn title="Select this page" kind="soft" small disabled={data.numbers.every((number) => values.includes(number))}
              onPress={() => onSelectPage(data.numbers)} />
          )}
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
  gameTile: { width: '49%', minHeight: 84, borderRadius: 10, borderWidth: 1, borderColor: C.line, backgroundColor: '#fff' },
  gameTileActive: { borderColor: C.orange },
  gameInterior: { flex: 1, gap: 8, padding: 10, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 37, height: 37, borderRadius: 10, backgroundColor: C.amberSoft, alignItems: 'center', justifyContent: 'center' },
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
