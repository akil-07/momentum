const DEFAULT_FB_URL = 'https://momentum-cf6fa-default-rtdb.asia-southeast1.firebasedatabase.app'

function parseNum(v) {
  if (v === undefined || v === null || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const m = String(v).replace(/,/g, '').match(/-?\d+(\.\d+)?/)
  return m ? Number(m[0]) : null
}

function parseMinutes(v) {
  if (v === undefined || v === null || v === '') return null
  if (typeof v === 'number') return Number.isFinite(v) ? Math.max(0, Math.round(v)) : null
  const s = String(v).trim()
  // Handle HH:MM:SS or MM:SS
  const colon = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/)
  if (colon) {
    if (colon[3] !== undefined) return Math.round(Number(colon[1]) * 60 + Number(colon[2]) + Number(colon[3]) / 60)
    return Math.round(Number(colon[1]) + Number(colon[2]) / 60)
  }
  let mins = 0
  const hr = s.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)/i)
  const mn = s.match(/(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes)/i)
  if (hr) mins += Number(hr[1]) * 60
  if (mn) mins += Number(mn[1])
  if (hr || mn) return Math.round(mins)
  const n = parseNum(s)
  return n !== null ? Math.max(0, Math.round(n)) : null
}

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }
  try {
    const key = String(req.query?.key || req.headers.authorization?.replace(/^Bearer\s+/i, '') || '').trim()
    if (!key) return res.status(401).json({ error: 'Missing sync key' })

    const fbUrl = String(req.query?.fb || DEFAULT_FB_URL).replace(/\/+$/, '')
    const endpoint = `${fbUrl}/momentum/${encodeURIComponent(key)}.json`

    const b = { ...(req.query || {}), ...(req.body && typeof req.body === 'object' ? req.body : {}) }
    const now = new Date()
    // Default to IST (+05:30) or provided YYYY-MM-DD date
    const istDate = new Date(now.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 10)
    const dayKey = String(b.date || istDate).slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) {
      return res.status(400).json({ error: 'Bad date' })
    }

    const stepsVal = b.steps !== undefined && b.steps !== null && b.steps !== '' ? Math.max(0, Math.round(Number(b.steps))) : null
    const kcalVal = b.activeKcal !== undefined && b.activeKcal !== null && b.activeKcal !== '' ? Math.max(0, Math.round(Number(b.activeKcal))) : null
    if ((stepsVal !== null && Number.isNaN(stepsVal)) || (kcalVal !== null && Number.isNaN(kcalVal))) {
      return res.status(400).json({ error: 'Invalid steps or activeKcal' })
    }

    const wNameRaw = b.workoutName ?? b.workout ?? b.workoutType
    const wName = wNameRaw !== undefined && wNameRaw !== null ? String(wNameRaw).trim() : ''
    const wDur = parseMinutes(b.workoutMinutes ?? b.workoutDuration ?? b.durationMin ?? b.duration)
    const wKcalRaw = parseNum(b.workoutKcal ?? b.workoutCalories)
    const wKcal = wKcalRaw !== null ? Math.max(0, Math.round(wKcalRaw)) : null
    const wDistRaw = parseNum(b.workoutDistance ?? b.distanceKm)
    const wDist = wDistRaw !== null ? Math.max(0, Math.round(wDistRaw * 100) / 100) : null
    const wAt = b.workoutAt ? (Date.parse(String(b.workoutAt)) || Date.now()) : null

    const getRes = await fetch(endpoint)
    if (!getRes.ok) return res.status(getRes.status).json({ error: 'Firebase read failed' })
    const cur = await getRes.json()
    let doc = cur?.doc
    if (typeof doc === 'string') {
      try { doc = JSON.parse(doc) } catch { doc = null }
    }
    if (!doc || typeof doc !== 'object') {
      return res.status(409).json({ error: 'Open Momentum once first to initialize state' })
    }

    if (!doc.days) doc.days = {}
    if (!doc.days[dayKey]) {
      doc.days[dayKey] = {
        date: dayKey, tasks: [], del: {}, goals: {}, goalsU: {},
        goalsHit: [], locked: false, perfect: false, quests: [],
        focusBy: {}, bonus: {}, combo: 0, maxCombo: 0, xp: 0, focusMin: 0,
      }
    }

    const nowMs = Date.now()
    if (stepsVal !== null) {
      doc.days[dayKey].steps = stepsVal
      doc.days[dayKey].stepsU = nowMs
    }
    if (kcalVal !== null) {
      doc.days[dayKey].activeKcal = kcalVal
      doc.days[dayKey].activeKcalU = nowMs
    }
    if (wName || wDur !== null || wKcal !== null || wDist !== null) {
      doc.days[dayKey].latestWorkout = {
        name: wName || 'Apple Watch Workout',
        ...(wDur !== null && wDur > 0 ? { durationMin: wDur } : {}),
        ...(wKcal !== null && wKcal > 0 ? { kcal: wKcal } : {}),
        ...(wDist !== null && wDist > 0 ? { distanceKm: wDist } : {}),
        at: wAt || nowMs,
      }
      doc.days[dayKey].latestWorkoutU = nowMs
    }

    const nextRev = (Number(cur?.rev) || 0) + 1
    const putRes = await fetch(endpoint, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rev: nextRev, doc: JSON.stringify(doc) }),
    })
    if (!putRes.ok) return res.status(putRes.status).json({ error: 'Firebase write failed' })

    return res.status(200).json({
      ok: true,
      date: dayKey,
      steps: doc.days[dayKey].steps,
      activeKcal: doc.days[dayKey].activeKcal,
      latestWorkout: doc.days[dayKey].latestWorkout || null,
      rev: nextRev,
    })
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Health sync error' })
  }
}
