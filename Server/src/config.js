import dotenv from 'dotenv';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Local development reads Matka_App/.env. Hosted deployments (Render etc.) use real env vars.
dotenv.config({ path: resolve(fileURLToPath(new URL('../..', import.meta.url)), '.env'), quiet: true });

const list = (v) => (v || '').split(',').map((x) => x.trim()).filter(Boolean);

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 4000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  adminEmail: process.env.ADMIN_EMAIL,
  adminPassword: process.env.ADMIN_PASSWORD,
  corsOrigins: list(process.env.CORS_ORIGINS),
  appName: process.env.APP_NAME || 'Ank777',
  timezone: process.env.APP_TIMEZONE || 'Asia/Kolkata',
  upiManualTopUps: process.env.UPI_MANUAL_TOP_UPS === 'true',
  otp: {
    length: Number(process.env.OTP_LENGTH) || 6,
    ttlMinutes: Number(process.env.OTP_TTL_MINUTES) || 5,
    // Demo only: returns the code in the API response when no SMS provider is configured.
    devMode: process.env.OTP_DEV_MODE === 'true',
    msg91Key: process.env.MSG91_AUTH_KEY,
    msg91Template: process.env.MSG91_TEMPLATE_ID,
  },
  expoAccessToken: process.env.EXPO_ACCESS_TOKEN,
};

export function assertConfig() {
  const required = { MONGODB_URI: config.mongoUri, JWT_SECRET: config.jwtSecret, ADMIN_EMAIL: config.adminEmail, ADMIN_PASSWORD: config.adminPassword };
  const missing = Object.entries(required).filter(([, v]) => !v || v.includes('replace-with')).map(([k]) => k);
  if (missing.length) throw new Error(`Missing environment settings: ${missing.join(', ')}`);
  if (config.jwtSecret.length < 32) throw new Error('JWT_SECRET must be at least 32 characters.');
}
