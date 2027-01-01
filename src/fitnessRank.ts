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
  count: number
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
  let foodDays = 0
  let steps5kDays = 0
  let steps10kDays = 0
  let steps15kDays = 0
  let steps20kDays = 0
  let totalSteps = 0
  let burn250Days = 0
  let burn400Days = 0
  let burn600Days = 0
  let proteinDays = 0
  let budgetDays = 0
  let weightDays = 0
  let perfectDays = 0

  for (const k of keys) {
    const day = s.days[k]
    const res = evalDay(day, calTarget, stepsTarget, pTarget)
    totalXp += res.xp
    if (res.active) activeSet.add(k)
    const stp = day?.steps || 0
    totalSteps += stp
    if (stp >= 5000) steps5kDays++
    if (stp >= 10000) steps10kDays++
    if (stp >= 15000) steps15kDays++
    if (stp >= 20000) steps20kDays++
    const burn = day?.activeKcal || 0
    if (burn >= 250) burn250Days++
    if (burn >= 400) burn400Days++
    if (burn >= 600) burn600Days++
    if (res.quests.find(q => q.id === 'food')?.done) foodDays++
    if (res.quests.find(q => q.id === 'budget')?.done) budgetDays++
    if (res.quests.find(q => q.id === 'protein')?.done) proteinDays++
    if (res.quests.find(q => q.id === 'weight')?.done) weightDays++
    if (res.quests.every(q => q.done)) perfectDays++
    if (k === today) {
      todayXp = res.xp
      todayQuests = res.quests
    }
  }
  const savedCount = Object.values(s.savedFoods || {}).filter(f => !f.del).length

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

  // Best streak & all streak runs across logged days
  let bestStreak = streak
  let run = 0
  let prev = ''
  const streakRuns: number[] = []
  for (const k of [...activeSet].sort()) {
    if (prev && addDays(prev, 1) === k) run++
    else {
      if (run > 0) streakRuns.push(run)
      run = 1
    }
    if (run > bestStreak) bestStreak = run
    prev = k
  }
  if (run > 0) streakRuns.push(run)
  const countStreaks = (n: number) => streakRuns.reduce((sum, r) => sum + Math.floor(r / n), 0)

  let lvl = 1
  let rest = totalXp
  while (rest >= xpFor(lvl)) {
    rest -= xpFor(lvl)
    lvl++
  }
  const need = xpFor(lvl)
  const rankIdx = Math.min(FITNESS_RANKS.length - 1, Math.floor((lvl - 1) / 3))

  const badges: FitnessBadge[] = [
    // Streaks
    { id: 'first', title: 'Meal Logger', desc: 'Days with meals logged', icon: 'restaurant', color: 'linear-gradient(145deg, #34D399, #059669)', ring: '#A7F3D0', earned: foodDays >= 1, count: foodDays },
    { id: 'streak3', title: '3-Day Spark', desc: 'Completed 3-day streaks', icon: 'bolt', color: 'linear-gradient(145deg, #FDE047, #CA8A04)', ring: '#FEF08A', earned: bestStreak >= 3, count: countStreaks(3) },
    { id: 'streak7', title: '7-Day Flame', desc: 'Completed 7-day streaks', icon: 'local_fire_department', color: 'linear-gradient(145deg, #FB923C, #EA580C)', ring: '#FED7AA', earned: bestStreak >= 7, count: countStreaks(7) },
    { id: 'streak14', title: '2-Week Streak', desc: 'Completed 14-day streaks', icon: 'whatshot', color: 'linear-gradient(145deg, #F43F5E, #BE123C)', ring: '#FECDD3', earned: bestStreak >= 14, count: countStreaks(14) },
    { id: 'streak30', title: 'Monthly Iron', desc: 'Completed 30-day streaks', icon: 'workspace_premium', color: 'linear-gradient(145deg, #FBBF24, #D97706)', ring: '#FDE68A', earned: bestStreak >= 30, count: countStreaks(30) },
    { id: 'streak60', title: '60-Day Titan', desc: 'Completed 60-day streaks', icon: 'diamond', color: 'linear-gradient(145deg, #F472B6, #9333EA)', ring: '#F5D0FE', earned: bestStreak >= 60, count: countStreaks(60) },
    // Steps & Distance
    { id: 'steps5k', title: '5K Mover', desc: 'Days with 5,000+ steps', icon: 'footprint', color: 'linear-gradient(145deg, #2DD4BF, #0D9488)', ring: '#99F6E4', earned: steps5kDays >= 1, count: steps5kDays },
    { id: 'steps10k', title: '10K Club', desc: 'Days with 10,000+ steps', icon: 'directions_walk', color: 'linear-gradient(145deg, #38BDF8, #0284C7)', ring: '#BAE6FD', earned: steps10kDays >= 1, count: steps10kDays },
    { id: 'steps15k', title: '15K Strider', desc: 'Days with 15,000+ steps', icon: 'directions_run', color: 'linear-gradient(145deg, #60A5FA, #2563EB)', ring: '#BFDBFE', earned: steps15kDays >= 1, count: steps15kDays },
    { id: 'steps20k', title: '20K Ultra', desc: 'Days with 20,000+ steps', icon: 'sprint', color: 'linear-gradient(145deg, #818CF8, #4F46E5)', ring: '#C7D2FE', earned: steps20kDays >= 1, count: steps20kDays },
    { id: 'steps100k', title: '100K Total', desc: '100,000+ lifetime step milestones', icon: 'route', color: 'linear-gradient(145deg, #22D3EE, #0891B2)', ring: '#A5F3FC', earned: totalSteps >= 100000, count: Math.floor(totalSteps / 100000) },
    { id: 'steps500k', title: '500K Legend', desc: '500,000+ lifetime step milestones', icon: 'public', color: 'linear-gradient(145deg, #A78BFA, #6D28D9)', ring: '#DDD6FE', earned: totalSteps >= 500000, count: Math.floor(totalSteps / 500000) },
    // Active Burn
    { id: 'burn250', title: 'Burner 250', desc: 'Days burning 250+ active kcal', icon: 'flame', color: 'linear-gradient(145deg, #FB7185, #E11D48)', ring: '#FFE4E6', earned: burn250Days >= 1, count: burn250Days },
    { id: 'burn400', title: 'Ring Closer', desc: 'Days burning 400+ active kcal', icon: 'favorite', color: 'linear-gradient(145deg, #FA114F, #C80D3E)', ring: '#FDA4AF', earned: burn400Days >= 1, count: burn400Days },
    { id: 'burn600', title: 'Inferno 600', desc: 'Days burning 600+ active kcal', icon: 'flash_on', color: 'linear-gradient(145deg, #FF5E3A, #D90429)', ring: '#FFD6CC', earned: burn600Days >= 1, count: burn600Days },
    // Nutrition & Habits
    { id: 'protein', title: 'Protein Pro', desc: 'Days hitting 85%+ protein goal', icon: 'egg_alt', color: 'linear-gradient(145deg, #A3E635, #4D7C0F)', ring: '#D9F99D', earned: proteinDays >= 1, count: proteinDays },
    { id: 'protein5', title: 'Protein 5×', desc: '5-day protein goal milestones', icon: 'fitness_center', color: 'linear-gradient(145deg, #4ADE80, #15803D)', ring: '#BBF7D0', earned: proteinDays >= 5, count: Math.floor(proteinDays / 5) },
    { id: 'budget10', title: 'Deficit Pro', desc: 'Days staying on calorie target', icon: 'target', color: 'linear-gradient(145deg, #34D399, #047857)', ring: '#A7F3D0', earned: budgetDays >= 1, count: budgetDays },
    { id: 'scale5', title: 'Scale Tracker', desc: 'Body weight logs recorded', icon: 'monitor_weight', color: 'linear-gradient(145deg, #94A3B8, #475569)', ring: '#E2E8F0', earned: weightDays >= 1, count: weightDays },
    { id: 'labels3', title: 'Label Pro', desc: 'Saved meals & labels', icon: 'bookmark_added', color: 'linear-gradient(145deg, #FBBF24, #B45309)', ring: '#FEF3C7', earned: savedCount >= 1, count: savedCount },
    // Mastery & Levels
    { id: 'perfect', title: 'Perfect Day', desc: 'Days completing all 6 XP quests', icon: 'verified', color: 'linear-gradient(145deg, #C084FC, #7E22CE)', ring: '#E9D5FF', earned: perfectDays >= 1, count: perfectDays },
    { id: 'lvl5', title: 'Rising Star', desc: 'Reach Fitness Level 5', icon: 'star', color: 'linear-gradient(145deg, #22D3EE, #2563EB)', ring: '#BAE6FD', earned: lvl >= 5, count: lvl >= 5 ? 1 : 0 },
    { id: 'lvl10', title: 'Double Digits', desc: 'Reach Fitness Level 10', icon: 'military_tech', color: 'linear-gradient(145deg, #E879F9, #9333EA)', ring: '#F5D0FE', earned: lvl >= 10, count: lvl >= 10 ? 1 : 0 },
    { id: 'lvl20', title: 'Hall of Fame', desc: 'Reach Fitness Level 20', icon: 'crown', color: 'linear-gradient(145deg, #FDE047, #EA580C)', ring: '#FEF08A', earned: lvl >= 20, count: lvl >= 20 ? 1 : 0 },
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
