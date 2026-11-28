import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { dateKey, dayCalories, getState, latestWeight, setSettings, setWeight, toast, useStore } from '../store'
import { Btn, Chips, Field, IconBtn, spring } from './common'
import { Icon } from './fx'

function AppleFitnessRings({
  outerPct,
  innerPct,
  outerColor = '#FA114F',
  innerColor = '#92E82A',
  size = 160,
}: {
  outerPct: number
  innerPct: number
  outerColor?: string
  innerColor?: string
  size?: number
}) {
  const c = size / 2
  const stroke = 15
  const gap = 4
  const r1 = c - stroke / 2 - 4
  const r2 = r1 - stroke - gap
  const c1 = 2 * Math.PI * r1
  const c2 = 2 * Math.PI * r2
  const p1 = Math.max(0.015, Math.min(1, outerPct))
  const p2 = Math.max(0.015, Math.min(1, innerPct))

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)', display: 'block' }}>
      {/* Outer Ring Track & Fill (Burn / Move) */}
      <circle cx={c} cy={c} r={r1} fill="none" stroke={outerColor} strokeOpacity={0.18} strokeWidth={stroke} />
      <circle
        cx={c}
        cy={c}
        r={r1}
        fill="none"
        stroke={outerColor}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c1}
        strokeDashoffset={c1 * (1 - p1)}
        style={{ transition: 'stroke-dashoffset 0.7s cubic-bezier(0.22, 1, 0.36, 1)', filter: `drop-shadow(0 0 6px ${outerColor}55)` }}
      />
      {/* Inner Ring Track & Fill (Calorie Budget / Deficit) */}
      <circle cx={c} cy={c} r={r2} fill="none" stroke={innerColor} strokeOpacity={0.18} strokeWidth={stroke} />
      <circle
        cx={c}
        cy={c}
        r={r2}
        fill="none"
        stroke={innerColor}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c2}
        strokeDashoffset={c2 * (1 - p2)}
        style={{ transition: 'stroke-dashoffset 0.7s cubic-bezier(0.22, 1, 0.36, 1)', filter: `drop-shadow(0 0 6px ${innerColor}55)` }}
      />
    </svg>
  )
}

const ACTIVITY_MULT = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
} as const

