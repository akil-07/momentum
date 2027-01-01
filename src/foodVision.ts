import type { SavedFood } from './store'

export interface DetectedFood {
  id: string
  name: string
  portion: string
  kcal: number
  protein: number
  carbs: number
  fat: number
  qty: number
  keep: boolean
}

export interface FoodAnalysis {
  items: DetectedFood[]
  summary: string
}

/** Resize & compress an image file to a lightweight JPEG base64 string (max 960px for fast mobile upload & crisp labels) */
export function compressFoodImage(file: File, maxDim = 960): Promise<{ base64: string; mime: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      let { width, height } = img
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height)
        width = Math.round(width * scale)
        height = Math.round(height * scale)
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return reject(new Error('Canvas not supported'))
      ctx.drawImage(img, 0, 0, width, height)
      const dataUrl = canvas.toDataURL('image/jpeg', 0.78)
      const base64 = dataUrl.split(',')[1]
      resolve({ base64, mime: 'image/jpeg', dataUrl })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read image'))
    }
    img.src = url
  })
}

/** Create a lightweight JPEG thumbnail (~240px) suitable for storing on logged meals */
export function makeMealThumb(dataUrl: string, maxDim = 240): Promise<string> {
  return new Promise(resolve => {
    const img = new Image()
    img.onload = () => {
      let { width, height } = img
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height)
        width = Math.round(width * scale)
        height = Math.round(height * scale)
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) return resolve(dataUrl)
      ctx.drawImage(img, 0, 0, width, height)
      resolve(canvas.toDataURL('image/jpeg', 0.68))
    }
    img.onerror = () => resolve(dataUrl)
    img.src = dataUrl
  })
}

const NUTRITION_PROMPT = `You are a precision nutritionist AI (like HealthifyMe Snap).
Analyze the image carefully. It will be either:
(A) A **Nutrition Facts / Nutritional Information label** on the back of a packaged food/drink, OR
(B) A **packaged product** (brand/front visible), OR
(C) A **cooked / plated meal**.

Follow these exact rules:
- **IF A NUTRITION LABEL IS VISIBLE (back of packet):**
  - Read the **EXACT printed numbers** directly from the label (Energy/Calories in kcal, Protein in g, Carbohydrates in g, Total Fat in g). Do NOT guess or approximate when exact numbers are printed!
  - If Energy is only given in kJ, convert kJ / 4.184 = kcal.
  - Use the **per serving / per pack** column if shown (e.g., "1 serving (30g)" or "1 pack (50g)"); if only "Per 100g" / "Per 100ml" is printed, use that and clearly state "Per 100g" in \`portion\`.
  - Include the product name if visible (else "Packaged Food (Label)") and mention "Exact values read from nutrition label" in \`summary\`.
- **IF A PACKAGED PRODUCT FRONT IS VISIBLE (no label):**
  - Identify the exact brand/product and pack size if readable, and provide its standard official nutrition values.
- **IF A KITCHEN FOOD WEIGHING SCALE IS VISIBLE:**
  - Read the **EXACT number & unit on the scale display** (e.g., 185 g, 240 ml, 0.35 kg).
  - Calculate calories and macros for that **exact weighed amount** (instead of guessing a generic serving), and write e.g. "185g (on scale)" in \`portion\`.
  - If one photo shows a food item and another photo shows its nutrition label or scale reading, combine them together accurately.
- **IF MULTIPLE PHOTOS ARE PROVIDED:**
  - Analyze all photos together: if they show different food items/bowls on a scale or plate, list each distinct item once; if two photos show the same meal from different angles (or food + its label), combine the info rather than double-counting.
- **IF A PLATED / COOKED MEAL:**
  - Always estimate the **TOTAL food visible in the entire photo** (do not randomly guess 1 serving vs whole platter). If it looks like a sharing platter (e.g., 2 full chicken leg quarters + large mound of rice), note in \`summary\` that it's the total for the full platter shown so the user can adjust \`qty\` (e.g. 0.5).
  - Break down every distinct component into separate \`items\` with realistic weights/counts (e.g., protein/meat pieces counted explicitly, rice in cups/grams, visible nuts/toppings, and cooking oil/ghee/butter).
  - Keep macro math consistent: \`kcal ≈ protein*4 + carbs*4 + fat*9\`.
  - Account accurately for Indian (South & North Indian), Middle Eastern (Mandi/Kabsa/Biryani), and global cuisines.

Return ONLY valid JSON matching this exact structure (no markdown, no extra text):
{
  "summary": "Brief 1-sentence description (or note that exact nutrition label values were read)",
  "items": [
    {
      "name": "Food or product name",
      "portion": "Exact label serving size or estimated serving",
      "kcal": 250,
      "protein": 8,
      "carbs": 35,
      "fat": 7
    }
  ]
}`

