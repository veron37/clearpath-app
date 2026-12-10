export interface FoodLookupItem {
  name: string;
  quantity: number;
  unit: 'serving' | 'g' | 'ml';
  caloriesPerRef: number;
  proteinPerRef: number;
}

export interface FoodLookupResult extends FoodLookupItem {
  items: FoodLookupItem[];
}

const GEMINI_MODELS: Array<{
  model: string;
  generationConfig: Record<string, unknown>;
}> = [
  {
    model: 'gemini-flash-lite-latest',
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.2,
    },
  },
  {
    model: 'gemini-3.5-flash-lite',
    generationConfig: {
      responseMimeType: 'application/json',
      thinkingConfig: { thinkingLevel: 'MINIMAL' },
    },
  },
];

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export async function authorizeFoodLookup(params: {
  authHeader?: string;
  clientIp?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const ip = params.clientIp || 'local';
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
  } else if (bucket.count >= 25) {
    return {
      ok: false,
      status: 429,
      error: 'Too many lookups right now. Wait a minute and try again.',
    };
  } else {
    bucket.count += 1;
  }

  if (params.supabaseUrl && params.supabaseAnonKey) {
    const rawAuth = params.authHeader ?? '';
    const token = rawAuth.startsWith('Bearer ') ? rawAuth.slice(7).trim() : '';
    if (!token) {
      return {
        ok: false,
        status: 401,
        error: 'Sign in via Profile to use AI food lookup.',
      };
    }

    const verifyRes = await fetch(
      `${params.supabaseUrl.replace(/\/$/, '')}/auth/v1/user`,
      {
        headers: {
          apikey: params.supabaseAnonKey,
          Authorization: `Bearer ${token}`,
        },
      }
    );
    if (!verifyRes.ok) {
      return {
        ok: false,
        status: 401,
        error: 'Session expired. Please sign in again to use AI food lookup.',
      };
    }
  }

  return { ok: true };
}

function sanitizeFoodLookupItem(
  raw: Partial<FoodLookupItem>,
  fallbackName: string
): FoodLookupItem {
  const unit: 'serving' | 'g' | 'ml' =
    raw.unit === 'g' || raw.unit === 'ml' ? raw.unit : 'serving';
  const quantity =
    typeof raw.quantity === 'number' && raw.quantity > 0
      ? Math.round(raw.quantity * 10) / 10
      : 1;
  const caloriesPerRef =
    typeof raw.caloriesPerRef === 'number' && raw.caloriesPerRef >= 0
      ? Math.round(raw.caloriesPerRef)
      : 0;
  const proteinPerRef =
    typeof raw.proteinPerRef === 'number' && raw.proteinPerRef >= 0
      ? Math.round(raw.proteinPerRef * 10) / 10
      : 0;
  const name =
    typeof raw.name === 'string' && raw.name.trim()
      ? raw.name.trim()
      : fallbackName;

  return {
    name,
    quantity,
    unit,
    caloriesPerRef,
    proteinPerRef,
  };
}

export async function lookupFoodNutrition(
  rawQuery: string,
  apiKey: string
): Promise<FoodLookupResult> {
  const query = rawQuery.trim();
  if (!query || query.length > 220) {
    throw new Error('Please enter a food description (1–220 characters).');
  }
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const prompt = `Estimate realistic nutrition for this food entry (commonly Indian or general fitness food): "${query}".
If the description mentions multiple distinct foods (e.g. "5 whole eggs and 2 brown bread", "2 rotis, 1 bowl dal and curd"), split them into SEPARATE entries in the "items" array in order.
Return STRICT JSON with this shape:
{
  "items": [
    {
      "name": string (clean singular/readable food name WITHOUT leading quantity, e.g. "Whole Egg", "Brown Bread", "Boiled Egg", "Aloo Paratha", "Toned Milk"),
      "quantity": number (exact amount for THIS item, e.g. 5 for "5 whole eggs", 2 for "2 brown bread", 250 for "250ml milk", 150 for "150g paneer", 1 if omitted),
      "unit": "serving" | "g" | "ml" (use "ml" for liquids measured in ml/liters, "g" for foods measured in grams/kg, otherwise "serving"),
      "caloriesPerRef": number (PER-UNIT kcal! IMPORTANT: if unit is "serving", kcal for ONLY 1 serving/piece/slice — NEVER multiplied by quantity; if unit is "g" or "ml", kcal per 100g or 100ml),
      "proteinPerRef": number (PER-UNIT protein grams! If unit is "serving", protein for ONLY 1 serving/piece/slice — NEVER multiplied by quantity; if unit is "g" or "ml", protein grams per 100g or 100ml)
    }
  ]
}`;

  let text: string | undefined;
  let lastErrMsg = 'Nutrition lookup failed.';

  for (const candidate of GEMINI_MODELS) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${candidate.model}:generateContent`;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: candidate.generationConfig,
        }),
        signal: AbortSignal.timeout(12_000),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        lastErrMsg = `Nutrition lookup failed (${res.status}). ${errText.slice(0, 120)}`;
        continue;
      }

      const payload = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const candidateText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
      if (candidateText) {
        text = candidateText;
        break;
      }
      lastErrMsg = 'No nutrition estimate returned for that food.';
    } catch (err) {
      lastErrMsg =
        err instanceof Error && err.name === 'TimeoutError'
          ? 'AI lookup timed out. Please try again.'
          : err instanceof Error
            ? err.message
            : 'Nutrition lookup failed.';
    }
  }

  if (!text) {
    throw new Error(lastErrMsg);
  }

  let parsed: unknown;
  try {
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('Could not parse nutrition estimate.');
  }

  const rawItems: Array<Partial<FoodLookupItem>> = (() => {
    if (Array.isArray(parsed)) {
      const first = parsed[0] as { items?: unknown } | undefined;
      if (first && typeof first === 'object' && Array.isArray(first.items)) {
        return (first.items as Array<Partial<FoodLookupItem>>).slice(0, 8);
      }
      return (parsed as Array<Partial<FoodLookupItem>>).slice(0, 8);
    }
    if (parsed && typeof parsed === 'object') {
      const obj = parsed as { items?: unknown } & Partial<FoodLookupItem>;
      if (Array.isArray(obj.items) && obj.items.length > 0) {
        return (obj.items as Array<Partial<FoodLookupItem>>).slice(0, 8);
      }
      return [obj];
    }
    return [];
  })();

  const items = rawItems
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry) => sanitizeFoodLookupItem(entry, query));

  const primary = items[0] ?? sanitizeFoodLookupItem({}, query);

  return {
    ...primary,
    items: items.length > 0 ? items : [primary],
  };
}