export function BodyMetrics() {
  const today = dateKey()
  const st = useStore(s => s.settings)
  const days = useStore(s => s.days)
  const todayDay = days[today]
  const todayWeight = todayDay?.weightKg
  const activeKcal = todayDay?.activeKcal || 0
  const eatenKcal = dayCalories(todayDay)
  const lastW = useMemo(() => latestWeight(getState()), [days])

  const heightCm = st.heightCm || 0
  const age = st.age || 22
  const sex = st.sex || 'male'
  const activity = st.activityLevel || 'light'
  const goalKg = st.goalWeightKg
  const weeklyLoss = st.weeklyLossKg || 0.5

  const currentKg = todayWeight ?? lastW?.kg ?? 0

  const [weightInput, setWeightInput] = useState(currentKg ? String(currentKg) : '')
  const [editProfile, setEditProfile] = useState(!heightCm)
  const [hInput, setHInput] = useState(heightCm ? String(heightCm) : '')
  const [ageInput, setAgeInput] = useState(String(age))
  const [sexInput, setSexInput] = useState<'male' | 'female'>(sex)
  const [actInput, setActInput] = useState<'sedentary' | 'light' | 'moderate' | 'active'>(activity)
  const [goalInput, setGoalInput] = useState(goalKg ? String(goalKg) : '')

  const handleLogWeight = (e?: React.FormEvent) => {
    e?.preventDefault()
    const val = Number(weightInput)
    if (!val || val < 20 || val > 350) return
    setWeight(val, today)
  }

  const handleSaveProfile = (e?: React.FormEvent) => {
    e?.preventDefault()
    const h = Number(hInput)
    if (!h || h < 100 || h > 250) {
      toast('Please enter a valid height in cm (100–250)', 'error')
      return
    }
    const a = Math.max(12, Math.min(100, Number(ageInput) || 22))
    const g = Number(goalInput)
    setSettings({
      heightCm: Math.round(h),
      age: Math.round(a),
      sex: sexInput,
      activityLevel: actInput,
      goalWeightKg: g >= 20 && g <= 350 ? Math.round(g * 10) / 10 : undefined,
    })
    setEditProfile(false)
    toast('Body profile saved', 'check')
  }

  // Calculations
  const hM = heightCm / 100
  const bmi = heightCm > 0 && currentKg > 0 ? currentKg / (hM * hM) : 0
  const minHealthy = heightCm > 0 ? 18.5 * hM * hM : 0
  const maxHealthy = heightCm > 0 ? 24.9 * hM * hM : 0
  const idealKg = heightCm > 0 ? 22.0 * hM * hM : 0

  let bmiLabel = ''
  let bmiTone = 'var(--primary)'
  if (bmi > 0) {
    if (bmi < 18.5) { bmiLabel = 'Underweight'; bmiTone = 'var(--tertiary)' }
    else if (bmi < 25) { bmiLabel = 'Healthy'; bmiTone = 'var(--primary)' }
    else if (bmi < 30) { bmiLabel = 'Overweight'; bmiTone = 'var(--tertiary)' }
    else { bmiLabel = 'Obese'; bmiTone = 'var(--error)' }
  }

  // How much to lose or gain
  const targetRefKg = goalKg || (bmi >= 25 ? maxHealthy : bmi < 18.5 ? minHealthy : idealKg)
  const diffKg = currentKg > 0 && targetRefKg > 0 ? Math.round((currentKg - targetRefKg) * 10) / 10 : 0
  const healthyDiffKg = currentKg > 0 && maxHealthy > 0 ? Math.round((currentKg - maxHealthy) * 10) / 10 : 0

  // Mifflin-St Jeor BMR & TDEE
  const bmr = heightCm > 0 && currentKg > 0
    ? 10 * currentKg + 6.25 * heightCm - 5 * age + (sex === 'male' ? 5 : -161)
    : 0
  const maintenance = bmr > 0 ? Math.round(bmr * ACTIVITY_MULT[activity]) : 0
  const floorKcal = sex === 'male' ? 1500 : 1200

  // 1 kg body fat ≈ 7,700 kcal -> 1,100 kcal/day per 1 kg/week
  const dailyDeficit = Math.round(weeklyLoss * 1100)
  const isLosing = diffKg > 0.2 || bmi >= 25
  const isGaining = !isLosing && (diffKg < -0.2 || bmi < 18.5)

  // Calories burned per 1,000 steps scales with body weight (~0.57 kcal/kg per 1,000 steps)
  const kcalPer1kSteps = currentKg > 0 ? Math.round(currentKg * 0.57) : 45
  const baseSteps = activity === 'sedentary' ? 4000 : activity === 'light' ? 6000 : activity === 'moderate' ? 8000 : 10000

  let recKcal = maintenance
  let foodCut = 0
  let burnExtra = 0
  let recSteps = baseSteps
  let recMode = 'Maintenance'

  if (maintenance > 0) {
    if (isLosing) {
      // Split ~70% from food, ~30% from extra walking/exercise (respecting safe calorie floor)
      const idealFoodCut = Math.round(dailyDeficit * 0.7)
      recKcal = Math.max(floorKcal, maintenance - idealFoodCut)
      foodCut = Math.max(0, maintenance - recKcal)
      burnExtra = Math.max(0, dailyDeficit - foodCut)
      const extraSteps = Math.round((burnExtra / kcalPer1kSteps) * 1000 / 500) * 500
      recSteps = Math.min(20000, baseSteps + extraSteps)
      recMode = `Lose ${weeklyLoss} kg/wk (−${dailyDeficit} kcal/day total deficit)`
    } else if (isGaining) {
      recKcal = maintenance + 300
      recMode = 'Healthy gain (+300 kcal/day)'
    }
  }

  const kgToLose = goalKg ? Math.max(0, diffKg) : Math.max(0, healthyDiffKg)
  const weeksToGoal = isLosing && kgToLose > 0 ? Math.max(1, Math.ceil(kgToLose / weeklyLoss)) : 0

  return (
    <section className="card" aria-label="Body profile, daily weight, and BMI">
      <div className="card-head">
        <h2 className="title"><Icon n="monitor_weight" fill /> Weight, BMI &amp; Goal</h2>
        <IconBtn
          icon={editProfile ? 'close' : 'tune'}
          title="Edit height & body profile"
          onClick={() => {
            setHInput(heightCm ? String(heightCm) : '')
            setAgeInput(String(age))
            setSexInput(sex)
            setActInput(activity)
            setGoalInput(goalKg ? String(goalKg) : '')
            setEditProfile(v => !v)
          }}
        />
      </div>

      {/* Daily Weight Logger */}
      <form onSubmit={handleLogWeight} className="row wrap" style={{ gap: 8, marginTop: 8 }}>
        <div className="grow" style={{ minWidth: 140 }}>
          <input
            type="number"
            step="0.1"
            min={20}
            max={350}
            value={weightInput}
            onChange={e => setWeightInput(e.target.value)}
            placeholder="Today's weight (kg)"
            style={{ width: '100%', padding: '8px 12px', borderRadius: 10, background: 'var(--surface-container-highest)', border: '1px solid var(--outline-variant)', color: 'inherit', fontWeight: 600 }}
          />
        </div>
        <Btn type="submit" size="sm" icon="check" disabled={!weightInput || Number(weightInput) < 20}>
          {todayWeight ? 'Update Weight' : 'Log Today'}
        </Btn>
      </form>
      <div className="small muted" style={{ marginTop: 6 }}>
        {todayWeight
          ? <>Logged today: <b>{todayWeight} kg</b></>
          : lastW
            ? <>Last logged: <b>{lastW.kg} kg</b> ({lastW.date}) · log today&apos;s weight above</>
            : 'Enter your current weight in kg to track daily progress'}
      </div>

      {/* Height & Body Profile Form */}
      <AnimatePresence>
        {editProfile && (
          <motion.form
            onSubmit={handleSaveProfile}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={spring}
            style={{ overflow: 'hidden', marginTop: 12 }}
          >
            <div className="form sync-box" style={{ padding: 12, gap: 10 }}>
              <div className="row two" style={{ gap: 8 }}>
                <Field label="Height (cm)">
                  <input type="number" min={100} max={250} required value={hInput} onChange={e => setHInput(e.target.value)} placeholder="e.g. 175" />
                </Field>
                <Field label="Age">
                  <input type="number" min={12} max={100} value={ageInput} onChange={e => setAgeInput(e.target.value)} placeholder="22" />
                </Field>
              </div>
              <div className="row two" style={{ gap: 8 }}>
                <Field label="Goal weight (kg, opt)">
                  <input type="number" step="0.1" min={20} max={350} value={goalInput} onChange={e => setGoalInput(e.target.value)} placeholder="Auto from BMI" />
                </Field>
                <div>
                  <div className="field-label" style={{ marginTop: 0 }}>Sex</div>
                  <Chips value={sexInput} onChange={v => setSexInput(v)} options={[{ v: 'male' as const, label: 'Male' }, { v: 'female' as const, label: 'Female' }]} />
                </div>
              </div>
              <div>
                <div className="field-label" style={{ marginTop: 0 }}>Activity level</div>
                <Chips
                  value={actInput}
                  onChange={v => setActInput(v)}
                  options={[
                    { v: 'sedentary' as const, label: 'Sedentary (×1.2)' },
                    { v: 'light' as const, label: 'Light · 1–3d/wk (×1.38)' },
                    { v: 'moderate' as const, label: 'Moderate · 3–5d/wk (×1.55)' },
                    { v: 'active' as const, label: 'Very Active · daily (×1.73)' },
                  ]}
                />
              </div>
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <Btn type="submit" size="sm" icon="check">Save Profile</Btn>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* BMI, Weight Loss Target & Calorie Recommendation */}
      {bmi > 0 && (
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="grid-2" style={{ gap: 10 }}>
            <div className="sync-box" style={{ padding: 12 }}>
              <div className="overline">YOUR BMI</div>
              <div className="headline" style={{ color: bmiTone, marginTop: 2 }}>
                {bmi.toFixed(1)} <span className="small" style={{ fontWeight: 700 }}>· {bmiLabel}</span>
              </div>
              <div className="small muted" style={{ marginTop: 4 }}>
                Healthy range: <b>{minHealthy.toFixed(1)} – {maxHealthy.toFixed(1)} kg</b> ({heightCm} cm)
              </div>
            </div>

            <div className="sync-box" style={{ padding: 12 }}>
              <div className="overline">WEIGHT TARGET</div>
              {goalKg ? (
                <>
                  <div className="headline" style={{ marginTop: 2 }}>
                    {diffKg > 0.2 ? `Lose ${diffKg} kg` : diffKg < -0.2 ? `Gain ${Math.abs(diffKg)} kg` : 'At Goal!'}
                  </div>
                  <div className="small muted" style={{ marginTop: 4 }}>
                    Target: <b>{goalKg} kg</b> {healthyDiffKg > 0 && !goalKg ? '' : `(Healthy max: ${maxHealthy.toFixed(1)} kg)`}
                  </div>
                </>
              ) : bmi >= 25 ? (
                <>
                  <div className="headline" style={{ color: bmiTone, marginTop: 2 }}>
                    Lose {healthyDiffKg} kg
                  </div>
                  <div className="small muted" style={{ marginTop: 4 }}>
                    To reach healthy BMI 24.9 (Ideal: {idealKg.toFixed(1)} kg)
                  </div>
                </>
              ) : bmi < 18.5 ? (
                <>
                  <div className="headline" style={{ color: bmiTone, marginTop: 2 }}>
                    Gain {Math.abs(Math.round((currentKg - minHealthy) * 10) / 10)} kg
                  </div>
                  <div className="small muted" style={{ marginTop: 4 }}>
                    To reach healthy BMI 18.5
                  </div>
                </>
              ) : (
                <>
                  <div className="headline" style={{ color: 'var(--primary)', marginTop: 2 }}>
                    Healthy Range
                  </div>
                  <div className="small muted" style={{ marginTop: 4 }}>
                    Ideal midpoint: {idealKg.toFixed(1)} kg
                  </div>
                </>
              )}
            </div>
          </div>

          {isLosing && (() => {
            const burnGoal = Math.max(1, burnExtra)
            const burnPct = Math.min(1, activeKcal / burnGoal)
            const burnHit = activeKcal >= burnExtra
            const burnLeft = Math.max(0, burnExtra - activeKcal)

            const foodPct = recKcal > 0 ? Math.min(1, eatenKcal / recKcal) : 0
            const foodOver = eatenKcal > recKcal
            const foodLeft = Math.max(0, recKcal - eatenKcal)
            const innerCol = foodOver ? '#FF453A' : '#92E82A'

            return (
              <div className="sync-box" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', width: 160, height: 160, flexShrink: 0, margin: '0 auto' }}>
                  <AppleFitnessRings
                    outerPct={burnPct}
                    innerPct={foodPct}
                    outerColor="#FA114F"
                    innerColor={innerCol}
                    size={160}
                  />
                  <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', pointerEvents: 'none' }}>
                    <div style={{ fontSize: 16, fontWeight: 800, lineHeight: 1.1 }}>−{dailyDeficit.toLocaleString()}</div>
                    <div style={{ fontSize: 10, fontWeight: 600, opacity: 0.75 }}>kcal deficit</div>
                  </div>
                </div>

                <div className="grow" style={{ minWidth: 200 }}>
                  <div className="overline">DAILY ACTIVITY &amp; DEFICIT RINGS</div>
                  <div className="title" style={{ marginTop: 2 }}>
                    Lose {dailyDeficit.toLocaleString()} kcal / day
                  </div>
                  <div className="small muted" style={{ marginTop: 3, marginBottom: 10 }}>
                    BMI <b>{bmi.toFixed(1)}</b> ({bmiLabel}) · Pace: <b>{weeklyLoss} kg/wk</b>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
                    <div className="row" style={{ gap: 8 }}>
                      <span style={{ width: 10, height: 10, borderRadius: 99, background: '#FA114F', flexShrink: 0, boxShadow: '0 0 6px #FA114F88' }} />
                      <div className="grow">
                        <b>Burn Ring:</b> {activeKcal.toLocaleString()} / {burnExtra.toLocaleString()} kcal{' '}
                        <span className="small muted">({burnHit ? 'Goal hit!' : `${burnLeft} kcal left`})</span>
                      </div>
                    </div>
                    <div className="row" style={{ gap: 8 }}>
                      <span style={{ width: 10, height: 10, borderRadius: 99, background: innerCol, flexShrink: 0, boxShadow: `0 0 6px ${innerCol}88` }} />
                      <div className="grow">
                        <b>Calorie Budget:</b> {eatenKcal.toLocaleString()} / {recKcal.toLocaleString()} kcal{' '}
                        <span className="small muted">({foodOver ? `${(eatenKcal - recKcal).toLocaleString()} over` : `${foodLeft.toLocaleString()} left`})</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )
          })()}

          {isLosing && (
            <div className="sync-box" style={{ padding: 12 }}>
              <div className="row wrap" style={{ justifyContent: 'space-between', gap: 6, marginBottom: 8 }}>
                <div className="field-label" style={{ margin: 0 }}>Weekly loss pace</div>
                {weeksToGoal > 0 && (
                  <span className="small muted">~<b>{weeksToGoal} weeks</b> to lose {kgToLose} kg</span>
                )}
              </div>
              <Chips
                value={weeklyLoss}
                onChange={v => setSettings({ weeklyLossKg: v })}
                options={[
                  { v: 0.25, label: '0.25 kg/wk' },
                  { v: 0.5, label: '0.5 kg/wk' },
                  { v: 0.75, label: '0.75 kg/wk' },
                  { v: 1.0, label: '1.0 kg/wk' },
                ]}
              />
              <div className="grid-2" style={{ gap: 8, marginTop: 10 }}>
                <div style={{ padding: '8px 10px', borderRadius: 10, background: 'var(--surface)' }}>
                  <div className="small muted">Daily deficit needed</div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>−{dailyDeficit.toLocaleString()} kcal/day</div>
                  <div className="small muted" style={{ fontSize: 11 }}>Food: −{foodCut} · Burn: −{burnExtra}</div>
                </div>
                <div style={{ padding: '8px 10px', borderRadius: 10, background: 'var(--surface)' }}>
                  <div className="small muted">Extra burn &amp; steps</div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{burnExtra} kcal · {recSteps.toLocaleString()} steps</div>
                  <div className="small muted" style={{ fontSize: 11 }}>~{kcalPer1kSteps} kcal per 1,000 steps</div>
                </div>
              </div>
            </div>
          )}

          <div className="sync-box" style={{ padding: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div className="overline">RECOMMENDED DAILY PLAN</div>
              <div className="headline" style={{ marginTop: 2 }}>
                Eat {recKcal.toLocaleString()} kcal{isLosing ? ` · Walk ${recSteps.toLocaleString()} steps` : ''}
              </div>
              <div className="small muted">
                {recMode} · Maintenance: {maintenance.toLocaleString()} kcal ({activity} ×{ACTIVITY_MULT[activity]})
              </div>
            </div>
            {(st.calorieTarget !== recKcal || (isLosing && st.stepsTarget !== recSteps)) && (
              <Btn
                size="sm"
                kind="tonal"
                icon="auto_awesome"
                onClick={() => {
                  setSettings({ calorieTarget: recKcal, ...(isLosing ? { stepsTarget: recSteps } : {}) })
                  toast(
                    isLosing
                      ? `Targets set: ${recKcal.toLocaleString()} kcal & ${recSteps.toLocaleString()} steps`
                      : `Daily calorie target set to ${recKcal.toLocaleString()} kcal`,
                    'check'
                  )
                }}
              >
                {isLosing ? 'Apply Both Targets' : `Use ${recKcal.toLocaleString()} kcal`}
              </Btn>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
