import { useState } from 'react'
import { motion } from 'motion/react'
import { computeFitnessProgress, type FitnessBadge } from '../fitnessRank'
import { useStore } from '../store'
import { spring } from './common'
import { Icon } from './fx'
import { Shape, WavyBar } from './shapes'

function badgeTier(lvl: number) {
  if (lvl >= 20) return { grad: 'linear-gradient(135deg, #FF3B6B 0%, #FF9F1C 50%, #FFD166 100%)', glow: '#FF3B6B', ring: '#FFD166', icon: 'workspace_premium' }
  if (lvl >= 15) return { grad: 'linear-gradient(135deg, #FFD166 0%, #F77F00 100%)', glow: '#FFB703', ring: '#FFE699', icon: 'military_tech' }
  if (lvl >= 10) return { grad: 'linear-gradient(135deg, #C77DFF 0%, #7B2CBF 100%)', glow: '#9D4EDD', ring: '#E0AAFF', icon: 'auto_awesome' }
  if (lvl >= 5) return { grad: 'linear-gradient(135deg, #00F5D4 0%, #00BBF9 100%)', glow: '#00E5C3', ring: '#9EF8E8', icon: 'bolt' }
  return { grad: 'linear-gradient(135deg, #92E82A 0%, #2EC4B6 100%)', glow: '#92E82A', ring: '#C9F79B', icon: 'shield' }
}

function Medal3D({ b, size = 54 }: { b: FitnessBadge; size?: number }) {
  const iconSize = Math.round(size * 0.42)
  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      {/* Outer glow aura for earned medals */}
      {b.earned && (
        <div
          style={{
            position: 'absolute',
            inset: -3,
            borderRadius: 999,
            background: b.color,
            opacity: 0.24,
            filter: 'blur(7px)',
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Outer beveled 3D octagon/hex rim */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          clipPath: 'polygon(50% 1%, 94% 25%, 94% 75%, 50% 99%, 6% 75%, 6% 25%)',
          background: b.earned
            ? `conic-gradient(from 210deg, rgba(255,255,255,0.85) 0deg, transparent 70deg, rgba(0,0,0,0.45) 180deg, rgba(255,255,255,0.7) 300deg, transparent 360deg), ${b.color}`
            : 'var(--surface-container-highest)',
          backgroundBlendMode: b.earned ? 'overlay, normal' : undefined,
          padding: Math.max(3, Math.round(size * 0.065)),
          display: 'grid',
          placeItems: 'center',
        }}
      >
        {/* Inner recessed brushed-metal core */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            height: '100%',
            clipPath: 'polygon(50% 3%, 92% 26%, 92% 74%, 50% 97%, 8% 74%, 8% 26%)',
            background: b.earned
              ? 'radial-gradient(circle at 30% 22%, rgba(255,255,255,0.22) 0%, rgba(18,22,30,0.76) 45%, rgba(8,10,15,0.96) 100%)'
              : 'var(--surface-container)',
            display: 'grid',
            placeItems: 'center',
            color: b.earned ? b.ring : 'var(--on-surface-variant)',
            overflow: 'hidden',
          }}
        >
          {/* Specular diagonal shine */}
          {b.earned && (
            <div
              style={{
                position: 'absolute',
                top: '-30%',
                left: '-35%',
                width: '90%',
                height: '65%',
                transform: 'rotate(-28deg)',
                background: 'linear-gradient(180deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 100%)',
                pointerEvents: 'none',
              }}
            />
          )}
          <div style={{ filter: b.earned ? `drop-shadow(0 2px 6px ${b.ring}99)` : 'none', display: 'grid', placeItems: 'center' }}>
            <Icon n={b.icon} fill={b.earned} style={{ fontSize: iconSize }} />
          </div>
        </div>
      </div>

      {/* Completion count pill (×N) */}
      {b.count > 0 && (
        <span
          style={{
            position: 'absolute',
            top: -4,
            right: -7,
            zIndex: 2,
            padding: '1px 6px',
            borderRadius: 999,
            background: b.color,
            color: '#090B0E',
            fontSize: 9,
            fontWeight: 900,
            lineHeight: 1.35,
            border: '1.5px solid #0E1015',
            boxShadow: '0 2px 8px rgba(0,0,0,0.6)',
          }}
        >
          ×{b.count}
        </span>
      )}
    </div>
  )
}

