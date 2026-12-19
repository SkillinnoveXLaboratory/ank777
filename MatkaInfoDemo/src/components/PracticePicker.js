import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Btn, Field, StateView, Txt } from './ui';
import { useApi } from '../lib/format';
import { C, S } from '../lib/theme';

const gameRows = [
  [{ game: 'ank', label: 'Single Ank', icon: 'dice-outline', bulk: 'Single Ank Bulk' }],
  [{ game: 'single', label: 'Single Panna', icon: 'diamond-outline', bulk: 'Single Panna Bulk' }],
  [{ game: 'double', label: 'Double Panna', icon: 'layers-outline', bulk: 'Double Panna Bulk' }],
  [{ game: 'triple', label: 'Triple Panna', icon: 'albums-outline', bulk: 'Triple Panna Bulk' }],
  [{ game: 'jodi', label: 'Jodi Digit', icon: 'copy-outline', bulk: 'Jodi Bulk' }],
  [
    { game: 'sp_motor', label: 'SP Motor', icon: 'settings-outline' },
    { game: 'dp_motor', label: 'DP Motor', icon: 'construct-outline' },
  ],
  [{ game: 'odd_even', label: 'Odd Even', icon: 'swap-horizontal-outline' }],
  [
    { game: 'half_open', label: 'Half Sangam', icon: 'heart-half-outline' },
    { game: 'full', label: 'Full Sangam', icon: 'heart-outline' },
  ],
];
const digits = [...'0123456789'];

export function PracticeGameGrid({ games, selected, onChange }) {
  const rows = gameRows.map((row) => row.filter(({ game }) => games[game]).flatMap((tile) => tile.bulk
    ? [tile, { ...tile, label: tile.bulk, mode: 'bulk', disabled: !games[tile.game].bulkLimit }]
    : [tile]));
  const awaitingServer = rows.some((row) => row.some((tile) => tile.disabled));
  return (
    <View style={styles.gameGrid}>
      {awaitingServer && <Txt size={S.xs} color={C.sub}>Some bulk games need the latest server update.</Txt>}
      {rows.filter((row) => row.length).map((row) => (
        <View key={row[0].game} style={styles.gameRow}>
          {row.map(({ game, mode, label, icon, disabled }) => {
            const active = !mode && (selected === game || (game === 'half_open' && selected === 'half_close'));
            return (
              <Pressable key={mode ? `${game}:${mode}` : game} onPress={() => onChange(game, mode)} disabled={disabled}
                accessibilityRole="button" accessibilityState={{ selected: active, disabled }} accessibilityLabel={label}
                style={({ pressed }) => [styles.gameTile, mode && styles.bulkTile, active && styles.gameTileActive, (pressed || disabled) && styles.pressed]}>
                <View style={styles.icon}><Ionicons name={icon} size={22} color={C.ink} /></View>
                <Txt w={active ? 'bold' : 'semibold'} size={S.xs} style={styles.gameLabel}>{label}</Txt>
              </Pressable>
            );
          })}
        </View>
      ))}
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

  if (rule.choices) {
    return (
      <View style={styles.numberGrid}>
        {rule.choices.map((choice) => <NumberButton key={choice} value={choice} active={value === choice} onPress={() => onChange(choice)} />)}
      </View>
    );
  }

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

export function BulkNumberPicker({ game, rule, values, onChange, isValid }) {
  const [input, setInput] = useState('');
  const [inputError, setInputError] = useState('');
  const [showSelected, setShowSelected] = useState(false);
  const trimmed = input.trim();
  const prefix = /^\d+$/.test(trimmed) && trimmed.length <= rule.digits ? trimmed : '';
  const add = (numbers) => onChange([...new Set([...values, ...numbers])].sort());
  const toggle = (number) => {
    if (values.includes(number)) onChange(values.filter((value) => value !== number));
    else add([number]);
    setInputError('');
  };
  const addCustom = () => {
    const numbers = trimmed.split(/[\s,]+/);
    if (!numbers.every(isValid)) {
      setInputError(`Enter valid ${rule.label} numbers separated by spaces or commas.`);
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
          maxLength={rule.bulkLimit * (rule.digits + 2)} placeholder="Find or paste numbers" accessibilityLabel="Bulk numbers"
          onSubmitEditing={addCustom} />
        <Btn title="Add" kind="outline" small onPress={addCustom} disabled={!trimmed} />
      </View>
      {!!inputError && <Txt size={S.sm} color={C.red}>{inputError}</Txt>}
      <NumberSuggestions key={prefix} game={game} prefix={prefix} values={values} onChange={toggle} onSelectPage={add} />
      {!!values.length && (
        <View style={styles.pages}>
          <Btn title={showSelected ? 'Hide picks' : 'Review picks'} small kind="outline" onPress={() => setShowSelected(!showSelected)} />
          <Btn title="Clear picks" small kind="soft" onPress={() => onChange([])} />
        </View>
      )}
      {showSelected && !!values.length && <Txt size={S.sm}>{values.join(' · ')}</Txt>}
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
            <View style={[styles.numberGrid, values && styles.bulkGrid]}>
              {data.numbers.map((number) => (
                <NumberButton key={number} value={number} active={!!values?.includes(number)} wide={!!values} onPress={() => onChange(number)} />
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

function NumberButton({ value, active, wide, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.number, wide && styles.bulkNumber, active && styles.numberActive, pressed && styles.pressed]}>
      <Txt w={active ? 'bold' : 'semibold'} size={S.sm}>{value}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  gameGrid: { gap: 9 },
  gameRow: { flexDirection: 'row', gap: 9 },
  gameTile: { flex: 1, minHeight: 79, borderRadius: 12, borderWidth: 1, borderColor: 'transparent',
    backgroundColor: C.card, padding: 8, gap: 5, alignItems: 'center', justifyContent: 'center' },
  bulkTile: { backgroundColor: C.amberSoft },
  gameTileActive: { borderColor: C.orange },
  icon: { width: 36, height: 36, borderRadius: 8, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  gameLabel: { textAlign: 'center' },
  pressed: { opacity: 0.75 },
  picker: { gap: 9 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchInput: { flex: 1 },
  numberGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  bulkGrid: { justifyContent: 'center' },
  number: { minWidth: 42, minHeight: 44, paddingHorizontal: 9, borderRadius: 12, borderWidth: 1,
    borderColor: C.line, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  bulkNumber: { width: '31%', borderRadius: 8 },
  numberActive: { borderColor: C.deep, backgroundColor: C.amberSoft },
  pages: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