function parseResult(rawText: string): FoodAnalysis {
  const cleaned = rawText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
  const match = cleaned.match(/\{[\s\S]*\}/)
  if (!match) throw new Error('AI did not return valid food data')
  const parsed = JSON.parse(match[0]) as { summary?: string; items?: Array<Record<string, unknown>> }
  const rawItems = Array.isArray(parsed.items) ? parsed.items : []
  if (!rawItems.length) throw new Error('No food items detected in the photo')

  const items: DetectedFood[] = rawItems.map((it, i) => ({
    id: `snap-${Date.now()}-${i}`,
    name: String(it.name || 'Food item'),
    portion: String(it.portion || '1 serving'),
    kcal: Math.max(0, Math.round(Number(it.kcal) || 0)),
    protein: Math.max(0, Math.round(Number(it.protein) || 0)),
    carbs: Math.max(0, Math.round(Number(it.carbs) || 0)),
    fat: Math.max(0, Math.round(Number(it.fat) || 0)),
    qty: 1,
    keep: true,
  }))

  return {
    summary: String(parsed.summary || 'Detected meal'),
    items,
  }
}

function buildNutritionPrompt(savedFoods?: SavedFood[], userNote?: string): string {
  let out = NUTRITION_PROMPT
  const list = (savedFoods || []).filter(f => !f.del)
  if (list.length) {
    const lines = list.map(f =>
      `- "${f.name}" (${f.portion}): ${f.kcal} kcal, Protein ${f.protein}g, Carbs ${f.carbs}g, Fat ${f.fat}g${f.keywords ? ` [cues: ${f.keywords}]` : ''}`
    ).join('\n')
    out += `

**USER'S SAVED MEALS & CAPTURED NUTRITION LABELS (HIGHEST PRIORITY):**
If the photo matches ANY saved item below (by packaging, brand, product name, dish appearance, or cues), do NOT guess calories from scratch — derive them **directly by scaling that saved nutrition label to the portion actually visible in the photo**:
1. Estimate the visible quantity/weight/volume in the photo (e.g., ~50g on a plate vs a "Per 100g" label = 0.5×, ~1.5 scoops vs a "1 scoop (30g)" label = 1.5×, half a pack = 0.5×, 2 packs = 2×).
2. Multiply the saved item's \`kcal\`, \`protein\`, \`carbs\`, and \`fat\` by that exact portion ratio (round to whole numbers).
3. Write the estimated portion and ratio clearly in \`portion\` (e.g., \`"~50g estimated (0.5× of Per 100g)"\`) and mention \`"Derived from saved nutrition label: <name>"\` in \`summary\`.
Saved library:
${lines}`
  }

  const note = userNote?.trim()
  if (note) {
    out += `

**USER CORRECTION & COOKING DETAILS (MANDATORY OVERRIDE):**
The user inspected the photo and specified: "${note}".
You MUST strictly follow these corrections:
- If the user corrects the food name/ingredients, identify it as that exact food instead of your previous guess.
- If the user says "no oil", "zero oil", "air-fried", "boiled", or "light oil", adjust fat and calories accordingly (0 oil calories if no oil added).
- If the user specifies exact weight/quantity (e.g. "200g", "1 cup", "2 pieces"), calculate nutrition for that exact quantity.`
  }
  return out
}

export async function analyzeFoodPhotos(
  images: Array<{ base64: string; mime: string }>,
  provider: 'gemini' | 'openai',
  apiKey: string,
  savedFoods?: SavedFood[],
  userNote?: string
): Promise<FoodAnalysis> {
  const key = apiKey.replace(/\s+/g, '')
  if (!key) throw new Error('Please add your free Gemini API key first')
  if (!images.length) throw new Error('Please select at least one image')
  const prompt = buildNutritionPrompt(savedFoods, userNote)

  // 1. Try same-origin /api/vision proxy first (avoids iOS Safari CORS / "Load failed" issues on Vercel & local server)
  try {
    const proxyRes = await fetch('/api/vision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base64: images[0].base64,
        mime: images[0].mime,
        images,
        provider,
        apiKey: key,
        prompt,
      }),
    })
    const ct = proxyRes.headers.get('content-type') || ''
    if (ct.includes('application/json')) {
      const pData = await proxyRes.json() as { text?: string; error?: string }
      if (proxyRes.ok && pData.text) return parseResult(pData.text)
      // Fall through to direct browser fetch on 404/502/503/504 (timeouts / overloaded proxy)
      if (!proxyRes.ok && pData.error && ![404, 502, 503, 504].includes(proxyRes.status)) {
        throw new Error(pData.error)
      }
    }
  } catch (e) {
    // Only rethrow real API errors returned from the proxy; network/404 falls through to direct fetch
    if (e instanceof Error && !e.message.includes('Load failed') && !e.message.includes('Failed to fetch')) {
      throw e
    }
  }

  // 2. Direct browser fallback
  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              ...images.map(im => ({ type: 'image_url', image_url: { url: `data:${im.mime};base64,${im.base64}` } })),
            ],
          },
        ],
      }),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({})) as { error?: { message?: string } }
      throw new Error(err?.error?.message || `OpenAI API error (${res.status})`)
    }
    const data = await res.json() as { choices?: Array<{ message?: { content?: string } }> }
    const text = data.choices?.[0]?.message?.content || ''
    return parseResult(text)
  }

  // Default: Google Gemini (disable thinkingBudget on 2.5 models for ~1-2s responses)
  const retryStatuses = new Set([404, 429, 500, 502, 503, 504])
  let lastError = 'Gemini API request failed'
  for (const model of ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash']) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`
    const genCfg = {
      temperature: 0,
      responseMimeType: 'application/json',
      ...(model.startsWith('gemini-2.5-') ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    }
    let res: Response
    try {
      res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                ...images.map(im => ({ inline_data: { mime_type: im.mime, data: im.base64 } })),
              ],
            },
          ],
          generationConfig: genCfg,
        }),
      })
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      lastError = msg.includes('Load failed') || msg.includes('Failed to fetch')
        ? 'Network connection dropped while analyzing photo. Please tap Retry.'
        : msg
      continue
    }
    if (res.ok) {
      const data = await res.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text || ''
      return parseResult(text)
    }
    const err = await res.json().catch(() => ({})) as { error?: { message?: string } }
    lastError = err?.error?.message || `Gemini API error (${res.status})`
    if (retryStatuses.has(res.status)) continue
    throw new Error(lastError)
  }
  throw new Error(lastError)
}

