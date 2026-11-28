import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { dateKey, dayCalories, ensureToday, useStore } from './store'
import { applyTheme } from './theme'
import { FxLayer, Icon } from './components/fx'
import { Shape } from './components/shapes'
import { ConfirmHost, IconBtn, bouncy } from './components/common'
import { Fitness } from './components/Fitness'
import { FitnessCoach } from './components/FitnessCoach'
import { Settings } from './components/Settings'
import { StorageBanner } from './components/ErrorBoundary'
import { sfx } from './sound'
import { useSync } from './sync'

type Tab = 'fitness' | 'body' | 'trainer'
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'fitness', label: 'Fitness', icon: 'local_fire_department' },
  { id: 'body', label: 'Body & BMI', icon: 'monitor_weight' },
  { id: 'trainer', label: 'Trainer', icon: 'psychology' },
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
  const [settings, setSettings] = useState(false)
  const sync = useSync()

  const today = dateKey()
  const kcal = useStore(s => dayCalories(s.days[today]))
  const target = useStore(s => s.settings.calorieTarget || 2000)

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
            <button className="dis-pill hi" onClick={() => go('fitness')} title="Calories eaten today">
              <Icon n="restaurant" fill /><b>{kcal.toLocaleString()}</b><span className="small muted">/ {target.toLocaleString()}</span>
            </button>
            <button className={'sync-pill ' + sync.state} onClick={() => setSettings(true)} aria-label={'Sync: ' + { off: 'Not synced', idle: 'Sync', syncing: 'Syncing', ok: 'Synced', error: 'Offline' }[sync.state]} title={sync.msg || (sync.at ? 'Last synced ' + new Date(sync.at).toLocaleTimeString() : 'Sync')}>
              <Icon n={{ off: 'cloud_off', idle: 'cloud', syncing: 'cloud_sync', ok: 'cloud_done', error: 'sync_problem' }[sync.state]} fill />
              <span>{{ off: 'Not synced', idle: 'Sync', syncing: 'Syncing', ok: 'Synced', error: 'Offline' }[sync.state]}</span>
            </button>
            <IconBtn icon="settings" title="Settings" onClick={() => setSettings(true)} />
          </header>
          <StorageBanner />

          <AnimatePresence mode="wait">
            <motion.main key={tab} initial={{ opacity: 0, y: 20, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12 }} transition={{ type: 'spring', stiffness: 420, damping: 34 }}>
              {tab === 'fitness' && <Fitness view="today" />}
              {tab === 'body' && <Fitness view="body" />}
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

        <Settings open={settings} onClose={() => setSettings(false)} />
        <FxLayer />
        <ConfirmHost />
      </div>
    </MotionConfig>
  )
}
