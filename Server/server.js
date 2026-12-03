import mongoose from 'mongoose';
import { assertConfig, config } from './src/config.js';
import { createApp } from './src/app.js';
import { getSettings, notifyDueResults } from './src/services.js';
import { Entry, Ledger, Round, Wallet, settleDue } from './src/practice.js';
import { Result } from './src/models.js';
import { UpiTopUp } from './src/upi-top-ups.js';

assertConfig();
await mongoose.connect(config.mongoUri);
await Promise.all([Entry, Ledger, Round, Wallet, Result, UpiTopUp].map((model) => model.init()));
await getSettings(); // make sure the settings document exists

const app = createApp();
app.listen(config.port, () => console.log(`${config.appName} API listening on ${config.port}`));

// Publishes notifications for scheduled results once their time arrives.
let ticking = false;
async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    await Promise.allSettled([
      notifyDueResults().catch((e) => console.error('Notification scheduler', e.message)),
      settleDue().catch((e) => console.error('Practice scheduler', e.message)),
    ]);
  } finally {
    ticking = false;
  }
}
setInterval(tick, 30_000);
tick();
