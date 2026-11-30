import { useState } from 'react'
import { configureFirebaseWeb, parseFirebaseSnippet, signInWithGoogle, signOutUser, useAuth } from '../firebase'
import { Btn, Field } from './common'
import { Icon } from './fx'

export function AuthCard({ compact = false }: { compact?: boolean }) {
  const { user, loading, configured, error } = useAuth()
  const [snippet, setSnippet] = useState('')
  const [cfgErr, setCfgErr] = useState('')
  const [showCfg, setShowCfg] = useState(false)
  const [busy, setBusy] = useState(false)

  const handleGoogle = async () => {
    setBusy(true)
    try {
      await signInWithGoogle()
    } catch {
      /* error shown from auth snapshot */
    } finally {
      setBusy(false)
    }
  }

  const handleSaveConfig = () => {
    const parsed = parseFirebaseSnippet(snippet)
    if (!parsed) {
      setCfgErr('Paste your Firebase Web App config (must include apiKey & projectId).')
      return
    }
    setCfgErr('')
    configureFirebaseWeb(parsed)
    setSnippet('')
  }

  if (user) {
    return (
      <div className="sync-box" style={{ padding: compact ? 10 : 14, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        {user.photoURL ? (
          <img
            src={user.photoURL}
            alt={user.displayName || 'User'}
            referrerPolicy="no-referrer"
            style={{ width: 38, height: 38, borderRadius: 999, objectFit: 'cover', border: '1px solid var(--outline-variant)' }}
          />
        ) : (
          <div style={{ width: 38, height: 38, borderRadius: 999, background: 'var(--primary-container)', color: 'var(--on-primary-container)', display: 'grid', placeItems: 'center', fontWeight: 700 }}>
            {(user.displayName || user.email || 'U')[0].toUpperCase()}
          </div>
        )}
        <div style={{ flex: 1, minWidth: 160 }}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>{user.displayName || 'Google User'}</div>
          <div className="small muted">{user.email}</div>
        </div>
        <Btn size="sm" kind="outlined" icon="logout" onClick={() => void signOutUser()}>
          Sign out
        </Btn>
      </div>
    )
  }

  if (!configured || showCfg) {
    return (
      <div className="sync-box" style={{ padding: 14 }}>
        <div style={{ fontWeight: 700, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Icon n="account_circle" /> Connect Firebase Google Sign-In
        </div>
        <p className="small muted" style={{ marginTop: 0, lineHeight: 1.5 }}>
          Paste your <b>Firebase Web App config</b> from{' '}
          <b>Firebase Console → Project Settings → Your Apps (Web)</b>.
        </p>
        <Field label="Firebase Web Config JSON or JS snippet">
          <textarea
            rows={4}
            value={snippet}
            onChange={e => setSnippet(e.target.value)}
            placeholder={'{\n  "apiKey": "AIzaSy...",\n  "authDomain": "momentum-cf6fa.firebaseapp.com",\n  "projectId": "momentum-cf6fa"\n}'}
            style={{ width: '100%', fontFamily: 'var(--mono)', fontSize: 12 }}
          />
        </Field>
        {cfgErr && <div className="small" style={{ color: 'var(--error)', marginTop: 6 }}>{cfgErr}</div>}
        <div className="row" style={{ marginTop: 8, gap: 8 }}>
          <Btn size="sm" icon="check" disabled={!snippet.trim()} onClick={() => { handleSaveConfig(); setShowCfg(false) }}>
            Save Firebase Config
          </Btn>
          {configured && (
            <Btn size="sm" kind="outlined" onClick={() => setShowCfg(false)}>Cancel</Btn>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="sync-box" style={{ padding: 14 }}>
      <div style={{ fontWeight: 700, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
        <Icon n="account_circle" /> Sign in with Google
      </div>
      <p className="small muted" style={{ marginTop: 0 }}>
        Keep your own private fitness &amp; nutrition logs, sync across devices, and see what your friends are doing today.
      </p>
      {error && (
        <div className="small" style={{ color: 'var(--error)', marginBottom: 8 }}>
          {error.includes('unauthorized-domain') ? (
            <>
              Add <code>{typeof window !== 'undefined' ? window.location.hostname : 'this domain'}</code> in{' '}
              <b>Firebase Console → Authentication → Settings → Authorized domains</b>.
            </>
          ) : (
            <>
              {error}{' '}
              <button
                type="button"
                onClick={() => setShowCfg(true)}
                style={{ background: 'none', border: 'none', color: 'var(--primary)', textDecoration: 'underline', cursor: 'pointer', padding: 0, font: 'inherit' }}
              >
                Update Firebase config
              </button>
            </>
          )}
        </div>
      )}
      <Btn size="sm" icon="login" disabled={loading || busy} onClick={() => void handleGoogle()}>
        {busy ? 'Signing in...' : 'Continue with Google'}
      </Btn>
    </div>
  )
}
