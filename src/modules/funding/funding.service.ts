import Stripe from 'stripe';
import { getFundingsCollection } from '../../config/db.js';
import { env } from '../../config/env.js';
import { stripe } from '../../config/stripe.js';
import { AuthUser } from '../../middlewares/auth.middleware.js';

export type FundingStatus = 'pending' | 'completed' | 'failed';

export interface FundingDTO {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  amount: number;
  currency: string;
  stripeSessionId?: string;
  paymentIntentId?: string;
  status: FundingStatus;
  mode: string;
  createdAt: Date | string;
}

const COMPLETED_STATUS_FILTER = {
  $or: [
    { status: 'completed' },
    { status: 'succeeded' },
    { status: { $exists: false } },
  ],
};

function normalizeFundingStatus(raw: unknown): FundingStatus {
  if (raw === 'completed' || raw === 'succeeded') return 'completed';
  if (raw === 'failed') return 'failed';
  if (raw === 'pending') return 'pending';
  return 'completed';
}

function formatFundingDoc(doc: Record<string, unknown>): FundingDTO {
  return {
    id: String(doc._id),
    userId: String(doc.userId ?? ''),
    userName: String(doc.userName ?? doc.donorName ?? 'Anonymous'),
    userEmail: String(doc.userEmail ?? doc.donorEmail ?? ''),
    amount: Number(doc.amount ?? 0),
    currency: String(doc.currency ?? 'USD'),
    stripeSessionId: doc.stripeSessionId ? String(doc.stripeSessionId) : undefined,
    paymentIntentId: doc.paymentIntentId ? String(doc.paymentIntentId) : undefined,
    status: normalizeFundingStatus(doc.status),
    mode: String(doc.mode ?? 'test'),
    createdAt: (doc.createdAt as Date | string) ?? new Date(),
  };
}

function getClientOrigin(): string {
  return env.clientUrls[0] || 'http://localhost:3000';
}

function resolveSafeClientUrl(targetUrl: string | undefined, defaultPath: string): string {
  const fallback = `${getClientOrigin()}${defaultPath}`;
  if (!targetUrl) return fallback;
  try {
    const parsed = new URL(targetUrl);
    const origin = parsed.origin.replace(/\/+$/, '');
    if (env.clientOrigins.includes(origin)) {
      return parsed.toString();
    }
  } catch {
    // ignore invalid redirect URLs
  }
  return fallback;
}

export async function getTotalFundingSummary(): Promise<{ totalFunding: number }> {
  const totalAgg = await getFundingsCollection()
    .aggregate([
      { $match: COMPLETED_STATUS_FILTER },
      { $group: { _id: null, totalAmount: { $sum: '$amount' } } },
    ])
    .toArray();

  const totalFunding = totalAgg[0]?.totalAmount ? Number(totalAgg[0].totalAmount) : 0;
  return { totalFunding };
}

export async function createStripePaymentIntent(amountUsd: number, user: AuthUser) {
  if (!stripe) {
    throw new Error('Stripe is not configured on the server');
  }
  if (!Number.isFinite(amountUsd) || amountUsd < 1) {
    throw new Error('Invalid donation amount');
  }

  const amountInCents = Math.round(amountUsd * 100);
  const paymentIntent = await stripe.paymentIntents.create({
    amount: amountInCents,
    currency: 'usd',
    payment_method_types: ['card'],
    receipt_email: user.email || undefined,
    metadata: {
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      purpose: 'blood-donation-funding-test',
    },
  });

  if (!paymentIntent.client_secret) {
    throw new Error('Stripe did not return a client secret');
  }

  await getFundingsCollection().insertOne({
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
    amount: Number((amountInCents / 100).toFixed(2)),
    currency: 'USD',
    paymentIntentId: paymentIntent.id,
    status: 'pending' as FundingStatus,
    mode: paymentIntent.livemode ? 'live' : 'test',
    createdAt: new Date(),
  });

  return {
    clientSecret: paymentIntent.client_secret,
    paymentIntentId: paymentIntent.id,
  };
}

