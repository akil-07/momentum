import { computeFitnessProgress } from '../fitnessRank'
import { useStore } from '../store'
import { Icon } from './fx'
import { Shape, WavyBar } from './shapes'

export function FitnessStreakCard() {
  const state = useStore(s => s)
  const p = computeFitnessProgress(state)
  const pct = p.need > 0 ? p.into / p.need : 0

  return (
    <section className="card" aria-label="Fitness streak and level">
      <div className="row" style={{ gap: 12, alignItems: 'center' }}>
        <div style={{ position: 'relative', width: 52, height: 52, display: 'grid', placeItems: 'center', flexShrink: 0 }}>
          <Shape shape={p.lvl >= 10 ? 'sunny' : 'cookie9'} size={52} style={{ position: 'absolute', inset: 0, color: 'var(--primary-container)' }} />
          <span style={{ position: 'relative', zIndex: 1, fontWeight: 800, fontSize: 18, color: 'var(--on-primary-container)' }}>
            {p.lvl}
          </span>
        </div>

        <div className="grow" style={{ minWidth: 0 }}>
          <div className="overline">FITNESS LEVEL &amp; STREAK</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <b style={{ fontSize: 18 }}>Lv. {p.lvl} · {p.title}</b>
            <span className="small muted">{p.into} / {p.need} XP</span>
          </div>
          <div style={{ marginTop: 6 }}>
            <WavyBar value={Math.min(1, pct)} height={8} color="var(--primary)" />
          </div>
        </div>

        <div
          style={{
            padding: '8px 12px',
            borderRadius: 14,
            background: p.streak > 0 ? 'var(--tertiary-container)' : 'var(--surface-container-high)',
            color: p.streak > 0 ? 'var(--on-tertiary-container)' : 'var(--on-surface-variant)',
            textAlign: 'center',
            minWidth: 74,
          }}
        >
          <div style={{ fontWeight: 800, fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
            <Icon n="local_fire_department" fill style={{ fontSize: 18 }} /> {p.streak}d
          </div>
          <div style={{ fontSize: 10, opacity: 0.85 }}>Best {p.bestStreak}d</div>
        </div>
      </div>

      <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--outline-variant)' }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
          <span className="small muted" style={{ fontWeight: 700 }}>TODAY&apos;S XP QUESTS</span>
          <span className="small" style={{ fontWeight: 700, color: 'var(--primary)' }}>+{p.todayXp} XP today</span>
        </div>
        <div className="row wrap" style={{ gap: 6 }}>
          {p.todayQuests.map(q => (
            <span
              key={q.id}
              className={'chip mini' + (q.done ? ' on' : '')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                opacity: q.done ? 1 : 0.72,
              }}
            >
              <Icon n={q.done ? 'check_circle' : 'radio_button_unchecked'} style={{ fontSize: 13 }} />
              <span>{q.label}</span>
              <span style={{ opacity: 0.8 }}>+{q.xp}</span>
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
