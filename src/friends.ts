import { DEFAULT_RTDB_URL, getAuthIdToken, getAuthUser } from './firebase'
import { dateKey, dayCalories, getState, latestWeight, liveMeals, setSettings } from './store'
import { getSyncCfg, isFirebaseUrl } from './sync'

export interface FriendProfile {
  uid: string
  name: string
  photoURL?: string
  friendCode: string
  updatedAt: number
  today: string
  steps: number
  stepsTarget: number
  activeKcal: number
  eatenKcal: number
  calorieTarget: number
  proteinG: number
  proteinTarget: number
  bmi?: number
  weeklyLossKg?: number
  lastMeal?: string
  shareActivity: boolean
}

export interface CheerItem {
  fromUid: string
  fromName: string
  at: number
}

function rtdbBase(): string {
  const c = getSyncCfg()
  if (c && isFirebaseUrl(c.url)) return c.url.replace(/\/+$/, '')
  return DEFAULT_RTDB_URL
}

async function authQuery(): Promise<string> {
  const t = await getAuthIdToken()
  return t ? `?auth=${encodeURIComponent(t)}` : ''
}

export function deriveFriendCode(uid: string): string {
  let h = 2166136261
  for (let i = 0; i < uid.length; i++) {
    h ^= uid.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6)
}

export async function publishMyProfile(): Promise<void> {
  const user = getAuthUser()
  if (!user) return

  const st = getState()
  const today = dateKey()
  const d = st.days[today]
  const meals = liveMeals(d)
  const eatenKcal = dayCalories(d)
  const proteinG = Math.round(meals.reduce((s, m) => s + (m.protein || 0), 0))
  const lastW = latestWeight(st)
  const curKg = d?.weightKg ?? lastW?.kg ?? 0
  const heightCm = st.settings.heightCm || 0
  const bmi = curKg > 0 && heightCm > 0 ? Number((curKg / ((heightCm / 100) ** 2)).toFixed(1)) : undefined
  const calTarget = st.settings.calorieTarget || 2000
  const proteinTarget = curKg > 0 ? Math.round(curKg * 1.8) : Math.round((calTarget * 0.25) / 4)
  const sortedMeals = [...meals].sort((a, b) => b.at - a.at)
  const lastMeal = sortedMeals[0] ? `${sortedMeals[0].name} (${sortedMeals[0].kcal} kcal)` : undefined
  const code = st.settings.friendCode || deriveFriendCode(user.uid)

  if (!st.settings.friendCode) {
    setSettings({ friendCode: code })
  }

  const shareActivity = st.settings.shareWithFriends !== false
  const profile: FriendProfile = {
    uid: user.uid,
    name: user.displayName || st.settings.name || 'Momentum User',
    photoURL: user.photoURL || undefined,
    friendCode: code,
    updatedAt: Date.now(),
    today,
    steps: d?.steps || 0,
    stepsTarget: st.settings.stepsTarget || 10000,
    activeKcal: d?.activeKcal || 0,
    eatenKcal,
    calorieTarget: calTarget,
    proteinG,
    proteinTarget,
    bmi,
    weeklyLossKg: st.settings.weeklyLossKg,
    lastMeal: shareActivity ? lastMeal : undefined,
    shareActivity,
  }

  const base = rtdbBase()
  const q = await authQuery()
  await Promise.all([
    fetch(`${base}/profiles/${encodeURIComponent(user.uid)}.json${q}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profile),
    }),
    fetch(`${base}/friendCodes/${encodeURIComponent(code)}.json${q}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(user.uid),
    }),
  ]).catch(() => { /* ignore offline publish */ })
}

export async function lookupFriendByCode(code: string): Promise<string | null> {
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (!clean) return null
  const base = rtdbBase()
  const q = await authQuery()
  const r = await fetch(`${base}/friendCodes/${encodeURIComponent(clean)}.json${q}`, { cache: 'no-store' })
  if (!r.ok) throw new Error(`Lookup failed (${r.status})`)
  const uid = await r.json() as string | null
  return typeof uid === 'string' && uid ? uid : null
}

export async function fetchAllPublicProfiles(): Promise<FriendProfile[]> {
  const base = rtdbBase()
  const q = await authQuery()
  const r = await fetch(`${base}/profiles.json${q}`, { cache: 'no-store' })
  if (!r.ok) throw new Error(`Could not load friends (${r.status})`)
  const data = await r.json() as Record<string, FriendProfile> | null
  if (!data) return []
  return Object.values(data)
    .filter(p => p && p.uid && p.shareActivity !== false)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
}

export async function sendCheer(toUid: string): Promise<void> {
  const user = getAuthUser()
  if (!user || toUid === user.uid) return
  const base = rtdbBase()
  const q = await authQuery()
  const today = dateKey()
  const item: CheerItem = {
    fromUid: user.uid,
    fromName: user.displayName || getState().settings.name || 'Friend',
    at: Date.now(),
  }
  const r = await fetch(`${base}/cheers/${encodeURIComponent(toUid)}/${today}/${encodeURIComponent(user.uid)}.json${q}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(item),
  })
  if (!r.ok) throw new Error(`Failed to send cheer (${r.status})`)
}

export async function fetchMyCheers(): Promise<CheerItem[]> {
  const user = getAuthUser()
  if (!user) return []
  const base = rtdbBase()
  const q = await authQuery()
  const today = dateKey()
  const r = await fetch(`${base}/cheers/${encodeURIComponent(user.uid)}/${today}.json${q}`, { cache: 'no-store' })
  if (!r.ok) return []
  const data = await r.json() as Record<string, CheerItem> | null
  if (!data) return []
  return Object.values(data).sort((a, b) => b.at - a.at)
}
