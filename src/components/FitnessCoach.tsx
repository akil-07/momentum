import { useMemo, useState } from 'react'
import { dateKey, dayCalories, getState, latestWeight, liveMeals, liveSavedFoods, setSettings, useStore } from '../store'
import { generateDailyVerdict } from '../dailyVerdict'
import { Btn, Chips, Field, Switch, spring } from './common'
import { Icon } from './fx'
import { motion } from 'motion/react'

interface CoachReply {
  verdict: 'good' | 'caution' | 'warn'
  headline: string
  summary: string
  warning?: string
  alternatives: string[]
  questions: string[]
}

interface ChatTurn {
  id: string
  role: 'user' | 'assistant'
  text: string
  at: number
  reply?: CoachReply
}

const QUICK_CRAVINGS = [
  'Review all the food I ate today and give me advice',
  'I am craving something sweet right now',
  'I want to eat fast food / fried snacks',
  'I am hungry right now, what should I eat?',
  'Suggest a high-protein low-calorie snack',
]

function timeContext(d = new Date()) {
  const h = d.getHours()
  const label = h < 5 ? 'Late night / past midnight'
    : h < 11 ? 'Morning'
    : h < 15 ? 'Midday / Lunch window'
    : h < 18 ? 'Afternoon'
    : h < 22 ? 'Evening / Dinner window'
    : 'Night (near bedtime)'
  return {
    timeStr: d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }),
    period: label,
    hour: h,
  }
}

