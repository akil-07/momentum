import { useState } from 'react'
import { motion } from 'motion/react'
import { computeFitnessProgress, type FitnessBadge } from '../fitnessRank'
import { useStore } from '../store'
import { Icon } from './fx'
import { Shape, WavyBar } from './shapes'

function badgeTier(lvl: number) {
  if (lvl >= 20) return { grad: 'linear-gradient(135deg, #FF3B6B 0%, #FF9F1C 50%, #FFD166 100%)', glow: '#FF3B6B', ring: '#FFD166', icon: 'workspace_premium' }
  if (lvl >= 15) return { grad: 'linear-gradient(135deg, #FFD166 0%, #F77F00 100%)', glow: '#FFB703', ring: '#FFE699', icon: 'military_tech' }
  if (lvl >= 10) return { grad: 'linear-gradient(135deg, #C77DFF 0%, #7B2CBF 100%)', glow: '#9D4EDD', ring: '#E0AAFF', icon: 'auto_awesome' }
  if (lvl >= 5) return { grad: 'linear-gradient(135deg, #00F5D4 0%, #00BBF9 100%)', glow: '#00E5C3', ring: '#9EF8E8', icon: 'bolt' }
  return { grad: 'linear-gradient(135deg, #92E82A 0%, #2EC4B6 100%)', glow: '#92E82A', ring: '#C9F79B', icon: 'shield' }
}

export function FitnessStreakCard() {
  const state = useStore(s => s)
  const p = computeFitnessProgress(state)
  const pct = p.need > 0 ? p.into / p.need : 0
  const tier = badgeTier(p.lvl)
  const [pickedBadge, setPickedBadge] = useState<FitnessBadge | null>(null)
  const earnedCount = p.badges.filter(b => b.earned).length

  return (
    <section className="card" aria-label="Fitness streak and level">
      <div className="row" style={{ gap: 14, alignItems: 'center' }}>
        <div
          style={{
            position: 'relative',
            width: 66,
            height: 66,
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
          }}
        >
          {/* Rotating outer energy crest */}
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 18, ease: 'linear' }}
            style={{
              position: 'absolute',
              inset: 0,
              display: 'grid',
              placeItems: 'center',
              filter: `drop-shadow(0 0 10px ${tier.glow}88)`,
            }}
          >
            <Shape
              shape={p.lvl >= 15 ? 'sunny' : p.lvl >= 10 ? 'burst' : 'cookie9'}
              size={66}
              style={{ color: tier.glow, opacity: 0.35 }}
            />
          </motion.div>

          {/* Inner metallic/neon shield */}
          <div
            style={{
              position: 'relative',
              zIndex: 1,
              width: 48,
              height: 48,
              borderRadius: 16,
              transform: 'rotate(45deg)',
              background: tier.grad,
              padding: 2,
              boxShadow: `0 4px 16px ${tier.glow}55, inset 0 1px 2px rgba(255,255,255,0.6)`,
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <div
              style={{
                width: '100%',
                height: '100%',
                borderRadius: 14,
                background: 'linear-gradient(160deg, rgba(16,18,24,0.88) 0%, rgba(16,18,24,0.62) 100%)',
                border: `1px solid ${tier.ring}66`,
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <div
                style={{
                  transform: 'rotate(-45deg)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  lineHeight: 1,
                }}
              >
                <span style={{ fontSize: 8, fontWeight: 800, letterSpacing: '0.12em', color: tier.ring }}>
                  LVL
                </span>
                <span
                  style={{
                    fontSize: 20,
                    fontWeight: 900,
                    background: tier.grad,
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                  }}
                >
                  {p.lvl}
                </span>
              </div>
            </div>
          </div>

          {/* Top accent icon */}
          <div
            style={{
              position: 'absolute',
              top: -2,
              right: -2,
              zIndex: 2,
              width: 20,
              height: 20,
              borderRadius: 999,
              background: tier.grad,
              color: '#0A0D10',
              display: 'grid',
              placeItems: 'center',
              boxShadow: `0 2px 6px ${tier.glow}88`,
            }}
          >
            <Icon n={tier.icon} fill style={{ fontSize: 12 }} />
          </div>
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

      {/* Apple Fitness-style Awards Shelf */}
      <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--outline-variant)' }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
          <span className="small muted" style={{ fontWeight: 700 }}>AWARDS</span>
          <span className="small muted">{earnedCount} / {p.badges.length} unlocked</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(72px, 1fr))', gap: 8 }}>
          {p.badges.map(b => (
            <button
              key={b.id}
              type="button"
              onClick={() => setPickedBadge(cur => cur?.id === b.id ? null : b)}
              title={`${b.title}: ${b.desc}`}
              style={{
                background: 'none',
                border: 'none',
                padding: '4px 2px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 5,
                opacity: b.earned ? 1 : 0.38,
                filter: b.earned ? 'none' : 'grayscale(1)',
                color: 'inherit',
              }}
            >
              {/* Hexagonal / octagonal Apple Fitness-style metallic medal */}
              <div style={{ position: 'relative' }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    clipPath: 'polygon(50% 2%, 93% 26%, 93% 74%, 50% 98%, 7% 74%, 7% 26%)',
                    background: b.earned ? b.color : 'var(--surface-container-highest)',
                    display: 'grid',
                    placeItems: 'center',
                    boxShadow: b.earned ? `0 4px 12px ${b.ring}44` : 'none',
                    padding: 3,
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      clipPath: 'polygon(50% 4%, 91% 27%, 91% 73%, 50% 96%, 9% 73%, 9% 27%)',
                      background: b.earned
                        ? 'linear-gradient(160deg, rgba(14,16,22,0.55) 0%, rgba(14,16,22,0.82) 100%)'
                        : 'var(--surface-container)',
                      display: 'grid',
                      placeItems: 'center',
                      color: b.earned ? b.ring : 'var(--on-surface-variant)',
                    }}
                  >
                    <Icon n={b.icon} fill={b.earned} style={{ fontSize: 20 }} />
                  </div>
                </div>
                {b.count > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: -4,
                      right: -6,
                      padding: '1px 5px',
                      borderRadius: 999,
                      background: b.ring,
                      color: '#0A0D10',
                      fontSize: 9,
                      fontWeight: 800,
                      lineHeight: 1.3,
                      boxShadow: '0 2px 6px rgba(0,0,0,0.45)',
                    }}
                  >
                    ×{b.count}
                  </span>
                )}
              </div>
              <span style={{ fontSize: 10, fontWeight: 700, textAlign: 'center', lineHeight: 1.2 }}>
                {b.title}
              </span>
            </button>
          ))}
        </div>
        {pickedBadge && (
          <div className="small muted" style={{ marginTop: 8, padding: '6px 10px', borderRadius: 10, background: 'var(--surface-container-high)' }}>
            <b>{pickedBadge.title}</b> — {pickedBadge.desc} ({pickedBadge.earned ? `Finished ${pickedBadge.count}×` : 'Locked'})
          </div>
        )}
      </div>
    </section>
  )
}
