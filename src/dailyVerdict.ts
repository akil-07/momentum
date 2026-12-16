import { dateKey, dayCalories, getState, latestWeight, liveMeals, setDailyVerdict, type DailyVerdict } from './store'

export async function generateDailyVerdict(): Promise<DailyVerdict> {
  const st = getState()
  const today = dateKey()
  const d = st.days[today]
  const key = (st.settings.visionKey || '').replace(/\s+/g, '')
  const provider = st.settings.visionProvider || 'gemini'
  if (!key) throw new Error('Add your Gemini or OpenAI API key first to generate the 10 PM verdict.')

  const meals = liveMeals(d)
  const eatenKcal = dayCalories(d)
  const calTarget = st.settings.calorieTarget || 2000
  const steps = d?.steps || 0
  const stepsTarget = st.settings.stepsTarget || 10000
  const activeKcal = d?.activeKcal || 0
  const totalP = Math.round(meals.reduce((s, m) => s + (m.protein || 0), 0))
  const totalC = Math.round(meals.reduce((s, m) => s + (m.carbs || 0), 0))
  const totalF = Math.round(meals.reduce((s, m) => s + (m.fat || 0), 0))
  const lastW = latestWeight(st)
  const curKg = d?.weightKg ?? lastW?.kg ?? 0
  const pTarget = curKg > 0 ? Math.round(curKg * 1.8) : Math.round((calTarget * 0.25) / 4)

  const sortedMeals = [...meals].sort((a, b) => a.at - b.at)
  const mealList = sortedMeals.length
    ? sortedMeals.map(m => `- ${new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })}: ${m.name} (${m.kcal} kcal, P:${m.protein || 0}g C:${m.carbs || 0}g F:${m.fat || 0}g)`).join('\n')
    : 'No meals logged today.'

  const systemPrompt = `You are a direct, evidence-based personal Fitness & Nutrition Coach giving an end-of-day 10:00 PM Full-Day Verdict.

USER'S FULL DAY SUMMARY (${today}):
- Calorie Budget: ${calTarget} kcal | Eaten today: ${eatenKcal} kcal (${calTarget - eatenKcal >= 0 ? `${calTarget - eatenKcal} kcal under target` : `${eatenKcal - calTarget} kcal over target`})
- Weekly loss goal: ${st.settings.weeklyLossKg || 0.5} kg/week
- Macros today: Protein ${totalP}g / ${pTarget}g target | Carbs ${totalC}g | Fat ${totalF}g
- Movement: ${steps.toLocaleString()} / ${stepsTarget.toLocaleString()} steps | Active Burn: ${activeKcal} kcal
- All meals logged today:
${mealList}

Give a crisp, honest end-of-day verdict. Return ONLY valid JSON:
{
  "verdict": "good" | "caution" | "warn",
  "score": 8,
  "headline": "Short 4-7 word full-day verdict",
  "summary": "2-3 sentences reviewing today's meals, calorie deficit, protein intake, and movement/steps.",
  "tip": "1 concrete, practical tip for tonight or tomorrow."
}`

  const res = await fetch('/api/fitness-coach', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apiKey: key,
      provider,
      systemPrompt,
      messages: [{ role: 'user', content: 'Give me my 10:00 PM full-day verdict for today.' }],
    }),
  })
  const data = await res.json().catch(() => ({})) as { text?: string; error?: string }
  if (!res.ok || !data.text) {
    throw new Error(data.error || `Failed to generate verdict (${res.status})`)
  }
  const cleaned = data.text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
  const match = cleaned.match(/\{[\s\S]*\}/)
  if (!match) throw new Error('Unexpected response from AI')
  const parsed = JSON.parse(match[0]) as {
    verdict?: string; score?: number; headline?: string; summary?: string; tip?: string
  }

  const saved: DailyVerdict = {
    verdict: parsed.verdict === 'good' || parsed.verdict === 'warn' ? parsed.verdict : 'caution',
    score: Math.max(1, Math.min(10, Math.round(Number(parsed.score) || 7))),
    headline: String(parsed.headline || 'Daily Verdict'),
    summary: String(parsed.summary || ''),
    tip: parsed.tip ? String(parsed.tip) : undefined,
    generatedAt: Date.now(),
    eatenKcal,
    targetKcal: calTarget,
    proteinG: totalP,
    steps,
    activeKcal,
  }
  setDailyVerdict(saved, today)
  return saved
}
