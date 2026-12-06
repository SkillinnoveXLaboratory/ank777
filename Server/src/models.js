import mongoose from 'mongoose';

const { Schema, model } = mongoose;
export const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const DATE = /^\d{4}-\d{2}-\d{2}$/;

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  phone: { type: String, required: true, unique: true, match: /^\d{10,15}$/ },
  email: { type: String, trim: true, lowercase: true, maxlength: 120, default: '' },
  passwordHash: { type: String, required: true },
  active: { type: Boolean, default: true },
  tokenVersion: { type: Number, default: 0 },
  practiceRevision: { type: Number, default: 0 },
  prefs: {
    results: { type: Boolean, default: true },
    market: { type: Boolean, default: true },
    announce: { type: Boolean, default: true },
  },
  pushTokens: { type: [String], default: [] },
  readNotifications: { type: [Schema.Types.ObjectId], default: [] },
  lastSeenAt: Date,
}, { timestamps: true });

const marketSchema = new Schema({
  name: { type: String, required: true, trim: true, uppercase: true, unique: true, maxlength: 40 },
  openTime: { type: String, required: true, match: TIME },
  closeTime: { type: String, required: true, match: TIME },
  days: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] }, // weekdays the market runs (0 = Sunday)
  active: { type: Boolean, default: true },
  sortOrder: { type: Number, default: 0 },
  practice: { type: Boolean, default: false },
  practiceRevision: { type: Number, default: 0 },
}, { timestamps: true });

// One document per market per day. Each half can be scheduled (openAt / closeAt in the future).
const resultSchema = new Schema({
  marketId: { type: Schema.Types.ObjectId, ref: 'Market', required: true },
  marketDate: { type: String, required: true, match: DATE },
  openPanna: String,
  openAt: Date,
  openNotified: { type: Boolean, default: false },
  closePanna: String,
  closeAt: Date,
  closeNotified: { type: Boolean, default: false },
  publishedBy: String,
  history: [{ at: Date, by: String, action: String, half: String, value: String }],
}, { timestamps: true });
resultSchema.index({ marketId: 1, marketDate: 1 }, { unique: true });
resultSchema.index({ marketDate: -1 });

// Starline (panna + ank) and Jackpot (jodi) hourly results.
const slotResultSchema = new Schema({
  kind: { type: String, enum: ['starline', 'jackpot'], required: true },
  date: { type: String, required: true, match: DATE },
  time: { type: String, required: true, match: TIME },
  value: { type: String, required: true },
  publishAt: Date,
  publishedBy: String,
}, { timestamps: true });
slotResultSchema.index({ kind: 1, date: 1, time: 1 }, { unique: true });

const notificationSchema = new Schema({
  title: { type: String, required: true, maxlength: 120 },
  body: { type: String, required: true, maxlength: 500 },
  type: { type: String, enum: ['result', 'market', 'announce', 'practice'], default: 'announce' },
  marketId: { type: Schema.Types.ObjectId, ref: 'Market' },
  userId: { type: Schema.Types.ObjectId, ref: 'User' },
  entryId: { type: Schema.Types.ObjectId, ref: 'PracticeEntry' },
  createdBy: String,
  pushed: { type: Number, default: 0 },
}, { timestamps: true });
notificationSchema.index({ createdAt: -1 });
notificationSchema.index({ userId: 1, createdAt: -1 });

const ticketSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  subject: { type: String, trim: true, maxlength: 120, default: 'Support request' },
  message: { type: String, required: true, trim: true, maxlength: 1000 },
  status: { type: String, enum: ['open', 'answered', 'closed'], default: 'open' },
  reply: { type: String, maxlength: 1000, default: '' },
  repliedAt: Date,
}, { timestamps: true });

const otpSchema = new Schema({
  phone: { type: String, required: true, index: true },
  purpose: { type: String, enum: ['register', 'login', 'reset'], required: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
}, { timestamps: true });
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const faqSchema = new Schema({ q: String, a: String }, { _id: false });
const bannerSchema = new Schema({ title: String, imageUrl: String, link: String, active: { type: Boolean, default: true } }, { _id: false });
const slotGameSchema = new Schema({ enabled: { type: Boolean, default: true }, name: String, times: [String] }, { _id: false });
const merchantUpiSchema = new Schema({ merchantName: String, upiId: String, merchantCode: String }, { _id: false });
const bankAccountSchema = new Schema({
  accountHolder: String, bankName: String, accountNumber: String, ifsc: String,
}, { _id: false });

// Singleton holding everything the app displays that an admin can change.
const settingsSchema = new Schema({
  key: { type: String, default: 'app', unique: true },
  gameRates: { type: Map, of: Number, select: false },
  merchantUpi: { type: merchantUpiSchema, select: false },
  bankAccount: { type: bankAccountSchema, select: false },
  appName: String,
  tagline: { type: String, default: 'Results • Charts • Number Stats' },
  announcement: { type: String, default: '' },
  contacts: {
    whatsapp: { type: String, default: '' },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
    hours: { type: String, default: '' },
  },
  faqs: { type: [faqSchema], default: [] },
  banners: { type: [bannerSchema], default: [] },
  starline: { type: slotGameSchema, default: () => ({ enabled: true, name: 'Starline', times: [] }) },
  jackpot: { type: slotGameSchema, default: () => ({ enabled: true, name: 'Jackpot', times: [] }) },
  about: { type: String, default: '' },
  disclaimer: { type: String, default: 'This app shows published results and statistics for information only. It does not offer betting, wagering or any real-money service.' },
}, { timestamps: true });

const activitySchema = new Schema({
  admin: String,
  action: { type: String, required: true },
  target: String,
  details: String,
}, { timestamps: true });
activitySchema.index({ createdAt: -1 });

export const User = model('User', userSchema);
export const Market = model('Market', marketSchema);
export const Result = model('Result', resultSchema);
export const SlotResult = model('SlotResult', slotResultSchema);
export const Notification = model('Notification', notificationSchema);
export const Ticket = model('Ticket', ticketSchema);
export const Otp = model('Otp', otpSchema);
export const Settings = model('Settings', settingsSchema);
export const Activity = model('Activity', activitySchema);
