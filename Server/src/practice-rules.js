import { addDays, dateKey, isValidPanna, minutesNow, overnight, toMin } from './results.js';
export { playRoundDate as currentRound, runningDay } from './results.js';

export const games = {
  ank: { label: 'Single Ank', digits: 1, award: 90 },
  jodi: { label: 'Jodi', digits: 2, award: 900 },
  single: { label: 'Single Panna', digits: 3, distinct: 3, award: 1500 },
  double: { label: 'Double Panna', digits: 3, distinct: 2, award: 3000 },
  triple: { label: 'Triple Panna', digits: 3, distinct: 1, award: 9000 },
  half_open: { label: 'Half Sangam · Open Ank', digits: 4, award: 10000, paired: true },
  half_close: { label: 'Half Sangam · Close Ank', digits: 4, award: 10000, paired: true },
  full: { label: 'Full Sangam', digits: 6, award: 100000, paired: true },
};
export const cost = 10;
export function reachedCutoff(m, date, half, now) {
  const day = half === 'close' && overnight(m) ? addDays(date, 1) : date;
  const today = dateKey(now);
  return today > day || (today === day && minutesNow(now) >= toMin(m[half + 'Time']));
}

export function validPick(game, half, value) {
  if (!Object.hasOwn(games, game)) return false;
  if (typeof value !== 'string' || !/^\d+$/.test(value) || value.length !== games[game].digits) return false;
  if (game === 'jodi' || games[game].paired) {
    if (half !== 'both') return false;
    if (game === 'half_open') return isValidPanna(value.slice(1));
    if (game === 'half_close') return isValidPanna(value.slice(0, 3));
    if (game === 'full') return isValidPanna(value.slice(0, 3)) && isValidPanna(value.slice(3));
    return true;
  }
  if (!['open', 'close'].includes(half)) return false;
  return game === 'ank' || (isValidPanna(value) && new Set(value).size === games[game].distinct);
}

export function winningValue(entry, result) {
  if (!result || (entry.half !== 'open' && !result.complete)) return null;
  if (entry.game === 'jodi') return result.jodi;
  if (entry.game === 'half_open') return `${result.openAnk}${result.closePanna}`;
  if (entry.game === 'half_close') return `${result.openPanna}${result.closeAnk}`;
  if (entry.game === 'full') return `${result.openPanna}${result.closePanna}`;
  if (entry.game === 'ank') return String(result[entry.half + 'Ank']);
  return result[entry.half + 'Panna'];
}
