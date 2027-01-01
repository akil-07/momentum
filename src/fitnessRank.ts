import { addDays, dateKey, dayCalories, latestWeight, liveMeals, xpFor, type Day, type State } from './store'

const FITNESS_RANKS = [
  'Rookie',
  'Starter',
  'Mover',
  'Consistent',
  'Dedicated',
  'Disciplined',
  'Athlete',
  'Iron Will',
  'Champion',
  'Legend',
]

export interface DailyQuestStatus {
  id: string
  label: string
  xp: number
  done: boolean
}

export interface FitnessBadge {
  id: string
  title: string
  desc: string
  icon: string
  color: string
  ring: string
  earned: boolean
}

export interface FitnessProgress {
  xp: number
  lvl: number
  into: number
  need: number
  title: string
  streak: number
  bestStreak: number
  todayXp: number
  todayQuests: DailyQuestStatus[]
  badges: FitnessBadge[]
}

function evalDay(
  d: Day | undefined,
  calTarget: number,
  stepsTarget: number,
  pTarget: number
): { xp: number; active: boolean; quests: DailyQuestStatus[] } {
  const meals = liveMeals(d)
  const kcal = dayCalories(d)
  const proteinG = meals.reduce((s, m) => s + (m.protein || 0), 0)
  const steps = d?.steps || 0
  const activeKcal = d?.activeKcal || 0

  const trackedFood = kcal > 0
  const inBudget = kcal > 0 && kcal <= Math.round(calTarget * 1.05)
  const hitProtein = proteinG >= Math.round(pTarget * 0.85)
  const hitSteps = steps >= stepsTarget
  const halfSteps = steps >= Math.round(stepsTarget * 0.5)
  const hitBurn = activeKcal >= 200
  const loggedWeight = (d?.weightKg || 0) > 0

  const quests: DailyQuestStatus[] = [
    { id: 'food', label: 'Log meals', xp: 30, done: trackedFood },
    { id: 'budget', label: 'Stay in calorie target', xp: 40, done: inBudget },
    { id: 'protein', label: 'Hit 85%+ protein', xp: 40, done: hitProtein },
    { id: 'steps', label: 'Hit steps goal', xp: 40, done: hitSteps },
    { id: 'burn', label: 'Burn 200+ active kcal', xp: 25, done: hitBurn },
    { id: 'weight', label: 'Log weight', xp: 15, done: loggedWeight },
  ]

  let xp = quests.reduce((s, q) => s + (q.done ? q.xp : 0), 0)
  if (!hitSteps && halfSteps) xp += 20

  const active = trackedFood || halfSteps || hitBurn || loggedWeight
  return { xp, active, quests }
}

export function computeFitnessProgress(s: State): FitnessProgress {
  const today = dateKey()
  const calTarget = s.settings.calorieTarget || 2000
  const stepsTarget = s.settings.stepsTarget || 10000
  const lastW = latestWeight(s)
  const curKg = s.days[today]?.weightKg ?? lastW?.kg ?? 0
  const pTarget = curKg > 0 ? Math.round(curKg * 1.8) : Math.round((calTarget * 0.25) / 4)

  const keys = Object.keys(s.days).sort()
  let totalXp = 0
  const activeSet = new Set<string>()
  let todayXp = 0
  let todayQuests: DailyQuestStatus[] = []
  let maxSteps = 0
  let maxBurn = 0
  let anyMeal = false
  let anyProteinHit = false
  let anyPerfect = false

  for (const k of keys) {
    const day = s.days[k]
    const res = evalDay(day, calTarget, stepsTarget, pTarget)
    totalXp += res.xp
    if (res.active) activeSet.add(k)
    if ((day?.steps || 0) > maxSteps) maxSteps = day.steps || 0
    if ((day?.activeKcal || 0) > maxBurn) maxBurn = day.activeKcal || 0
    if (res.quests.find(q => q.id === 'food')?.done) anyMeal = true
    if (res.quests.find(q => q.id === 'protein')?.done) anyProteinHit = true
    if (res.quests.every(q => q.done)) anyPerfect = true
    if (k === today) {
      todayXp = res.xp
      todayQuests = res.quests
    }
  }

  if (!todayQuests.length) {
    const res = evalDay(undefined, calTarget, stepsTarget, pTarget)
    todayQuests = res.quests
  }

  // Current streak (includes today if active, otherwise keeps yesterday's streak alive until midnight)
  let streak = 0
  let cursor = activeSet.has(today) ? today : addDays(today, -1)
  while (activeSet.has(cursor)) {
    streak++
    cursor = addDays(cursor, -1)
  }

  // Best streak across all logged days
  let bestStreak = streak
  let run = 0
  let prev = ''
  for (const k of [...activeSet].sort()) {
    if (prev && addDays(prev, 1) === k) run++
    else run = 1
    if (run > bestStreak) bestStreak = run
    prev = k
  }

  let lvl = 1
  let rest = totalXp
  while (rest >= xpFor(lvl)) {
    rest -= xpFor(lvl)
    lvl++
  }
  const need = xpFor(lvl)
  const rankIdx = Math.min(FITNESS_RANKS.length - 1, Math.floor((lvl - 1) / 3))

  const badges: FitnessBadge[] = [
    { id: 'first', title: 'First Step', desc: 'Log your first meal', icon: 'restaurant', color: 'linear-gradient(145deg, #34D399, #059669)', ring: '#A7F3D0', earned: anyMeal },
    { id: 'streak7', title: '7-Day Flame', desc: 'Reach a 7-day streak', icon: 'local_fire_department', color: 'linear-gradient(145deg, #FB923C, #EA580C)', ring: '#FED7AA', earned: bestStreak >= 7 },
    { id: 'streak14', title: '2-Week Streak', desc: 'Reach a 14-day streak', icon: 'whatshot', color: 'linear-gradient(145deg, #F43F5E, #BE123C)', ring: '#FECDD3', earned: bestStreak >= 14 },
    { id: 'streak30', title: 'Monthly Iron', desc: 'Reach a 30-day streak', icon: 'workspace_premium', color: 'linear-gradient(145deg, #FBBF24, #D97706)', ring: '#FDE68A', earned: bestStreak >= 30 },
    { id: 'steps10k', title: '10K Club', desc: 'Walk 10,000+ steps in a day', icon: 'directions_walk', color: 'linear-gradient(145deg, #38BDF8, #0284C7)', ring: '#BAE6FD', earned: maxSteps >= 10000 },
    { id: 'burn400', title: 'Ring Closer', desc: 'Burn 400+ active kcal in a day', icon: 'bolt', color: 'linear-gradient(145deg, #FA114F, #C80D3E)', ring: '#FDA4AF', earned: maxBurn >= 400 },
    { id: 'protein', title: 'Protein Pro', desc: 'Hit 85%+ protein goal', icon: 'egg_alt', color: 'linear-gradient(145deg, #A3E635, #4D7C0F)', ring: '#D9F99D', earned: anyProteinHit },
    { id: 'perfect', title: 'Perfect Day', desc: 'Complete all 6 XP quests in a day', icon: 'verified', color: 'linear-gradient(145deg, #C084FC, #7E22CE)', ring: '#E9D5FF', earned: anyPerfect },
  ]

  return {
    xp: totalXp,
    lvl,
    into: rest,
    need,
    title: FITNESS_RANKS[rankIdx],
    streak,
    bestStreak,
    todayXp,
    todayQuests,
    badges,
  }
}
