export interface FoodLookupResult {
  name: string;
  quantity: number;
  unit: 'serving' | 'g' | 'ml';
  caloriesPerRef: number;
  proteinPerRef: number;
}

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';

export async function lookupFoodNutrition(
  rawQuery: string,
  apiKey: string
): Promise<FoodLookupResult> {
  const query = rawQuery.trim();
  if (!query || query.length > 120) {
    throw new Error('Please enter a short food description (1–120 characters).');
  }
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const prompt = `Estimate realistic nutrition for this food entry (commonly Indian or general fitness food): "${query}".
Return STRICT JSON with exactly these fields:
{
  "name": string (clean food name without leading quantity, e.g. "Boiled Egg", "Aloo Paratha", "Toned Milk"),
  "quantity": number (the amount mentioned, e.g. 1 if no number given, or 250 if "250ml milk", or 150 if "150g paneer"),
  "unit": "serving" | "g" | "ml" (use "ml" for liquids measured in ml/liters, "g" for foods measured in grams/kg, otherwise "serving"),
  "caloriesPerRef": number (if unit is "serving", kcal per 1 serving; if unit is "g" or "ml", kcal per 100g or 100ml),
  "proteinPerRef": number (if unit is "serving", protein grams per 1 serving; if unit is "g" or "ml", protein grams per 100g or 100ml)
}`;

  const res = await fetch(GEMINI_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Nutrition lookup failed (${res.status}). ${errText.slice(0, 120)}`);
  }

  const payload = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('No nutrition estimate returned for that food.');
  }

  let parsed: Partial<FoodLookupResult>;
  try {
    const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    parsed = JSON.parse(cleaned) as Partial<FoodLookupResult>;
  } catch {
    throw new Error('Could not parse nutrition estimate.');
  }

  const unit: 'serving' | 'g' | 'ml' =
    parsed.unit === 'g' || parsed.unit === 'ml' ? parsed.unit : 'serving';
  const quantity =
    typeof parsed.quantity === 'number' && parsed.quantity > 0
      ? Math.round(parsed.quantity * 10) / 10
      : 1;
  const caloriesPerRef =
    typeof parsed.caloriesPerRef === 'number' && parsed.caloriesPerRef >= 0
      ? Math.round(parsed.caloriesPerRef)
      : 0;
  const proteinPerRef =
    typeof parsed.proteinPerRef === 'number' && parsed.proteinPerRef >= 0
      ? Math.round(parsed.proteinPerRef * 10) / 10
      : 0;
  const name =
    typeof parsed.name === 'string' && parsed.name.trim()
      ? parsed.name.trim()
      : query;

  return {
    name,
    quantity,
    unit,
    caloriesPerRef,
    proteinPerRef,
  };
}
