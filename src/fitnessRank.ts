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

  for (const k of keys) {
    const res = evalDay(s.days[k], calTarget, stepsTarget, pTarget)
    totalXp += res.xp
    if (res.active) activeSet.add(k)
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
  }
}