export async function createStripeCheckoutSession(
  amountUsd: number,
  user: AuthUser,
  options?: {
    returnUrl?: string;
    successUrl?: string;
    cancelUrl?: string;
  }
) {
  if (!stripe) {
    throw new Error('Stripe is not configured on the server');
  }
  if (!Number.isFinite(amountUsd) || amountUsd < 1) {
    throw new Error('Invalid donation amount');
  }

  const resolvedSuccessBase = options?.successUrl
    ? resolveSafeClientUrl(options.successUrl, '/funding/success')
    : options?.returnUrl
      ? resolveSafeClientUrl(options.returnUrl, '/funding')
      : `${getClientOrigin()}/funding/success`;

  const successUrl = new URL(resolvedSuccessBase);
  successUrl.searchParams.set('payment', 'success');
  successUrl.searchParams.set('session_id', '{CHECKOUT_SESSION_ID}');
  const successUrlWithPlaceholder = successUrl
    .toString()
    .replace(/%7BCHECKOUT_SESSION_ID%7D/g, '{CHECKOUT_SESSION_ID}');

  const resolvedCancelBase = options?.cancelUrl
    ? resolveSafeClientUrl(options.cancelUrl, '/funding/cancel')
    : options?.returnUrl
      ? resolveSafeClientUrl(options.returnUrl, '/funding')
      : `${getClientOrigin()}/funding/cancel`;

  const cancelUrl = new URL(resolvedCancelBase);
  cancelUrl.searchParams.set('payment', 'cancelled');

  const amountInCents = Math.round(amountUsd * 100);
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    payment_method_types: ['card'],
    customer_email: user.email || undefined,
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: amountInCents,
          product_data: {
            name: 'RoktoSetu Community Funding',
            description:
              'Support blood donation camps, testing kits, and emergency logistics.',
          },
        },
      },
    ],
    metadata: {
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      purpose: 'blood-donation-funding-test',
    },
    payment_intent_data: {
      metadata: {
        userId: user.id,
        userName: user.name,
        userEmail: user.email,
        purpose: 'blood-donation-funding-test',
      },
    },
    success_url: successUrlWithPlaceholder,
    cancel_url: cancelUrl.toString(),
  });

  if (!session.url) {
    throw new Error('Stripe did not return a checkout URL');
  }

  await getFundingsCollection().insertOne({
    userId: user.id,
    userName: user.name,
    userEmail: user.email,
    amount: Number((amountInCents / 100).toFixed(2)),
    currency: 'USD',
    stripeSessionId: session.id,
    paymentIntentId: typeof session.payment_intent === 'string' ? session.payment_intent : undefined,
    status: 'pending' as FundingStatus,
    mode: session.livemode ? 'live' : 'test',
    createdAt: new Date(),
  });

  return { url: session.url, sessionId: session.id };
}

async function markFundingCompletedIdempotently(params: {
  stripeSessionId?: string;
  paymentIntentId?: string;
  userId?: string;
  userName?: string;
  userEmail?: string;
  amount: number;
  currency: string;
  mode: string;
}): Promise<FundingDTO> {
  const collection = getFundingsCollection();
  const matchOr: Record<string, unknown>[] = [];
  if (params.stripeSessionId) matchOr.push({ stripeSessionId: params.stripeSessionId });
  if (params.paymentIntentId) matchOr.push({ paymentIntentId: params.paymentIntentId });

  if (matchOr.length > 0) {
    const filter = matchOr.length === 1 ? matchOr[0] : { $or: matchOr };
    const updated = await collection.findOneAndUpdate(
      filter,
      {
        $set: {
          status: 'completed' as FundingStatus,
          ...(params.stripeSessionId ? { stripeSessionId: params.stripeSessionId } : {}),
          ...(params.paymentIntentId ? { paymentIntentId: params.paymentIntentId } : {}),
          amount: params.amount,
          currency: params.currency,
          mode: params.mode,
          updatedAt: new Date(),
        },
        $setOnInsert: {
          userId: params.userId || '',
          userName: params.userName || 'Anonymous',
          userEmail: params.userEmail || '',
          createdAt: new Date(),
        },
      },
      { upsert: true, returnDocument: 'after' }
    );

    if (updated) {
      return formatFundingDoc(updated as Record<string, unknown>);
    }
  }

  const doc = {
    userId: params.userId || '',
    userName: params.userName || 'Anonymous',
    userEmail: params.userEmail || '',
    amount: params.amount,
    currency: params.currency,
    stripeSessionId: params.stripeSessionId,
    paymentIntentId: params.paymentIntentId,
    status: 'completed' as FundingStatus,
    mode: params.mode,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  const result = await collection.insertOne(doc);
  return formatFundingDoc({ ...doc, _id: result.insertedId });
}

async function markFundingFailedIdempotently(params: {
  stripeSessionId?: string;
  paymentIntentId?: string;
}): Promise<void> {
  const matchOr: Record<string, unknown>[] = [];
  if (params.stripeSessionId) matchOr.push({ stripeSessionId: params.stripeSessionId });
  if (params.paymentIntentId) matchOr.push({ paymentIntentId: params.paymentIntentId });
  if (matchOr.length === 0) return;

  const filter = matchOr.length === 1 ? matchOr[0] : { $or: matchOr };
  await getFundingsCollection().updateOne(
    { ...filter, status: 'pending' },
    { $set: { status: 'failed' as FundingStatus, updatedAt: new Date() } }
  );
}

export async function confirmAndRecordFunding(
  paymentIntentId: string,
  user: AuthUser
): Promise<FundingDTO> {
  if (!stripe) {
    throw new Error('Stripe is not configured on the server');
  }

  const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);
  if (paymentIntent.status !== 'succeeded') {
    throw new Error(`Payment not completed (status: ${paymentIntent.status})`);
  }

  if (paymentIntent.metadata?.userId && paymentIntent.metadata.userId !== user.id) {
    throw new Error('Payment intent does not belong to the authenticated user');
  }

  return markFundingCompletedIdempotently({
    paymentIntentId: paymentIntent.id,
    userId: paymentIntent.metadata?.userId || user.id,
    userName: paymentIntent.metadata?.userName || paymentIntent.metadata?.donorName || user.name,
    userEmail: paymentIntent.metadata?.userEmail || paymentIntent.metadata?.donorEmail || user.email,
    amount: Number((paymentIntent.amount / 100).toFixed(2)),
    currency: paymentIntent.currency.toUpperCase(),
    mode: paymentIntent.livemode ? 'live' : 'test',
  });
}