export function FitnessStreakCard() {
  const state = useStore(s => s)
  const p = computeFitnessProgress(state)
  const pct = p.need > 0 ? p.into / p.need : 0
  const tier = badgeTier(p.lvl)
  const [pickedBadge, setPickedBadge] = useState<FitnessBadge | null>(null)
  const [filter, setFilter] = useState<'all' | 'earned' | 'locked'>('all')

  const earnedCount = p.badges.filter(b => b.earned).length
  const visibleBadges = p.badges.filter(b =>
    filter === 'all' ? true : filter === 'earned' ? b.earned : !b.earned
  )

  return (
    <section
      className="card"
      aria-label="Fitness streak and level"
      style={{
        backgroundImage: `radial-gradient(circle at 12% 14%, ${tier.glow}1C 0%, transparent 52%)`,
      }}
    >
      <div className="row" style={{ gap: 14, alignItems: 'center' }}>
        <div
          style={{
            position: 'relative',
            width: 68,
            height: 68,
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
          }}
        >
          <motion.div
            animate={{ rotate: 360 }}
            transition={{ repeat: Infinity, duration: 18, ease: 'linear' }}
            style={{
              position: 'absolute',
              inset: 0,
              display: 'grid',
              placeItems: 'center',
              filter: `drop-shadow(0 0 12px ${tier.glow}99)`,
            }}
          >
            <Shape
              shape={p.lvl >= 15 ? 'sunny' : p.lvl >= 10 ? 'burst' : 'cookie9'}
              size={68}
              style={{ color: tier.glow, opacity: 0.4 }}
            />
          </motion.div>

          <div
            style={{
              position: 'relative',
              zIndex: 1,
              width: 50,
              height: 50,
              borderRadius: 16,
              transform: 'rotate(45deg)',
              background: tier.grad,
              padding: 2,
              boxShadow: `0 6px 18px ${tier.glow}66, inset 0 1px 2px rgba(255,255,255,0.65)`,
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <div
              style={{
                width: '100%',
                height: '100%',
                borderRadius: 14,
                background: 'linear-gradient(160deg, rgba(16,18,24,0.9) 0%, rgba(16,18,24,0.66) 100%)',
                border: `1px solid ${tier.ring}77`,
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
                    fontSize: 21,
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

          <div
            style={{
              position: 'absolute',
              top: -2,
              right: -2,
              zIndex: 2,
              width: 21,
              height: 21,
              borderRadius: 999,
              background: tier.grad,
              color: '#0A0D10',
              display: 'grid',
              placeItems: 'center',
              boxShadow: `0 2px 8px ${tier.glow}99`,
            }}
          >
            <Icon n={tier.icon} fill style={{ fontSize: 12 }} />
          </div>
        </div>

        <div className="grow" style={{ minWidth: 0 }}>
          <div className="overline">FITNESS LEVEL &amp; STREAK</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <b style={{ fontSize: 19 }}>Lv. {p.lvl} · {p.title}</b>
            <span className="small muted">{p.into} / {p.need} XP</span>
          </div>
          <div style={{ marginTop: 6 }}>
            <WavyBar value={Math.min(1, pct)} height={8} color={tier.glow} />
          </div>
        </div>

        <div
          style={{
            padding: '8px 12px',
            borderRadius: 14,
            background: p.streak > 0
              ? 'linear-gradient(145deg, rgba(251,146,60,0.22), rgba(234,88,12,0.12))'
              : 'var(--surface-container-high)',
            border: p.streak > 0 ? '1px solid rgba(251,146,60,0.45)' : '1px solid var(--outline-variant)',
            color: p.streak > 0 ? '#FDBA74' : 'var(--on-surface-variant)',
            textAlign: 'center',
            minWidth: 74,
          }}
        >
          <div style={{ fontWeight: 900, fontSize: 17, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
            <Icon n="local_fire_department" fill style={{ fontSize: 18, color: p.streak > 0 ? '#FB923C' : undefined }} /> {p.streak}d
          </div>
          <div style={{ fontSize: 10, opacity: 0.85 }}>Best {p.bestStreak}d</div>
        </div>
      </div>

      <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--outline-variant)' }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
          <span className="small muted" style={{ fontWeight: 700 }}>TODAY&apos;S XP QUESTS</span>
          <span className="small" style={{ fontWeight: 700, color: tier.ring }}>+{p.todayXp} XP today</span>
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

      {/* Apple Fitness-style 3D Awards Showcase */}
      <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--outline-variant)' }}>
        <div className="row wrap" style={{ justifyContent: 'space-between', gap: 6, marginBottom: 10 }}>
          <span className="small muted" style={{ fontWeight: 700 }}>
            AWARDS ({earnedCount} / {p.badges.length})
          </span>
          <div className="row" style={{ gap: 4 }}>
            {([
              { id: 'all', label: 'All' },
              { id: 'earned', label: `Unlocked (${earnedCount})` },
              { id: 'locked', label: 'Locked' },
            ] as const).map(f => (
              <button
                key={f.id}
                type="button"
                className={'chip mini' + (filter === f.id ? ' on' : '')}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {pickedBadge && (
          <motion.div
            key={pickedBadge.id}
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={spring}
            className="sync-box"
            style={{
              padding: 12,
              marginBottom: 12,
              display: 'flex',
              alignItems: 'center',
              gap: 14,
              borderColor: pickedBadge.earned ? pickedBadge.ring : undefined,
            }}
          >
            <Medal3D b={pickedBadge} size={64} />
            <div className="grow" style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: 15 }}>{pickedBadge.title}</div>
              <div className="small muted">{pickedBadge.desc}</div>
              <div className="small" style={{ marginTop: 3, fontWeight: 700, color: pickedBadge.earned ? pickedBadge.ring : 'var(--on-surface-variant)' }}>
                {pickedBadge.earned ? `Unlocked · Finished ${pickedBadge.count}×` : 'Locked — keep going to unlock'}
              </div>
            </div>
          </motion.div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(74px, 1fr))', gap: 10 }}>
          {visibleBadges.map(b => (
            <motion.button
              key={b.id}
              type="button"
              whileHover={{ scale: 1.07, y: -2 }}
              whileTap={{ scale: 0.94 }}
              transition={spring}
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
                gap: 6,
                opacity: b.earned ? 1 : 0.34,
                filter: b.earned ? 'none' : 'grayscale(1)',
                color: 'inherit',
              }}
            >
              <Medal3D b={b} size={52} />
              <span style={{ fontSize: 10, fontWeight: 700, textAlign: 'center', lineHeight: 1.2 }}>
                {b.title}
              </span>
            </motion.button>
          ))}
        </div>
      </div>
    </section>
  )
}
