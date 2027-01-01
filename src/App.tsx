import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { dateKey, dayCalories, ensureToday, getState, setSettings, toast, useStore } from './store'
import { applyTheme } from './theme'
import { FxLayer, Icon } from './components/fx'
import { Shape } from './components/shapes'
import { ConfirmHost, IconBtn, bouncy } from './components/common'
import { Fitness } from './components/Fitness'
import { FitnessCoach } from './components/FitnessCoach'
import { Friends } from './components/Friends'
import { Settings } from './components/Settings'
import { StorageBanner } from './components/ErrorBoundary'
import { useAuth } from './firebase'
import { lookupFriendByCode, publishMyProfile } from './friends'
import { sfx } from './sound'
import { computeFitnessProgress } from './fitnessRank'
import { generateDailyVerdict } from './dailyVerdict'
import { onAfterSync, syncForUser, useSync } from './sync'

type Tab = 'fitness' | 'body' | 'trainer' | 'friends'
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'fitness', label: 'Fitness', icon: 'local_fire_department' },
  { id: 'body', label: 'Body & BMI', icon: 'monitor_weight' },
  { id: 'trainer', label: 'Trainer', icon: 'psychology' },
  { id: 'friends', label: 'Friends', icon: 'group' },
]

function useTheme() {
  const st = useStore(s => s.settings)
  const [sysDark, setSysDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    const m = matchMedia('(prefers-color-scheme: dark)'), f = () => setSysDark(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  useEffect(() => {
    applyTheme(st.seed, st.mode === 'system' ? sysDark : st.mode === 'dark', st.style, st.contrast ?? 0, !!st.amoled)
  }, [st.seed, st.mode, st.style, st.contrast, st.amoled, sysDark])
}

export default function App() {
  useTheme()
  useEffect(() => { ensureToday() }, [])
  const [tab, setTab] = useState<Tab>('fitness')
  const [settings, setSettingsOpen] = useState(false)
  const sync = useSync()
  const auth = useAuth()

  useEffect(() => {
    onAfterSync(() => { void publishMyProfile() })
  }, [])

  // Auto-generate the 10:00 PM Full-Day Verdict when hour >= 22
  useEffect(() => {
    let triedDate = ''
    let running = false
    const check = () => {
      if (running) return
      const now = new Date()
      if (now.getHours() < 22) return
      const s = getState()
      const k = dateKey(now)
      if (s.settings.dailyVerdictEnabled === false) return
      if (!s.settings.visionKey?.trim()) return
      if (s.days[k]?.dailyVerdict || triedDate === k) return
      triedDate = k
      running = true
      void generateDailyVerdict()
        .then(v => {
          toast(`10 PM Verdict (${v.score}/10): ${v.headline}`, 'nights_stay')
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try { new Notification(`10 PM Daily Verdict · ${v.score}/10`, { body: `${v.headline} — ${v.summary}` }) } catch { /* ignore */ }
          }
        })
        .catch(() => { /* ignore silent auto-run errors */ })
        .finally(() => { running = false })
    }
    check()
    const id = setInterval(check, 60000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (auth.loading) return
    if (auth.user) {
      syncForUser(auth.user.uid, auth.user.email)
      const curName = getState().settings.name
      if ((!curName || curName === 'You') && auth.user.displayName) {
        setSettings({ name: auth.user.displayName })
      }
      void publishMyProfile()
    }
  }, [auth.loading, auth.user])

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search)
      const inviteCode = params.get('add_friend')
      if (!inviteCode) return
      window.history.replaceState({}, '', window.location.pathname + window.location.hash)
      setTab('friends')
      void lookupFriendByCode(inviteCode).then(uid => {
        if (!uid) {
          toast('Friend invite code not found', 'error')
          return
        }
        const cur = getState().settings.friends || []
        if (!cur.includes(uid)) {
          setSettings({ friends: [...cur, uid] })
          toast('Friend added from invite link!', 'group_add')
        }
      }).catch(() => { /* ignore */ })
    } catch { /* ignore */ }
  }, [])

  const today = dateKey()
  const kcal = useStore(s => dayCalories(s.days[today]))
  const target = useStore(s => s.settings.calorieTarget || 2000)
  const fp = computeFitnessProgress(useStore(s => s))

  useEffect(() => {
    document.title = kcal > 0 ? `${kcal}/${target} kcal · Momentum` : 'Momentum Fitness'
  }, [kcal, target])

  const go = (t: Tab) => {
    if (t !== tab) {
      sfx.tap()
      setTab(t)
      scrollTo({ top: 0 })
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="app">
        <nav className="rail" aria-label="Main">
          <div className="rail-logo"><Shape shape="cookie9" size={100} spin={10} /><Icon n="fitness_center" fill /></div>
          {TABS.map(t => (
            <button key={t.id} className={'nav-item' + (tab === t.id ? ' on' : '')} onClick={() => go(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
              <span className="nav-ind">{tab === t.id && <motion.span layoutId="rail-ind" className="nav-pill" transition={bouncy} />}<Icon n={t.icon} fill={tab === t.id} /></span>
              <span className="nav-l">{t.label}</span>
            </button>
          ))}
        </nav>

        <div className="main">
          <header className="topbar">
            <div className="brand"><Shape shape="cookie9" size={100} spin={10} className="brand-shape" /><span>Momentum</span></div>
            <button className="dis-pill hi" onClick={() => go('fitness')} title={`Streak ${fp.streak}d · Lv. ${fp.lvl} (${fp.title})`}>
              <Icon n="local_fire_department" fill /><b>{fp.streak}d</b><span className="small muted">· Lv {fp.lvl}</span>
            </button>
            <button className="dis-pill hi" onClick={() => go('fitness')} title="Calories eaten today">
              <Icon n="restaurant" fill /><b>{kcal.toLocaleString()}</b><span className="small muted">/ {target.toLocaleString()}</span>
            </button>
            <button className={'sync-pill ' + sync.state} onClick={() => setSettingsOpen(true)} aria-label={'Sync: ' + { off: 'Not synced', idle: 'Sync', syncing: 'Syncing', ok: 'Synced', error: 'Offline' }[sync.state]} title={sync.msg || (sync.at ? 'Last synced ' + new Date(sync.at).toLocaleTimeString() : 'Sync')}>
              <Icon n={{ off: 'cloud_off', idle: 'cloud', syncing: 'cloud_sync', ok: 'cloud_done', error: 'sync_problem' }[sync.state]} fill />
              <span>{{ off: 'Not synced', idle: 'Sync', syncing: 'Syncing', ok: 'Synced', error: 'Offline' }[sync.state]}</span>
            </button>
            <button
              className="sync-pill"
              onClick={() => go('friends')}
              title={auth.user ? `Signed in as ${auth.user.displayName || auth.user.email}` : 'Sign in with Google & Friends'}
              style={{ gap: 6 }}
            >
              {auth.user?.photoURL ? (
                <img src={auth.user.photoURL} alt="" referrerPolicy="no-referrer" style={{ width: 18, height: 18, borderRadius: 999, objectFit: 'cover' }} />
              ) : (
                <Icon n={auth.user ? 'account_circle' : 'login'} fill />
              )}
              <span>{auth.user ? (auth.user.displayName?.split(' ')[0] || 'Account') : 'Sign in'}</span>
            </button>
            <IconBtn icon="settings" title="Settings" onClick={() => setSettingsOpen(true)} />
          </header>
          <StorageBanner />

          <AnimatePresence mode="wait">
            <motion.main key={tab} initial={{ opacity: 0, y: 20, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
              {tab === 'fitness' && <Fitness view="today" />}
              {tab === 'body' && <Fitness view="body" />}
              {tab === 'friends' && <Friends />}
              {tab === 'trainer' && (
                <div className="view">
                  <header className="greet">
                    <div>
                      <div className="overline">PERSONAL NUTRITION COACH</div>
                      <h1 className="display-sm">Diet Trainer</h1>
                    </div>
                  </header>
                  <FitnessCoach />
                </div>
              )}
            </motion.main>
          </AnimatePresence>
        </div>

        <nav className="navbar" aria-label="Main">
          {TABS.map(t => (
            <button key={t.id} className={'nav-item' + (tab === t.id ? ' on' : '')} onClick={() => go(t.id)} aria-current={tab === t.id ? 'page' : undefined}>
              <span className="nav-ind">{tab === t.id && <motion.span layoutId="bar-ind" className="nav-pill" transition={bouncy} />}<Icon n={t.icon} fill={tab === t.id} /></span>
              <span className="nav-l">{t.label}</span>
            </button>
          ))}
        </nav>

        <Settings open={settings} onClose={() => setSettingsOpen(false)} />
        <FxLayer />
        <ConfirmHost />
      </div>
    </MotionConfig>
  )
}
