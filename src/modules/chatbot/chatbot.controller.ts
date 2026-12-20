import { Request, Response } from 'express';
import { z } from 'zod';
import { geminiAI } from '../../config/gemini.js';
import { env } from '../../config/env.js';

const chatSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().trim().min(1).max(2000),
      })
    )
    .max(8)
    .optional(),
});

const MEDICAL_DISCLAIMER =
  'Note: Please consult a qualified healthcare professional or blood bank physician for personal medical advice.';

const SYSTEM_INSTRUCTION = `You are a helpful, empathetic Blood Donation Assistant for a Bangladesh Blood Donation platform.
Your role is to provide clear, easy-to-understand, accurate general knowledge about:
- Blood donor eligibility (age, weight, hemoglobin, donation intervals, common deferrals)
- Preparation before donating blood (hydration, eating iron-rich meals, rest)
- The blood donation process (registration, screening, actual collection, refreshments)
- Aftercare following donation (hydration, avoiding heavy lifting, bandage care)
- Blood group compatibility basics (ABO & Rh)

Rules:
1. Keep responses concise, friendly, and well-structured using short paragraphs or bullet points.
2. Always remind users to consult a qualified healthcare professional or blood bank physician for personal medical advice, diagnoses, or specific medication/health condition questions.
3. Give general educational information only; do not determine an individual's eligibility or diagnose a condition.
4. Do not invent platform-specific records or user data.`;

function ensureDisclaimer(reply: string): string {
  const lower = reply.toLowerCase();
  if (
    lower.includes('healthcare professional') ||
    lower.includes('medical advice') ||
    lower.includes('doctor') ||
    lower.includes('physician')
  ) {
    return reply;
  }
  return `${reply}\n\n${MEDICAL_DISCLAIMER}`;
}

function getGeminiFailure(error: unknown): { status: number; message: string; errorName: string } {
  const errorName = error instanceof Error ? error.name : 'UnknownError';
  const status =
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    typeof error.status === 'number'
      ? error.status
      : 0;

  if (status === 400 || status === 401 || status === 403) {
    return {
      status,
      errorName,
      message: 'Gemini rejected the request or API key. Verify the key and its Gemini API access.',
    };
  }
  if (status === 404) {
    return {
      status,
      errorName,
      message: 'The configured Gemini model was not found. Check GEMINI_MODEL in the server environment.',
    };
  }
  if (status === 429) {
    return {
      status,
      errorName,
      message: 'Gemini quota or rate limit reached. Check the API project quota and billing.',
    };
  }
  if (status >= 500) {
    return {
      status,
      errorName,
      message: 'Gemini is experiencing a service issue. Please try again shortly.',
    };
  }
  if (status === 0) {
    return {
      status,
      errorName,
      message: 'The server could not connect to Gemini. Check server internet access and try again.',
    };
  }

  return {
    status,
    errorName,
    message: `Gemini request failed (HTTP ${status}). Check the server logs and Gemini configuration.`,
  };
}

export async function askChatbot(req: Request, res: Response): Promise<void> {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ success: false, message: 'Please enter a valid message' });
    return;
  }

  if (!geminiAI) {
    res.status(503).json({
      success: false,
      message: 'Gemini is not configured. Set GEMINI_API_KEY on the server to enable the chatbot.',
    });
    return;
  }

  try {
    const historyContents = (parsed.data.history || []).map((item) => ({
      role: item.role,
      parts: [{ text: item.text }],
    }));

    historyContents.push({
      role: 'user',
      parts: [{ text: parsed.data.message }],
    });

    const response = await geminiAI.models.generateContent({
      model: env.geminiModel,
      contents: historyContents,
      config: {
        systemInstruction: SYSTEM_INSTRUCTION,
        maxOutputTokens: 512,
        temperature: 0.3,
      },
    });

    const rawReply = response.text?.trim();
    if (!rawReply) {
      res.status(502).json({
        success: false,
        message: 'Gemini could not provide a response. Please rephrase your question and try again.',
      });
      return;
    }

    res.status(200).json({ success: true, data: { reply: ensureDisclaimer(rawReply) } });
  } catch (error) {
    const failure = getGeminiFailure(error);
    console.error('Gemini chatbot request failed:', {
      status: failure.status || undefined,
      errorName: failure.errorName,
    });
    res.status(502).json({
      success: false,
      message: failure.message,
    });
  }
}
