import { Request, Response } from 'express';
import { z } from 'zod';
import { AuthenticatedRequest } from '../../middlewares/auth.middleware.js';
import {
  confirmAndRecordFunding,
  confirmCheckoutSession,
  createStripeCheckoutSession,
  createStripePaymentIntent,
  getTotalFundingSummary,
  listFundingsPaginated,
  processStripeWebhook,
} from './funding.service.js';

const createIntentSchema = z.object({
  amount: z.number().min(1, 'Minimum donation is $1').max(50000),
});

const checkoutSchema = z.object({
  amount: z.number().min(1, 'Minimum donation is $1').max(50000),
  returnUrl: z.string().url().optional(),
  successUrl: z.string().url().optional(),
  cancelUrl: z.string().url().optional(),
});

const confirmSchema = z.object({
  paymentIntentId: z.string().min(5),
});

const confirmSessionSchema = z.object({
  sessionId: z.string().min(5),
});

export async function getFundings(req: AuthenticatedRequest, res: Response): Promise<void> {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));

  const data = await listFundingsPaginated(page, limit);
  res.status(200).json({ success: true, data });
}

export async function getFundingSummaryHandler(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const summary = await getTotalFundingSummary();
  res.status(200).json({ success: true, data: summary });
}

export async function createPaymentIntentHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const parsed = createIntentSchema.safeParse({
    amount: Number(req.body?.amount),
  });
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: 'Please provide a valid donation amount ($1 - $50,000)',
    });
    return;
  }

  try {
    const result = await createStripePaymentIntent(parsed.data.amount, req.user);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    console.error('Stripe createPaymentIntent error:', error);
    res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to initialize Stripe payment',
    });
  }
}

export async function createCheckoutSessionHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const parsed = checkoutSchema.safeParse({
    amount: Number(req.body?.amount),
    returnUrl: typeof req.body?.returnUrl === 'string' ? req.body.returnUrl : undefined,
    successUrl: typeof req.body?.successUrl === 'string' ? req.body.successUrl : undefined,
    cancelUrl: typeof req.body?.cancelUrl === 'string' ? req.body.cancelUrl : undefined,
  });
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: 'Please provide a valid donation amount ($1 - $50,000)',
    });
    return;
  }

  try {
    const result = await createStripeCheckoutSession(parsed.data.amount, req.user, {
      returnUrl: parsed.data.returnUrl,
      successUrl: parsed.data.successUrl,
      cancelUrl: parsed.data.cancelUrl,
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    console.error('Stripe createCheckoutSession error:', error);
    res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to start Stripe checkout',
    });
  }
}

export async function confirmFundingHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const parsed = confirmSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid paymentIntentId' });
    return;
  }

  try {
    const record = await confirmAndRecordFunding(parsed.data.paymentIntentId, req.user);
    res.status(201).json({ success: true, data: record });
  } catch (error) {
    console.error('Stripe confirmFunding error:', error);
    res.status(400).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to verify payment',
    });
  }
}

export async function confirmSessionHandler(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  if (!req.user) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }

  const parsed = confirmSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Invalid sessionId' });
    return;
  }

  try {
    const record = await confirmCheckoutSession(parsed.data.sessionId, req.user);
    res.status(201).json({ success: true, data: record });
  } catch (error) {
    console.error('Stripe confirmSession error:', error);
    res.status(400).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to verify payment',
    });
  }
}

export async function stripeWebhookHandler(req: Request, res: Response): Promise<void> {
  const signature = req.headers['stripe-signature'];
  if (!signature || typeof signature !== 'string') {
    res.status(400).json({ success: false, message: 'Missing stripe-signature header' });
    return;
  }

  try {
    const result = await processStripeWebhook(req.body as Buffer, signature);
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    console.error('Stripe webhook error:', error);
    res.status(400).json({
      success: false,
      message: error instanceof Error ? error.message : 'Webhook verification failed',
    });
  }
}
