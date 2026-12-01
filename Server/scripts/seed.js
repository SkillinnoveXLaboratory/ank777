// Seeds starter data so a fresh database is usable. Safe to re-run: it never overwrites.
//   npm run seed                 -> markets + settings (if empty)
//   npm run seed -- --history 90 -> also fills 90 days of SAMPLE results for empty days (demo/staging only)
import mongoose from 'mongoose';
import { assertConfig, config } from '../src/config.js';
import { Market, Result, Settings } from '../src/models.js';
import { addDays, dateKey } from '../src/results.js';

const MARKETS = [
  ['RUDRAKSH MORNING', '10:00', '11:00'], ['MILAN MORNING', '10:10', '11:10'], ['KALYAN MORNING', '11:00', '11:55'],
  ['SRIDEVI DAY', '11:20', '12:20'], ['MADHUR MORNING', '11:30', '12:30'], ['TIME BAZAR', '13:00', '14:00'],
  ['MADHUR DAY', '13:30', '14:30'], ['MILAN DAY', '15:00', '17:00'], ['KALYAN', '15:45', '17:45'],
  ['SRIDEVI NIGHT', '19:00', '20:00'], ['MADHUR NIGHT', '20:30', '22:30'], ['MILAN NIGHT', '21:00', '23:00'], ['MAIN BAZAR', '21:35', '23:55'],
];
const hours = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => `${String(from + i).padStart(2, '0')}:00`);

function randomPanna() {
  const d = [0, 0, 0].map(() => 1 + Math.floor(Math.random() * 10)).sort((a, b) => a - b).map((x) => x % 10);
  return d.join('');
}

export async function seed({ history = 0 } = {}) {
  if (!(await Market.estimatedDocumentCount())) {
    await Market.insertMany(MARKETS.map(([name, openTime, closeTime], i) => ({ name, openTime, closeTime, sortOrder: i })));
    console.log(`Created ${MARKETS.length} markets`);
  }
  const s = await Settings.findOne({ key: 'app' });
  if (!s || (!s.announcement && !s.faqs.length)) {
    await Settings.findOneAndUpdate({ key: 'app' }, {
      $set: {
        appName: config.appName,
        announcement: `Welcome to ${config.appName} — fast market results, Jodi & Panna charts and number statistics. Information only.`,
        contacts: { whatsapp: process.env.SEED_SUPPORT_WHATSAPP || '', phone: process.env.SEED_SUPPORT_PHONE || '', email: process.env.SEED_SUPPORT_EMAIL || '', hours: '9 am – 11 pm, all days' },
        faqs: [
          { q: 'When are results updated?', a: 'Results are published right after each market\'s open and close time. Turn on notifications to get them instantly.' },
          { q: 'What is a Jodi chart?', a: 'It shows the two-digit result (open ank + close ank) of a market for each day, week by week.' },
          { q: 'What is a Panna chart?', a: 'It shows the full open panna, jodi and close panna for every day.' },
          { q: 'Can I place bets or add money?', a: 'No. This app is strictly informational. There is no betting, wallet or payment feature.' },
        ],
        starline: { enabled: true, name: 'King Starline', times: hours(10, 22) },
        jackpot: { enabled: true, name: 'King Jackpot', times: hours(10, 22) },
        about: `${config.appName} shows market timings, published results, historical charts and number statistics in one place.`,
      },
    }, { upsert: true });
    console.log('Initialised settings (edit them in the admin panel)');
  }
  if (history > 0) {
    const markets = await Market.find();
    const today = dateKey();
    let added = 0;
    for (const m of markets) {
      for (let i = 1; i <= history; i++) {
        const date = addDays(today, -i);
        const r = await Result.updateOne({ marketId: m._id, marketDate: date }, { $setOnInsert: { openPanna: randomPanna(), closePanna: randomPanna(), openNotified: true, closeNotified: true, publishedBy: 'seed' } }, { upsert: true });
        added += r.upsertedCount;
      }
    }
    console.log(`Added ${added} sample history results`);
  }
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/seed.js')) {
  assertConfig();
  const i = process.argv.indexOf('--history');
  await mongoose.connect(config.mongoUri);
  await seed({ history: i > 0 ? Number(process.argv[i + 1]) || 90 : 0 });
  await mongoose.disconnect();
}
