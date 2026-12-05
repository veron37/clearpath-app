import { lookupFoodNutrition } from '../lib/geminiFood.js';

interface VercelReq {
  method?: string;
  body?: unknown;
}

interface VercelRes {
  status: (code: number) => VercelRes;
  json: (data: unknown) => void;
}

export default async function handler(req: VercelReq, res: VercelRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY ?? '';
  const body =
    typeof req.body === 'string'
      ? (JSON.parse(req.body || '{}') as { query?: string })
      : ((req.body ?? {}) as { query?: string });

  const query = typeof body.query === 'string' ? body.query : '';

  try {
    const result = await lookupFoodNutrition(query, apiKey);
    res.status(200).json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to estimate nutrition.';
    res.status(400).json({ error: message });
  }
}
