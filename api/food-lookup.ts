import { authorizeFoodLookup, lookupFoodNutrition } from '../lib/geminiFood.js';

interface VercelReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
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

  const rawAuth = req.headers?.authorization;
  const authHeader = Array.isArray(rawAuth) ? rawAuth[0] : rawAuth;
  const rawFwd = req.headers?.['x-forwarded-for'];
  const clientIp = (Array.isArray(rawFwd) ? rawFwd[0] : rawFwd)
    ?.split(',')[0]
    ?.trim();

  const authCheck = await authorizeFoodLookup({
    authHeader,
    clientIp,
    supabaseUrl: process.env.VITE_SUPABASE_URL,
    supabaseAnonKey: process.env.VITE_SUPABASE_ANON_KEY,
  });

  if (!authCheck.ok) {
    res.status(authCheck.status).json({ error: authCheck.error });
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
