import mongoose from 'mongoose';
import { config } from './config.js';
import { Settings } from './models.js';
import { changePoints, validId, validRequest } from './practice.js';
import { httpError } from './services.js';

const { Schema, model } = mongoose;
const topUpSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  payerName: String,
  payerPhone: String,
  requestId: { type: String, required: true },
  expectedPaise: { type: Number, required: true },
  points: { type: Number, required: true },
  merchantName: String,
  upiId: String,
  merchantCode: String,
  reportedStatus: String,
  reportedReference: String,
  returnedAt: Date,
  approvedAt: Date,
  approvedBy: String,
  noDepositAt: Date,
  noDepositBy: String,
  bankReference: String,
}, { timestamps: true });
topUpSchema.index({ userId: 1, requestId: 1 }, { unique: true });
topUpSchema.index({ userId: 1, _id: -1 });
topUpSchema.index({ bankReference: 1 }, { unique: true, partialFilterExpression: { bankReference: { $type: 'string' } } });

export const UpiTopUp = model('UpiTopUp', topUpSchema);
export const maxUpiTopUpPoints = 1_000_000_000;
export const pendingUpiFilter = { approvedAt: { $exists: false }, noDepositAt: { $exists: false } };
const returnStatuses = new Set(['SUCCESS', 'FAILURE', 'SUBMITTED', 'RESULT_CANCELED']);
const transactionReference = /^[a-z0-9][a-z0-9_.-]{0,79}$/i;

export function upiTopUpView(order) {
  return {
    id: String(order._id), points: order.points, expectedPaise: order.expectedPaise,
    reportedStatus: order.reportedStatus ?? null, createdAt: order.createdAt,
    returnedAt: order.returnedAt ?? null, approvedAt: order.approvedAt ?? null, noDepositAt: order.noDepositAt ?? null,
  };
}

export async function upiTopUpConfig() {
  if (!config.upiManualTopUps) return { enabled: false, available: false };
  const settings = await Settings.findOne({ key: 'app' }).select('+merchantUpi').lean();
  return { enabled: true, available: !!(settings?.merchantUpi?.upiId && settings.merchantUpi.merchantName) };
}

export async function createUpiTopUp(user, { points, requestId } = {}) {
  if (!config.upiManualTopUps) throw httpError(403, 'UPI checkout is disabled.');
  if (!Number.isSafeInteger(points) || points < 1 || points > maxUpiTopUpPoints || !validRequest(requestId)) {
    throw httpError(400, 'Enter a valid whole-point amount.');
  }
  const settings = await Settings.findOne({ key: 'app' }).select('+merchantUpi').lean();
  const { upiId, merchantName, merchantCode } = settings?.merchantUpi ?? {};
  if (!upiId || !merchantName) throw httpError(409, 'UPI checkout is unavailable.');
  const userId = user._id;
  const order = await UpiTopUp.findOneAndUpdate(
    { userId, requestId },
    { $setOnInsert: {
      userId, requestId, points, expectedPaise: points * 100, upiId, merchantName,
      merchantCode,
      payerName: user.name, payerPhone: user.phone,
    } },
    { upsert: true, new: true, timestamps: { updatedAt: false } },
  );
  if (order.points !== points) throw httpError(409, 'This checkout request has already been used for another amount.');
  if (order.returnedAt || order.approvedAt || order.noDepositAt) throw httpError(409, 'This checkout attempt has already been recorded.');
  const query = new URLSearchParams({
    pa: order.upiId, pn: order.merchantName, tr: String(order._id),
    am: (order.expectedPaise / 100).toFixed(2), cu: 'INR', tn: 'Ank777 points',
  });
  if (order.merchantCode) query.set('mc', order.merchantCode);
  return { ...upiTopUpView(order), upiUrl: `upi://pay?${query}` };
}

export async function recordUpiReturn(userId, id, body) {
  if (!validId(id)) throw httpError(404, 'Top-up not found.');
  if (!returnStatuses.has(body?.status)) throw httpError(400, 'Invalid UPI return status.');
  const reportedReference = typeof body.reference === 'string' ? body.reference.trim() : '';
  if (reportedReference && !transactionReference.test(reportedReference)) throw httpError(400, 'Invalid activity reference.');

  const filter = { _id: id, userId };
  const updated = await UpiTopUp.findOneAndUpdate(
    { ...filter, returnedAt: { $exists: false } },
    { $set: { reportedStatus: body.status, returnedAt: new Date(), ...(reportedReference && { reportedReference }) } },
    { new: true },
  );
const order = updated || await UpiTopUp.findOne(filter);
  if (!order) throw httpError(404, 'Top-up not found.');
  if (/^(1|true|yes|on)$/i.test(process.env.AUTO_APPROVE_UPI ?? '') && order.reportedStatus === 'SUCCESS' && !order.approvedAt && !order.noDepositAt) await approveUpiTopUp(String(order._id), { receivedPaise: order.expectedPaise, bankReference: `AUTO-${order._id}`.toUpperCase() }, 'auto').catch(() => {}); return upiTopUpView(await UpiTopUp.findById(order._id));
}

export async function reviewUpiDeposit(id, state, adminEmail) {
  if (!validId(id)) throw httpError(404, 'Top-up not found.');
  if (!['no_deposit', 'pending'].includes(state)) throw httpError(400, 'Select a valid review status.');
  const markMissing = state === 'no_deposit';
  const updated = await UpiTopUp.findOneAndUpdate(
    { _id: id, approvedAt: { $exists: false }, noDepositAt: { $exists: !markMissing } },
    markMissing
      ? { $set: { noDepositAt: new Date(), noDepositBy: adminEmail } }
      : { $unset: { noDepositAt: '', noDepositBy: '' } },
    { new: true },
  );
  const order = updated || await UpiTopUp.findById(id);
  if (!order) throw httpError(404, 'Top-up not found.');
  if (order.approvedAt) throw httpError(409, 'This deposit has already been verified and credited.');
  return { order: upiTopUpView(order), changed: !!updated };
}

export async function approveUpiTopUp(id, body, adminEmail) {
  if (!validId(id)) throw httpError(404, 'Top-up not found.');
  const bankReference = typeof body?.bankReference === 'string' ? body.bankReference.trim().toUpperCase() : '';
  if (!transactionReference.test(bankReference) || bankReference.length < 6
    || !Number.isSafeInteger(body?.receivedPaise) || body.receivedPaise <= 0) {
    throw httpError(400, 'Enter the bank statement reference and exact amount received.');
  }

  try {
    return await mongoose.connection.transaction(async (session) => {
      const order = await UpiTopUp.findById(id).session(session);
      if (!order) throw httpError(404, 'Top-up not found.');
      if (order.noDepositAt) throw httpError(409, 'Reopen this top-up before approving a deposit.');
      if (order.expectedPaise !== body.receivedPaise) throw httpError(409, 'The received amount must match the order amount.');
      if (order.approvedAt) {
        if (order.bankReference !== bankReference) throw httpError(409, 'This order was already approved under another bank reference.');
        return upiTopUpView(order);
      }
      Object.assign(order, { bankReference, approvedAt: new Date(), approvedBy: adminEmail });
      await order.save({ session });
      await changePoints(order.userId, order.points, {
        kind: 'upi_credit', reason: 'UPI payment approved', actor: adminEmail, paymentOrderId: order._id,
      }, session);
      return upiTopUpView(order);
    });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.bankReference) {
      throw httpError(409, 'This bank reference has already been credited to another top-up.');
    }
    throw error;
  }
}