export function FitnessCoach() {
  const today = dateKey()
  const st = useStore(s => s.settings)
  const days = useStore(s => s.days)
  const d = days[today]

  const visionProvider = st.visionProvider || 'gemini'
  const visionKey = st.visionKey || ''

  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [keyInput, setKeyInput] = useState(visionKey)
  const [provInput, setProvInput] = useState<'gemini' | 'openai'>(visionProvider)
  const [verdictBusy, setVerdictBusy] = useState(false)
  const [verdictErr, setVerdictErr] = useState('')
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  )

  const dailyVerdictEnabled = st.dailyVerdictEnabled !== false
  const dv = d?.dailyVerdict

  const runVerdictNow = async () => {
    setVerdictBusy(true)
    setVerdictErr('')
    try {
      await generateDailyVerdict()
    } catch (e) {
      setVerdictErr(e instanceof Error ? e.message : String(e))
    } finally {
      setVerdictBusy(false)
    }
  }

  const meals = liveMeals(d)
  const eatenKcal = dayCalories(d)
  const calTarget = st.calorieTarget || 2000
  const remainingKcal = calTarget - eatenKcal
  const totalP = meals.reduce((s, m) => s + (m.protein || 0), 0)
  const totalC = meals.reduce((s, m) => s + (m.carbs || 0), 0)
  const totalF = meals.reduce((s, m) => s + (m.fat || 0), 0)

  const lastW = useMemo(() => latestWeight(getState()), [days])
  const curKg = d?.weightKg ?? lastW?.kg ?? 0
  const pTarget = curKg > 0 ? Math.round(curKg * 1.8) : Math.round((calTarget * 0.25) / 4)
  const steps = d?.steps || 0
  const stepsTarget = st.stepsTarget || 10000
  const activeKcal = d?.activeKcal || 0
  const heightCm = st.heightCm || 0
  const bmi = heightCm > 0 && curKg > 0 ? (curKg / ((heightCm / 100) ** 2)).toFixed(1) : 'unknown'

  const tc = timeContext()

  const buildSystemPrompt = () => {
    const nowTc = timeContext()
    const sortedMeals = [...meals].sort((a, b) => a.at - b.at)
    const mealList = sortedMeals.length
      ? sortedMeals.map(m => `- ${new Date(m.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })}: ${m.name} (${m.kcal} kcal, P:${m.protein || 0}g C:${m.carbs || 0}g F:${m.fat || 0}g)`).join('\n')
      : 'None logged yet today.'
    const saved = liveSavedFoods(getState())
    const savedList = saved.length
      ? saved.slice(0, 12).map(sf => `- ${sf.name} (${sf.portion}): ${sf.kcal} kcal, P:${sf.protein}g C:${sf.carbs}g F:${sf.fat}g`).join('\n')
      : 'None saved yet.'

    return `You are a supportive, direct, evidence-based personal Nutrition & Craving Trainer inside Momentum.
The user is talking to you about a food craving, meal they are about to eat, or asking you to review their food intake today.

USER'S LIVE STATE RIGHT NOW:
- Current local time: ${nowTc.timeStr} (${nowTc.period})
- Body: ${curKg ? `${curKg} kg` : 'weight not set'}, ${heightCm ? `${heightCm} cm` : 'height not set'}, BMI: ${bmi}
- Weekly goal: Lose ${st.weeklyLossKg || 0.5} kg/week
- Daily Calorie Budget: ${calTarget} kcal | Eaten so far: ${eatenKcal} kcal | Remaining: ${remainingKcal} kcal
- Macros eaten today: Protein ${totalP}g / ${pTarget}g target | Carbs ${totalC}g | Fat ${totalF}g
- Movement today: ${steps.toLocaleString()} / ${stepsTarget.toLocaleString()} steps | Active Burn: ${activeKcal} kcal
- Meals already eaten today (${sortedMeals.length} entries):
${mealList}
- User's saved meals library:
${savedList}

YOUR JOB:
1. **Audit what they ALREADY ate today** ("Meals already eaten today"):
   - Explicitly reference specific meals they logged today (if any) when giving advice — spot macro gaps (e.g., high carbs/fat so far, low protein so far, or nothing logged yet).
   - Evaluate their remaining calories (${remainingKcal} kcal) AND leave room for any remaining meals/snacks later today (don't tell them a huge meal "fits easily" just because it's midday!).
   - Factor in their protein gap (${Math.max(0, pTarget - totalP)}g left) — be honest when a rice/carb/fried dish is NOT actually high-protein (e.g. biryani protein depends on the actual chicken pieces, not total plate weight).
   - Factor in steps/active burn today and the EXACT TIME OF DAY (${nowTc.timeStr} - ${nowTc.period}).
2. Give **accurate, non-underestimated** calorie & portion guidance for weight loss (Lose ${st.weeklyLossKg || 0.5} kg/week):
   - Never underestimate oily restaurant food (e.g. 400–500g restaurant biryani is often 700–1,000 kcal, NOT 500–700 kcal; for fat loss suggest ~300–350g (~500–700 kcal) and state that restaurant oil/ghee varies considerably).
   - Prioritize lean protein pieces (e.g. chicken breast/leg) + low-calorie volume (cucumber/kachumber salad ~20–40 kcal, small raita ~50–100 kcal).
3. Warn them clearly if it will break their deficit, underestimate oil/calories, leave too little room for dinner/protein, or hurt sleep/fat loss.
4. Suggest 2-3 specific smart alternatives / portion fixes (including Indian & common options when relevant).
5. Ask 2 short, helpful coaching questions to understand their craving (e.g. "Is it homemade or restaurant-made?", "Can you pair 300–350g with salad/raita to keep the deficit safe?").

Return ONLY valid JSON matching this exact schema:
{
  "verdict": "good" | "caution" | "warn",
  "headline": "Short 4-7 word verdict",
  "summary": "2-3 sentences explaining if it fits their current calories, protein, steps, and time of day.",
  "warning": "Clear warning if risky (late night, calorie overflow, low protein), or empty string if fine",
  "alternatives": ["Actionable swap or portion tip 1", "Actionable swap or tip 2"],
  "questions": ["Follow-up question 1?", "Follow-up question 2?"]
}`
  }

  const sendMessage = async (msgText: string, overrideKey?: string, overrideProv?: 'gemini' | 'openai') => {
    const text = msgText.trim()
    const key = (overrideKey ?? visionKey).replace(/\s+/g, '')
    const prov = overrideProv ?? visionProvider
    if (!text || !key || loading) return

    const now = Date.now()
    const userTurn: ChatTurn = { id: `u-${now}`, role: 'user', text, at: now }
    const nextTurns = [...turns, userTurn]
    setTurns(nextTurns)
    setInput('')
    setErr('')
    setLoading(true)

    const apiMessages = nextTurns.map(t => ({
      role: t.role,
      content: t.role === 'assistant' && t.reply ? JSON.stringify(t.reply) : t.text,
    }))

    try {
      const res = await fetch('/api/fitness-coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiKey: key,
          provider: prov,
          systemPrompt: buildSystemPrompt(),
          messages: apiMessages,
        }),
      })
      const data = await res.json().catch(() => ({})) as { text?: string; error?: string }
      if (!res.ok || !data.text) {
        throw new Error(data.error || `Trainer request failed (${res.status})`)
      }
      const cleaned = data.text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim()
      const match = cleaned.match(/\{[\s\S]*\}/)
      if (!match) throw new Error('Trainer returned an unexpected response')
      const parsed = JSON.parse(match[0]) as CoachReply

      const reply: CoachReply = {
        verdict: parsed.verdict === 'good' || parsed.verdict === 'warn' ? parsed.verdict : 'caution',
        headline: String(parsed.headline || 'Coach check-in'),
        summary: String(parsed.summary || ''),
        warning: parsed.warning ? String(parsed.warning) : '',
        alternatives: Array.isArray(parsed.alternatives) ? parsed.alternatives.map(String) : [],
        questions: Array.isArray(parsed.questions) ? parsed.questions.map(String) : [],
      }

      const replyAt = Date.now()
      setTurns(prev => [...prev, { id: `a-${replyAt}`, role: 'assistant', text: reply.summary, at: replyAt, reply }])
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  const verdictStyle = (v: CoachReply['verdict']) => {
    if (v === 'good') return { bg: 'var(--primary-container)', fg: 'var(--on-primary-container)', icon: 'check_circle', label: 'Good to eat' }
    if (v === 'warn') return { bg: 'var(--error-container)', fg: 'var(--on-error-container)', icon: 'warning', label: 'Warning' }
    return { bg: 'var(--tertiary-container)', fg: 'var(--on-tertiary-container)', icon: 'info', label: 'Caution' }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <section className="card" aria-label="10 PM Daily Verdict">
        <div className="card-head" style={{ flexWrap: 'wrap', gap: 8 }}>
          <h2 className="title"><Icon n="nights_stay" fill /> 10:00 PM Daily Verdict</h2>
          <Btn
            size="sm"
            kind="tonal"
            icon="auto_awesome"
            disabled={verdictBusy || !visionKey}
            onClick={() => void runVerdictNow()}
          >
            {verdictBusy ? 'Evaluating…' : dv ? 'Refresh Verdict' : 'Get Verdict Now'}
          </Btn>
        </div>

        <div style={{ marginTop: 8 }}>
          <Switch
            on={dailyVerdictEnabled}
            label="Auto-generate full-day verdict at 10:00 PM daily"
            onChange={v => setSettings({ dailyVerdictEnabled: v })}
          />
          {typeof Notification !== 'undefined' && notifPerm === 'default' && (
            <div style={{ marginTop: 6 }}>
              <Btn
                size="sm"
                kind="outlined"
                icon="notifications"
                onClick={async () => {
                  const p = await Notification.requestPermission()
                  setNotifPerm(p)
                }}
              >
                Enable 10 PM notification
              </Btn>
            </div>
          )}
        </div>

        {verdictErr && <div className="small err" style={{ marginTop: 8 }}>{verdictErr}</div>}

        {dv ? (
          <div className="sync-box" style={{ padding: 12, marginTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="row wrap" style={{ gap: 8, alignItems: 'center' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '3px 9px',
                  borderRadius: 999,
                  background: verdictStyle(dv.verdict).bg,
                  color: verdictStyle(dv.verdict).fg,
                  fontSize: 11,
                  fontWeight: 700,
                }}
              >
                <Icon n={verdictStyle(dv.verdict).icon} style={{ fontSize: 14 }} /> {dv.score}/10
              </span>
              <b style={{ fontSize: 14 }}>{dv.headline}</b>
              <span className="small muted" style={{ marginLeft: 'auto' }}>
                {new Date(dv.generatedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })}
              </span>
            </div>
            <div className="small" style={{ lineHeight: 1.5 }}>{dv.summary}</div>
            {dv.tip && (
              <div className="small" style={{ padding: '7px 10px', borderRadius: 10, background: 'var(--surface-container-high)' }}>
                <b>Tip:</b> {dv.tip}
              </div>
            )}
          </div>
        ) : (
          <p className="small muted" style={{ margin: '8px 0 0' }}>
            {dailyVerdictEnabled
              ? 'Scheduled for 10:00 PM tonight (or tap "Get Verdict Now" anytime to review your full day).'
              : 'Auto-verdict is paused. Turn it on above or tap "Get Verdict Now" manually.'}
          </p>
        )}
      </section>

      <section className="card" aria-label="Craving and Diet Trainer">
      <div className="card-head" style={{ flexWrap: 'wrap', gap: 8 }}>
        <h2 className="title"><Icon n="psychology" fill /> Craving &amp; Diet Trainer</h2>
        <span className="small muted">
          {tc.timeStr} · <b>{remainingKcal.toLocaleString()} kcal</b> left · <b>{Math.max(0, pTarget - totalP)}g</b> protein left
        </span>
      </div>

      {!visionKey ? (
        <div className="sync-box" style={{ padding: 12, marginTop: 8 }}>
          <p className="small muted" style={{ marginTop: 0 }}>
            Connect your free Gemini API key once to chat with your Craving &amp; Diet Trainer (same key as Scan Food).
          </p>
          <Chips
            value={provInput}
            onChange={v => setProvInput(v)}
            options={[{ v: 'gemini' as const, label: 'Gemini (Free)' }, { v: 'openai' as const, label: 'OpenAI' }]}
          />
          <Field label={provInput === 'gemini' ? 'Gemini API Key' : 'OpenAI API Key'}>
            <input
              type="password"
              value={keyInput}
              onChange={e => setKeyInput(e.target.value)}
              placeholder={provInput === 'gemini' ? 'AIzaSy...' : 'sk-...'}
            />
          </Field>
          <Btn
            size="sm"
            icon="check"
            disabled={!keyInput.trim()}
            onClick={() => setSettings({ visionProvider: provInput, visionKey: keyInput.trim() })}
          >
            Save Key
          </Btn>
        </div>
      ) : (
        <>
          <p className="small muted" style={{ margin: '6px 0 8px' }}>
            Craving something or want a diet check-in? Your trainer reviews your <b>{meals.length} logged {meals.length === 1 ? 'meal' : 'meals'} today</b> ({eatenKcal} kcal · P:{totalP}g C:{totalC}g F:{totalF}g), steps, and time of day.
          </p>

          {/* Quick Craving Chips */}
          {turns.length === 0 && (
            <div className="row wrap" style={{ gap: 6, marginBottom: 10 }}>
              {QUICK_CRAVINGS.map(q => (
                <button key={q} type="button" className="chip mini" onClick={() => void sendMessage(q)}>
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Chat History */}
          {turns.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 12 }}>
              {turns.map(t => {
                if (t.role === 'user') {
                  return (
                    <div key={t.id} style={{ alignSelf: 'flex-end', maxWidth: '85%', padding: '8px 12px', borderRadius: 14, background: 'var(--primary)', color: 'var(--on-primary)', fontSize: 13, fontWeight: 500 }}>
                      {t.text}
                    </div>
                  )
                }
                const r = t.reply!
                const vs = verdictStyle(r.verdict)
                return (
                  <motion.div
                    key={t.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={spring}
                    className="sync-box"
                    style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}
                  >
                    <div className="row wrap" style={{ gap: 8 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 9px', borderRadius: 999, background: vs.bg, color: vs.fg, fontSize: 11, fontWeight: 700 }}>
                        <Icon n={vs.icon} style={{ fontSize: 14 }} /> {vs.label}
                      </span>
                      <b style={{ fontSize: 14 }}>{r.headline}</b>
                      <span className="small muted" style={{ marginLeft: 'auto' }}>
                        {new Date(t.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })}
                      </span>
                    </div>

                    <div className="small" style={{ lineHeight: 1.5 }}>{r.summary}</div>

                    {r.warning && (
                      <div style={{ padding: '8px 10px', borderRadius: 10, background: 'var(--error-container)', color: 'var(--on-error-container)', fontSize: 12, fontWeight: 600 }}>
                        <Icon n="warning" style={{ fontSize: 14, verticalAlign: '-2px' }} /> {r.warning}
                      </div>
                    )}

                    {r.alternatives.length > 0 && (
                      <div style={{ fontSize: 12 }}>
                        <div className="muted" style={{ fontWeight: 700, marginBottom: 3 }}>Better options / swaps:</div>
                        <ul style={{ margin: 0, paddingLeft: 16, lineHeight: 1.5 }}>
                          {r.alternatives.map((a, idx) => <li key={idx}>{a}</li>)}
                        </ul>
                      </div>
                    )}

                    {r.questions.length > 0 && (
                      <div style={{ paddingTop: 4 }}>
                        <div className="small muted" style={{ fontWeight: 700, marginBottom: 4 }}>Coach asks:</div>
                        <div className="row wrap" style={{ gap: 6 }}>
                          {r.questions.map((q, idx) => (
                            <button
                              key={idx}
                              type="button"
                              className="chip mini"
                              style={{ textAlign: 'left', whiteSpace: 'normal', height: 'auto', padding: '5px 10px' }}
                              onClick={() => setInput(`Re: "${q}" — `)}
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </motion.div>
                )
              })}
            </div>
          )}

          {loading && (
            <div className="small muted" style={{ marginBottom: 10 }}>
              <span className="spin" style={{ display: 'inline-block', verticalAlign: '-3px', marginRight: 6 }}>
                <Icon n="progress_activity" />
              </span>
              Checking your calories, macros, steps &amp; time of day…
            </div>
          )}

          {err && <p className="small err" style={{ margin: '0 0 8px' }}>{err}</p>}

          {/* Input Bar */}
          <form
            onSubmit={e => { e.preventDefault(); void sendMessage(input) }}
            className="row"
            style={{ gap: 8 }}
          >
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="e.g. I'm craving Maggi / ice cream / 2 samosas..."
              style={{ flex: 1, minWidth: 0, padding: '8px 12px', borderRadius: 12, background: 'var(--surface-container-highest)', border: '1px solid var(--outline-variant)', color: 'inherit', fontSize: 13 }}
            />
            <Btn type="submit" size="sm" icon="send" disabled={!input.trim() || loading}>Ask</Btn>
            {turns.length > 0 && (
              <Btn type="button" size="sm" kind="text" onClick={() => setTurns([])}>Clear</Btn>
            )}
          </form>
        </>
      )}
      </section>
    </div>
  )
}
