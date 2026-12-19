import { addDays, dateKey, isValidPanna, minutesNow, overnight, runningDay, toMin } from './results.js';
export { playRoundDate as currentRound, runningDay } from './results.js';

export const games = {
  ank: { label: 'Single Ank', digits: 1, bulkLimit: 10, award: 960 },
  jodi: { label: 'Jodi', digits: 2, bulkLimit: 100, award: 900 },
  single: { label: 'Single Panna', digits: 3, distinct: 3, bulkLimit: 120, award: 1500 },
  double: { label: 'Double Panna', digits: 3, distinct: 2, bulkLimit: 90, award: 3000 },
  triple: { label: 'Triple Panna', digits: 3, distinct: 1, bulkLimit: 10, award: 9000 },
  sp_motor: { label: 'SP Motor', digits: 10, minDigits: 3, motor: 'single', award: 1500 },
  dp_motor: { label: 'DP Motor', digits: 10, minDigits: 2, motor: 'double', award: 3000 },
  odd_even: { label: 'Odd Even', choices: ['Odd', 'Even'], award: 19 },
  half_open: { label: 'Half Sangam · Open Ank', digits: 4, award: 10000, paired: true },
  half_close: { label: 'Half Sangam · Close Ank', digits: 4, award: 10000, paired: true },
  full: { label: 'Full Sangam', digits: 6, award: 100000, paired: true },
};
export const cost = 10;
export const maxEntryPoints = 10_000;
export const maxGameAward = 100_000;
const roundEntryLimit = 200;

const pannaOrder = [...'1234567890'];
export const pannas = { single: [], double: [], triple: [] };
for (const [i, first] of pannaOrder.entries()) {
  for (const [j, second] of pannaOrder.entries()) {
    if (j < i) continue;
    for (const third of pannaOrder.slice(j)) {
      const value = first + second + third;
      const kind = ['triple', 'double', 'single'][new Set(value).size - 1];
      pannas[kind].push(value);
    }
  }
}

export const sortMotorDigits = (value) => [...value].sort().join('');
export const motorCoverage = (game, value) => pannas[games[game].motor]
  .filter((panna) => [...panna].every((digit) => value.includes(digit)));

export function reachedCutoff(m, date, half, now) {
  const day = half === 'close' && overnight(m) ? addDays(date, 1) : date;
  const today = dateKey(now);
  return today > day || (today === day && minutesNow(now) >= toMin(m[half + 'Time']));
}

function nextEntryRound(market, date) {
  for (let offset = 1; offset <= 7; offset += 1) {
    const next = addDays(date, offset);
    if (!runningDay(market, next)) continue;
    const rollsOverAtClose = overnight(market) && runningDay(market, addDays(next, -1));
    return { date: next, time: rollsOverAtClose ? market.closeTime : '00:00' };
  }
  return null;
}

export function practiceWindow(market, date, round, result, now) {
  const timing = round || market;
  const enabled = !!(market.active && market.practice);
  let reason = null;
  if (!enabled) reason = 'disabled';
  else if (!runningDay(timing, date)) reason = 'holiday';
  else if (round?.voided) reason = 'void';
  else if (round?.count >= roundEntryLimit) reason = 'full';

  const knownEarly = (half) => result?.[half + 'Panna']
    && (!result[half + 'At'] || !reachedCutoff(timing, date, half, result[half + 'At']));
  const open = !reason && !knownEarly('open') && !reachedCutoff(timing, date, 'open', now);
  const close = !reason && !knownEarly('close') && !reachedCutoff(timing, date, 'close', now);
  return {
    open, close, both: open, enabled,
    reason: open || close ? null : reason || 'cutoff',
    nextRound: enabled && !open && !close ? nextEntryRound(market, date) : null,
  };
}

export function validPick(game, half, value) {
  if (typeof game !== 'string' || !Object.hasOwn(games, game)) return false;
  const rule = games[game];
  if (rule.choices) return ['open', 'close'].includes(half) && rule.choices.includes(value);
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return false;
  if (rule.motor) {
    return ['open', 'close'].includes(half) && value.length >= rule.minDigits
      && value.length <= rule.digits && new Set(value).size === value.length;
  }
  if (value.length !== rule.digits) return false;
  if (game === 'jodi' || games[game].paired) {
    if (half !== 'both') return false;
    if (game === 'half_open') return isValidPanna(value.slice(1));
    if (game === 'half_close') return isValidPanna(value.slice(0, 3));
    if (game === 'full') return isValidPanna(value.slice(0, 3)) && isValidPanna(value.slice(3));
    return true;
  }
  if (!['open', 'close'].includes(half)) return false;
  return game === 'ank' || (isValidPanna(value) && new Set(value).size === rule.distinct);
}

export function winningValue(entry, result) {
  if (!result || (entry.half !== 'open' && !result.complete)) return null;
  if (entry.game === 'jodi') return result.jodi;
  if (entry.game === 'half_open') return `${result.openAnk}${result.closePanna}`;
  if (entry.game === 'half_close') return `${result.openPanna}${result.closeAnk}`;
  if (entry.game === 'full') return `${result.openPanna}${result.closePanna}`;
  if (entry.game === 'ank') return String(result[entry.half + 'Ank']);
  if (entry.game === 'odd_even') return Number(result[entry.half + 'Ank']) % 2 === 0 ? 'Even' : 'Odd';
  return result[entry.half + 'Panna'];
}