export async function confirmCheckoutSession(
  sessionId: string,
  user: AuthUser
): Promise<FundingDTO> {
  if (!stripe) {
    throw new Error('Stripe is not configured on the server');
  }

  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status !== 'paid') {
    throw new Error(`Payment not completed (status: ${session.payment_status})`);
  }

  if (session.metadata?.userId && session.metadata.userId !== user.id) {
    throw new Error('Checkout session does not belong to the authenticated user');
  }

  const paymentIntentRef = session.payment_intent;
  const paymentIntentId =
    typeof paymentIntentRef === 'string' ? paymentIntentRef : paymentIntentRef?.id;

  const amountTotal = session.amount_total ?? 0;
  const currency = (session.currency || 'usd').toUpperCase();

  return markFundingCompletedIdempotently({
    stripeSessionId: session.id,
    paymentIntentId,
    userId: session.metadata?.userId || user.id,
    userName: session.metadata?.userName || session.metadata?.donorName || user.name,
    userEmail: session.metadata?.userEmail || session.metadata?.donorEmail || user.email,
    amount: Number((amountTotal / 100).toFixed(2)),
    currency,
    mode: session.livemode ? 'live' : 'test',
  });
}

export async function handleStripeWebhookEvent(event: Stripe.Event) {
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status === 'paid') {
      const paymentIntentId =
        typeof session.payment_intent === 'string'
          ? session.payment_intent
          : session.payment_intent?.id;

      await markFundingCompletedIdempotently({
        stripeSessionId: session.id,
        paymentIntentId,
        userId: session.metadata?.userId,
        userName: session.metadata?.userName || session.metadata?.donorName,
        userEmail: session.metadata?.userEmail || session.metadata?.donorEmail,
        amount: Number(((session.amount_total ?? 0) / 100).toFixed(2)),
        currency: (session.currency || 'usd').toUpperCase(),
        mode: session.livemode ? 'live' : 'test',
      });
    }
  } else if (event.type === 'payment_intent.succeeded') {
    const paymentIntent = event.data.object as Stripe.PaymentIntent;
    await markFundingCompletedIdempotently({
      paymentIntentId: paymentIntent.id,
      userId: paymentIntent.metadata?.userId,
      userName: paymentIntent.metadata?.userName || paymentIntent.metadata?.donorName,
      userEmail: paymentIntent.metadata?.userEmail || paymentIntent.metadata?.donorEmail,
      amount: Number((paymentIntent.amount / 100).toFixed(2)),
      currency: paymentIntent.currency.toUpperCase(),
      mode: paymentIntent.livemode ? 'live' : 'test',
    });
  } else if (event.type === 'checkout.session.expired') {
    const session = event.data.object as Stripe.Checkout.Session;
    await markFundingFailedIdempotently({ stripeSessionId: session.id });
  } else if (event.type === 'payment_intent.payment_failed') {
    const paymentIntent = event.data.object as Stripe.PaymentIntent;
    await markFundingFailedIdempotently({ paymentIntentId: paymentIntent.id });
  }

  return { received: true, type: event.type };
}

export async function processStripeWebhook(rawBody: Buffer, signature: string) {
  if (!stripe) {
    throw new Error('Stripe is not configured on the server');
  }

  const webhookSecret = env.stripeWebhookSecret;
  if (!webhookSecret || webhookSecret === 'whsec_your_stripe_webhook_secret') {
    throw new Error('Stripe webhook secret is not configured');
  }

  const event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  return handleStripeWebhookEvent(event);
}

export async function listFundingsPaginated(page: number, limit: number) {
  const collection = getFundingsCollection();
  const skip = (page - 1) * limit;

  const [docs, total, summary] = await Promise.all([
    collection
      .find(COMPLETED_STATUS_FILTER)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    collection.countDocuments(COMPLETED_STATUS_FILTER),
    getTotalFundingSummary(),
  ]);

  return {
    fundings: docs.map((d) => formatFundingDoc(d as Record<string, unknown>)),
    total,
    totalFunding: summary.totalFunding,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
