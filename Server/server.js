import mongoose from 'mongoose';
import { assertConfig, config } from './src/config.js';
import { createApp } from './src/app.js';
import { getSettings, notifyDueResults } from './src/services.js';

assertConfig();
await mongoose.connect(config.mongoUri);
await getSettings(); // make sure the settings document exists

const app = createApp();
app.listen(config.port, () => console.log(`${config.appName} API listening on ${config.port}`));

// Publishes notifications for scheduled results once their time arrives.
const tick = () => notifyDueResults().catch((e) => console.error('scheduler', e.message));
setInterval(tick, 30_000);
tick();
