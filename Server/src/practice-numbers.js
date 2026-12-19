import mongoose from 'mongoose';
import { games, pannas, sortMotorDigits, validPick } from './practice-rules.js';
import { httpError } from './services.js';

const { Schema, model } = mongoose;
const GameNumbers = model('PracticeGameNumbers', new Schema({
  _id: String,
  hidden: [String],
}, { versionKey: false }));

const ank = [...'0123456789'];
const allPannas = Object.values(pannas).flat().sort();
const pairs = (first, second) => first.flatMap((a) => second.map((b) => a + b));
const digitPools = Array.from({ length: 1023 }, (_, index) =>
  ank.filter((_, digit) => (index + 1) & (1 << digit)).join(''),
).sort((a, b) => a.length - b.length || a.localeCompare(b));
const defaults = {
  ank,
  jodi: pairs(ank, ank),
  ...pannas,
  sp_motor: digitPools.filter((pool) => pool.length >= games.sp_motor.minDigits),
  dp_motor: digitPools.filter((pool) => pool.length >= games.dp_motor.minDigits),
  half_open: pairs(ank, allPannas),
  half_close: pairs(allPannas, ank),
  full: pairs(allPannas, allPannas),
};
const pageSize = 24;

function gameRule(game) {
  if (!Object.hasOwn(games, game)) throw httpError(404, 'Game not found.');
  return games[game];
}

function presetValue(game, value) {
  const rule = gameRule(game);
  if (rule.choices) throw httpError(400, 'This game uses fixed choices.');
  const half = game === 'jodi' || rule.paired ? 'both' : 'open';
  if (!validPick(game, half, value)) throw httpError(400, 'Enter a valid number for this game.');
  return rule.motor ? sortMotorDigits(value) : value;
}

export async function pageNumbers(game, { prefix = '', page = '1' } = {}) {
  const rule = gameRule(game);
  if (typeof prefix !== 'string' || !/^\d*$/.test(prefix) || prefix.length > (rule.digits ?? 0)
    || typeof page !== 'string' || !/^\d+$/.test(page) || !Number.isSafeInteger(Number(page)) || Number(page) < 1) {
    throw httpError(400, 'Enter a digit prefix and valid page.');
  }

  const overrides = rule.choices ? null : await GameNumbers.findById(game).lean();
  const hidden = new Set(overrides?.hidden);
  const matches = rule.choices ?? defaults[game].filter((value) => value.startsWith(prefix) && !hidden.has(value));
  const pages = Math.max(1, Math.ceil(matches.length / pageSize));
  const current = Math.min(Number(page), pages);
  return {
    numbers: matches.slice((current - 1) * pageSize, current * pageSize),
    total: matches.length, page: current, pages,
  };
}

export async function saveNumber(game, { value, previous } = {}) {
  const shown = presetValue(game, value);
  const removed = previous === undefined ? shown : presetValue(game, previous);
  // A replacement changes both numbers atomically, including when the new number
  // is already visible. Each valid value appears at most once in the selector.
  await GameNumbers.updateOne({ _id: game }, [{
    $set: {
      hidden: {
        $setDifference: [{ $setUnion: [{ $ifNull: ['$hidden', []] }, [removed]] }, [shown]],
      },
    },
  }], { upsert: true });
  return { value: shown, previous: previous === undefined ? undefined : removed };
}

export async function deleteNumber(game, value) {
  const removed = presetValue(game, value);
  await GameNumbers.updateOne({ _id: game }, { $addToSet: { hidden: removed } }, { upsert: true });
  return removed;
}
