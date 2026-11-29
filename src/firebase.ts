import { initializeApp, getApps, type FirebaseApp } from 'firebase/app'
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth'
import { useSyncExternalStore } from 'react'

export interface FirebaseWebConfig {
  apiKey: string
  authDomain: string
  projectId: string
  databaseURL?: string
  appId?: string
}

const FB_CFG_KEY = 'momentum.fb_web_cfg'
export const DEFAULT_RTDB_URL = 'https://momentum-cf6fa-default-rtdb.asia-southeast1.firebasedatabase.app'

const DEFAULT_FIREBASE_WEB_CFG: FirebaseWebConfig = {
  apiKey: 'AIzaSyCMQUw_vvYNoT3Izxu5lbaTdl-NdOmDDh4',
  authDomain: 'momentum-cf6fa.firebaseapp.com',
  databaseURL: DEFAULT_RTDB_URL,
  projectId: 'momentum-cf6fa',
  appId: '1:855023406274:web:7a8b2378ba9d4a77d27f5b',
}

function readEnvConfig(): FirebaseWebConfig | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined
  const projectId = (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined) || 'momentum-cf6fa'
  const authDomain = (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined) || `${projectId}.firebaseapp.com`
  const databaseURL = (import.meta.env.VITE_FIREBASE_DATABASE_URL as string | undefined) || DEFAULT_RTDB_URL
  const appId = import.meta.env.VITE_FIREBASE_APP_ID as string | undefined
  if (apiKey && apiKey.trim()) {
    return { apiKey: apiKey.trim(), authDomain: authDomain.trim(), projectId: projectId.trim(), databaseURL, appId }
  }
  return null
}

function readStoredConfig(): FirebaseWebConfig | null {
  try {
    const raw = localStorage.getItem(FB_CFG_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<FirebaseWebConfig>
    if (parsed?.apiKey && parsed?.projectId) {
      return {
        apiKey: String(parsed.apiKey).trim(),
        authDomain: String(parsed.authDomain || `${parsed.projectId}.firebaseapp.com`).trim(),
        projectId: String(parsed.projectId).trim(),
        databaseURL: parsed.databaseURL || DEFAULT_RTDB_URL,
        appId: parsed.appId,
      }
    }
  } catch { /* ignore */ }
  return null
}

export function parseFirebaseSnippet(input: string): FirebaseWebConfig | null {
  const trimmed = input.trim()
  if (!trimmed) return null
  try {
    const json = JSON.parse(trimmed) as Partial<FirebaseWebConfig>
    if (json.apiKey) {
      const projectId = json.projectId || 'momentum-cf6fa'
      return {
        apiKey: String(json.apiKey).trim(),
        authDomain: String(json.authDomain || `${projectId}.firebaseapp.com`).trim(),
        projectId: String(projectId).trim(),
        databaseURL: json.databaseURL || DEFAULT_RTDB_URL,
        appId: json.appId,
      }
    }
  } catch { /* try regex extraction for JS object snippet */ }

  const pick = (key: string) => {
    const m = trimmed.match(new RegExp(`${key}\\s*[:=]\\s*["']([^"']+)["']`))
    return m ? m[1].trim() : ''
  }
  const apiKey = pick('apiKey')
  if (!apiKey) return null
  const projectId = pick('projectId') || 'momentum-cf6fa'
  return {
    apiKey,
    authDomain: pick('authDomain') || `${projectId}.firebaseapp.com`,
    projectId,
    databaseURL: pick('databaseURL') || DEFAULT_RTDB_URL,
    appId: pick('appId') || undefined,
  }
}

export interface AuthSnapshot {
  user: User | null
  loading: boolean
  configured: boolean
  error: string
}

let app: FirebaseApp | null = null
let auth: Auth | null = null
let unsubAuth: (() => void) | null = null

let snap: AuthSnapshot = {
  user: null,
  loading: true,
  configured: false,
  error: '',
}

const listeners = new Set<() => void>()
const emit = (patch: Partial<AuthSnapshot>) => {
  snap = { ...snap, ...patch }
  listeners.forEach(fn => fn())
}

function initFirebaseAuth(cfg: FirebaseWebConfig | null) {
  if (unsubAuth) {
    unsubAuth()
    unsubAuth = null
  }
  if (!cfg) {
    emit({ user: null, loading: false, configured: false })
    return
  }
  try {
    const existing = getApps().find(a => a.name === 'momentum-auth')
    app = existing || initializeApp(cfg, 'momentum-auth')
    auth = getAuth(app)
    emit({ configured: true, loading: true, error: '' })
    void getRedirectResult(auth).catch(err => {
      emit({ error: err instanceof Error ? err.message : String(err) })
    })
    unsubAuth = onAuthStateChanged(
      auth,
      u => emit({ user: u, loading: false, error: '' }),
      err => emit({ user: null, loading: false, error: err?.message || 'Auth error' }),
    )
  } catch (err) {
    emit({
      user: null,
      loading: false,
      configured: false,
      error: err instanceof Error ? err.message : 'Invalid Firebase config',
    })
  }
}

initFirebaseAuth(readEnvConfig() || readStoredConfig() || DEFAULT_FIREBASE_WEB_CFG)

export function configureFirebaseWeb(cfg: FirebaseWebConfig | null) {
  try {
    if (cfg) localStorage.setItem(FB_CFG_KEY, JSON.stringify(cfg))
    else localStorage.removeItem(FB_CFG_KEY)
  } catch { /* ignore */ }
  initFirebaseAuth(cfg || readEnvConfig() || DEFAULT_FIREBASE_WEB_CFG)
}

export function getAuthUser(): User | null {
  return snap.user
}

export async function getAuthIdToken(): Promise<string | null> {
  if (!snap.user) return null
  try {
    return await snap.user.getIdToken()
  } catch {
    return null
  }
}

export async function signInWithGoogle(): Promise<void> {
  if (!auth) {
    emit({ error: 'Firebase Web App config is required first.' })
    return
  }
  emit({ error: '' })
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  try {
    await signInWithPopup(auth, provider)
  } catch (err) {
    const code = (err as { code?: string })?.code || ''
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-browser' ||
      code === 'auth/cancelled-popup-request'
    ) {
      await signInWithRedirect(auth, provider)
      return
    }
    emit({ error: err instanceof Error ? err.message : 'Google sign-in failed' })
    throw err
  }
}

export async function signOutUser(): Promise<void> {
  if (!auth) return
  await signOut(auth)
}

export function useAuth(): AuthSnapshot {
  return useSyncExternalStore(
    cb => {
      listeners.add(cb)
      return () => { listeners.delete(cb) }
    },
    () => snap,
  )
}
