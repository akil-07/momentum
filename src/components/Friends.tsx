import { useCallback, useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { useAuth } from '../firebase'
import {
  deriveFriendCode,
  fetchAllPublicProfiles,
  fetchMyCheers,
  lookupFriendByCode,
  publishMyProfile,
  sendCheer,
  type CheerItem,
  type FriendProfile,
} from '../friends'
import { dateKey, setSettings, toast, useStore } from '../store'
import { AuthCard } from './AuthGate'
import { Btn, Field, IconBtn, Switch, spring } from './common'
import { Icon } from './fx'

function timeAgo(ts: number): string {
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000))
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  return `${Math.round(hrs / 24)}d ago`
}

function ProgressMini({ val, max, color }: { val: number; max: number; color: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((val / max) * 100))) : 0
  return (
    <div style={{ height: 6, borderRadius: 999, background: 'var(--surface-container-highest)', overflow: 'hidden', marginTop: 4 }}>
      <div style={{ width: `${pct}%`, height: '100%', borderRadius: 999, background: color, transition: 'width .4s ease' }} />
    </div>
  )
}

export function Friends() {
  const { user } = useAuth()
  const st = useStore(s => s.settings)
  const friendUids = st.friends || []
  const shareActivity = st.shareWithFriends !== false
  const myCode = user ? (st.friendCode || deriveFriendCode(user.uid)) : ''

  const [profiles, setProfiles] = useState<FriendProfile[]>([])
  const [cheers, setCheers] = useState<CheerItem[]>([])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [codeInput, setCodeInput] = useState('')
  const [adding, setAdding] = useState(false)
  const [cheered, setCheered] = useState<Record<string, boolean>>({})

  const today = dateKey()

  const refresh = useCallback(async () => {
    setLoading(true)
    setErr('')
    try {
      if (user) await publishMyProfile()
      const [all, myCheers] = await Promise.all([
        fetchAllPublicProfiles(),
        user ? fetchMyCheers() : Promise.resolve([]),
      ])
      setProfiles(all)
      setCheers(myCheers)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void refresh()
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, 30000)
    return () => clearInterval(id)
  }, [refresh])

  const addFriendUid = (uid: string) => {
    if (user && uid === user.uid) {
      toast('That is your own friend code!', 'info')
      return
    }
    if (friendUids.includes(uid)) {
      toast('Already in your friends list', 'info')
      return
    }
    setSettings({ friends: [...friendUids, uid] })
    toast('Friend added!', 'group_add')
  }

  const removeFriendUid = (uid: string) => {
    setSettings({ friends: friendUids.filter(id => id !== uid) })
  }

  const handleAddByCode = async () => {
    const clean = codeInput.trim().toUpperCase()
    if (!clean) return
    setAdding(true)
    try {
      const uid = await lookupFriendByCode(clean)
      if (!uid) {
        toast('No user found with that Friend Code', 'error')
        return
      }
      addFriendUid(uid)
      setCodeInput('')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Lookup failed', 'error')
    } finally {
      setAdding(false)
    }
  }

  const copyCode = async (inviteUrl = false) => {
    if (!myCode) return
    const text = inviteUrl
      ? `${window.location.origin}/?add_friend=${encodeURIComponent(myCode)}`
      : myCode
    try {
      await navigator.clipboard.writeText(text)
      toast(inviteUrl ? 'Invite link copied!' : 'Friend code copied!', 'content_copy')
    } catch {
      toast(text, 'info')
    }
  }

  const handleCheer = async (p: FriendProfile) => {
    try {
      await sendCheer(p.uid)
      setCheered(prev => ({ ...prev, [p.uid]: true }))
      toast(`Sent a 🔥 cheer to ${p.name}!`, 'local_fire_department')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not send cheer', 'error')
    }
  }

  const myFriends = profiles.filter(p => friendUids.includes(p.uid))
  const others = profiles.filter(p => p.uid !== user?.uid && !friendUids.includes(p.uid))

  const renderProfileCard = (p: FriendProfile, isFriend: boolean) => {
    const isToday = p.today === today
    const steps = isToday ? p.steps : 0
    const burn = isToday ? p.activeKcal : 0
    const eaten = isToday ? p.eatenKcal : 0
    const prot = isToday ? p.proteinG : 0

    return (
      <motion.div
        key={p.uid}
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={spring}
        className="sync-box"
        style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}
      >
        <div className="row" style={{ gap: 10, alignItems: 'center' }}>
          {p.photoURL ? (
            <img
              src={p.photoURL}
              alt={p.name}
              referrerPolicy="no-referrer"
              style={{ width: 40, height: 40, borderRadius: 999, objectFit: 'cover', border: '1px solid var(--outline-variant)' }}
            />
          ) : (
            <div style={{ width: 40, height: 40, borderRadius: 999, background: 'var(--primary-container)', color: 'var(--on-primary-container)', display: 'grid', placeItems: 'center', fontWeight: 700 }}>
              {(p.name || 'U')[0].toUpperCase()}
            </div>
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span>{p.name}</span>
              {p.weeklyLossKg ? (
                <span className="chip mini" style={{ fontSize: 10, padding: '1px 7px' }}>
                  -{p.weeklyLossKg} kg/wk
                </span>
              ) : null}
            </div>
            <div className="small muted">
              {isToday ? `Active ${timeAgo(p.updatedAt)}` : `Last active ${p.today}`}
              {p.bmi ? ` · BMI ${p.bmi}` : ''}
            </div>
          </div>

          <div className="row" style={{ gap: 4 }}>
            {user && p.uid !== user.uid && (
              <Btn
                size="sm"
                kind={cheered[p.uid] ? 'tonal' : 'outlined'}
                icon="local_fire_department"
                onClick={() => void handleCheer(p)}
              >
                {cheered[p.uid] ? 'Cheered' : 'Cheer'}
              </Btn>
            )}
            {isFriend ? (
              <IconBtn icon="person_remove" title="Remove friend" onClick={() => removeFriendUid(p.uid)} />
            ) : (
              <Btn size="sm" icon="person_add" onClick={() => addFriendUid(p.uid)}>
                Add
              </Btn>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
          <div>
            <div className="small muted">Steps</div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>
              {steps.toLocaleString()} <span className="small muted">/ {(p.stepsTarget || 10000).toLocaleString()}</span>
            </div>
            <ProgressMini val={steps} max={p.stepsTarget || 10000} color="var(--primary)" />
          </div>

          <div>
            <div className="small muted">Active Burn</div>
            <div style={{ fontWeight: 700, fontSize: 14, color: '#FA114F' }}>
              {burn.toLocaleString()} kcal
            </div>
            <ProgressMini val={burn} max={450} color="#FA114F" />
          </div>

          <div>
            <div className="small muted">Calories Eaten</div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>
              {eaten.toLocaleString()} <span className="small muted">/ {(p.calorieTarget || 2000).toLocaleString()}</span>
            </div>
            <ProgressMini val={eaten} max={p.calorieTarget || 2000} color="var(--tertiary)" />
          </div>

          <div>
            <div className="small muted">Protein</div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>
              {prot}g <span className="small muted">/ {p.proteinTarget || 120}g</span>
            </div>
            <ProgressMini val={prot} max={p.proteinTarget || 120} color="#92E82A" />
          </div>
        </div>

        {isToday && p.lastMeal && (
          <div className="small muted" style={{ borderTop: '1px solid var(--outline-variant)', paddingTop: 6 }}>
            <Icon n="restaurant" style={{ fontSize: 13, verticalAlign: '-2px' }} /> Latest meal: <b>{p.lastMeal}</b>
          </div>
        )}
      </motion.div>
    )
  }

  return (
    <div className="view">
      <header className="greet">
        <div>
          <div className="overline">COMMUNITY &amp; ACCOUNTABILITY</div>
          <h1 className="display-sm">Friends Activity</h1>
        </div>
        <Btn size="sm" kind="outlined" icon="refresh" disabled={loading} onClick={() => void refresh()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </Btn>
      </header>

      <AuthCard />

      {user && cheers.length > 0 && (
        <section className="card" style={{ borderColor: 'var(--primary)', background: 'var(--primary-container)', color: 'var(--on-primary-container)' }}>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <Icon n="local_fire_department" fill />
            <div style={{ fontWeight: 700 }}>
              Today&apos;s cheers: {cheers.map(c => c.fromName).join(', ')} cheered you on!
            </div>
          </div>
        </section>
      )}

      {user && (
        <section className="card">
          <div className="card-head" style={{ flexWrap: 'wrap', gap: 8 }}>
            <h2 className="title"><Icon n="qr_code_2" fill /> Your Friend Code &amp; Privacy</h2>
            <span className="chip mini" style={{ fontFamily: 'var(--mono)', fontWeight: 700 }}>{myCode}</span>
          </div>

          <div className="row wrap" style={{ gap: 8, marginTop: 8 }}>
            <Btn size="sm" icon="content_copy" onClick={() => void copyCode(false)}>Copy Code ({myCode})</Btn>
            <Btn size="sm" kind="tonal" icon="share" onClick={() => void copyCode(true)}>Copy Invite Link</Btn>
          </div>

          <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--outline-variant)' }}>
            <Switch
              on={shareActivity}
              label="Share my daily progress with friends (steps, burn, calories, protein, latest meal)"
              onChange={v => {
                setSettings({ shareWithFriends: v })
                setTimeout(() => void publishMyProfile(), 100)
              }}
            />
          </div>

          <div className="row wrap" style={{ gap: 8, marginTop: 12, alignItems: 'flex-end' }}>
            <div style={{ flex: 1, minWidth: 180 }}>
              <Field label="Add friend by code">
                <input
                  value={codeInput}
                  onChange={e => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="e.g. A7K9P2"
                  style={{ fontFamily: 'var(--mono)', textTransform: 'uppercase' }}
                  onKeyDown={e => { if (e.key === 'Enter') void handleAddByCode() }}
                />
              </Field>
            </div>
            <Btn size="sm" icon="person_add" disabled={!codeInput.trim() || adding} onClick={() => void handleAddByCode()}>
              {adding ? 'Adding...' : 'Add Friend'}
            </Btn>
          </div>
        </section>
      )}

      {err && (
        <section className="card">
          <div className="small" style={{ color: 'var(--error)' }}>{err}</div>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2 className="title"><Icon n="group" fill /> My Friends ({myFriends.length})</h2>
        </div>
        {myFriends.length === 0 ? (
          <p className="small muted" style={{ marginBottom: 0 }}>
            No friends added yet. Share your friend code or add someone from the active community below!
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
            {myFriends.map(p => renderProfileCard(p, true))}
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2 className="title"><Icon n="public" fill /> Other Active Users ({others.length})</h2>
        </div>
        {others.length === 0 ? (
          <p className="small muted" style={{ marginBottom: 0 }}>
            {loading ? 'Loading community activity...' : 'No other users have shared their activity yet.'}
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
            {others.map(p => renderProfileCard(p, false))}
          </div>
        )}
      </section>
    </div>
  )
}