export async function analyzeFoodPhoto(
  base64: string,
  mime: string,
  provider: 'gemini' | 'openai',
  apiKey: string,
  savedFoods?: SavedFood[],
  userNote?: string
): Promise<FoodAnalysis> {
  return analyzeFoodPhotos([{ base64, mime }], provider, apiKey, savedFoods, userNote)
}

export async function analyzeFoodText(
  description: string,
  provider: 'gemini' | 'openai',
  apiKey: string,
  savedFoods?: SavedFood[]
): Promise<FoodAnalysis> {
  const key = apiKey.replace(/\s+/g, '')
  const textQuery = description.trim()
  if (!textQuery) throw new Error('Enter what you ate first')
  if (!key) throw new Error('Please add your free Gemini API key first')

  const list = (savedFoods || []).filter(f => !f.del)
  const savedBlock = list.length
    ? `\n\nUSER'S SAVED FOODS (use these exact values if matched, scaled by quantity):\n${list.map(f => `- "${f.name}" (${f.portion}): ${f.kcal} kcal, P:${f.protein}g C:${f.carbs}g F:${f.fat}g`).join('\n')}`
    : ''

  const systemPrompt = `You are a precision nutritionist AI (like HealthifyMe).
The user will describe a meal or food they ate in plain text (including quantities, weights in grams/ml, or cooking notes like "no oil").
Break it down into distinct food items with accurate calories and macros (kcal ≈ protein*4 + carbs*4 + fat*9).${savedBlock}

Return ONLY valid JSON:
{
  "summary": "Brief 1-sentence summary of the meal",
  "items": [
    {
      "name": "Food item name",
      "portion": "Exact quantity/weight described",
      "kcal": 250,
      "protein": 10,
      "carbs": 30,
      "fat": 8
    }
  ]
}`

  try {
    const proxyRes = await fetch('/api/fitness-coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiKey: key,
        provider,
        systemPrompt,
        messages: [{ role: 'user', content: textQuery }],
      }),
    })
    const ct = proxyRes.headers.get('content-type') || ''
    if (ct.includes('application/json')) {
      const pData = await proxyRes.json() as { text?: string; error?: string }
      if (proxyRes.ok && pData.text) return parseResult(pData.text)
      if (!proxyRes.ok && pData.error && ![404, 502, 503, 504].includes(proxyRes.status)) {
        throw new Error(pData.error)
      }
    }
  } catch (e) {
    if (e instanceof Error && !e.message.includes('Load failed') && !e.message.includes('Failed to fetch')) {
      throw e
    }
  }

  if (provider === 'openai') {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: textQuery },
        ],
      }),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({})) as { error?: { message?: string } }
      throw new Error(err?.error?.message || `OpenAI API error (${res.status})`)
    }
    const data = await res.json() as { choices?: Array<{ message?: { content?: string } }> }
    return parseResult(data.choices?.[0]?.message?.content || '')
  }

  let lastError = 'Gemini API request failed'
  const retryStatuses = new Set([404, 429, 500, 502, 503, 504])
  for (const model of ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.5-flash']) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`
    const genCfg = {
      temperature: 0,
      responseMimeType: 'application/json',
      ...(model.startsWith('gemini-2.5-') ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
    }
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: textQuery }] }],
          generationConfig: genCfg,
        }),
      })
      if (res.ok) {
        const data = await res.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }
        return parseResult(data.candidates?.[0]?.content?.parts?.[0]?.text || '')
      }
      const err = await res.json().catch(() => ({})) as { error?: { message?: string } }
      lastError = err?.error?.message || `Gemini API error (${res.status})`
      if (retryStatuses.has(res.status)) continue
      throw new Error(lastError)
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e)
    }
  }
  throw new Error(lastError)
}
