import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import publicRoutes from './routes/public.js';
import authRoutes from './routes/auth.js';
import meRoutes from './routes/me.js';
import adminRoutes from './routes/admin.js';
import { playRoutes, practiceAdmin } from './routes/practice.js';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(cors({
    origin(origin, done) {
      // Native apps send no Origin header; browsers must be on the allow-list.
      if (!origin || config.corsOrigins.includes(origin)) return done(null, true);
      return done(Object.assign(new Error('Origin not allowed'), { status: 403 }));
    },
  }));
  app.use(express.json({ limit: '200kb' }));
  const testing = config.env === 'test';
  app.use(rateLimit({ windowMs: 15 * 60_000, limit: testing ? 10_000 : 900, standardHeaders: true, legacyHeaders: false }));
  const authLimit = rateLimit({ windowMs: 15 * 60_000, limit: testing ? 10_000 : 30, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many attempts. Please try again in a few minutes.' } });

  app.get('/health', (_req, res) => res.json({ ok: true, simulatedPointsOnly: !config.upiManualTopUps }));
  app.use('/api/auth', authLimit, authRoutes);
  app.use('/api/me', meRoutes);
  app.use('/api/play', playRoutes);
  app.use('/api/admin/practice', practiceAdmin);
  app.use('/api/admin', adminRoutes);
  app.use('/api', publicRoutes);
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err?.code === 11000) return res.status(409).json({ error: 'A record with that value already exists.' });
    if (err?.name === 'ValidationError') return res.status(400).json({ error: Object.values(err.errors)[0]?.message || 'Invalid data.' });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body.' });
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Unexpected server error.' : err.message });
  });
  return app;
}
