import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { initial, upgrade } from './domain/seed'
import { apply } from './domain/workflow'
import { management, profiles, timings, type Timing, type State, type Staff, type Chart } from './domain/types'
import { serviceHold } from './domain/tasks'
import { allCharts, canWork, currentLock } from './domain/review'
import type { Command } from './domain/validation'

export const hosted = import.meta.env.MODE === 'sites'
export const pages = import.meta.env.BASE_URL !== '/'
export const localKey = 'aster.demo.v1'
export const sessionToken = crypto.randomUUID()
export const navigation = [
  'queue',
  'cdi',
  'stats',
  'follow-up',
  'audits',
  'team',
  'imports',
  'exports',
  'settings',
  'help',
  'review',
] as const
export type Page = (typeof navigation)[number]
export const title: Record<Page, string> = {
  queue: 'Work queue',
  cdi: 'CDI review',
  stats: 'My stats',
  'follow-up': 'Follow-up',
  audits: 'Audits',
  team: 'Team insights',
  imports: 'Data imports',
  exports: 'Exports',
  settings: 'Settings',
  help: 'Help & resources',
  review: 'Chart review',
}
export function allowed(p: Page, u: Staff) {
  if (['team', 'imports', 'exports'].includes(p)) return management(u)
  return !u.disabled
}
type Notice = { text: string; error?: boolean }
export type TeamInfo = { id: string; label: string; actorId: string; ownerActorId: string; isOwner: boolean }
type Cloud = { loggedIn: boolean; name?: string; teams: TeamInfo[] }
export type Screen = { page: Page; id?: string; from?: Page; focus?: string; timing?: Timing }
type Workspace = {
  state: State
  actor: Staff
  year: number
  setYear: (value: number) => void
  screen: Screen
  charts: Chart[]
  go: (p: Page, id?: string, from?: Page, focus?: string, timing?: Timing) => void
  open: (chart: Chart, focus?: string) => void
  send: (a: Command, message?: string) => Promise<State | undefined>
  notify: (text: string, error?: boolean) => void
  choose: (profile: Staff, page?: Page) => void
  scope: string
  switchTeam: (id?: string) => void
  cloud: Cloud
  sync: () => Promise<void>
  next: (from?: string, list?: Chart[]) => Chart | undefined
  switcher: (page?: Page) => void
  switchPage: Page | undefined
  closeSwitcher: () => void
}
const WorkspaceContext = createContext<Workspace>(null!)
export const useWorkspace = () => useContext(WorkspaceContext)
const initialKey = 'aster.profile'
function snapshot() {
  const stored = localStorage.getItem(localKey)
  if (stored) {
    const value = JSON.parse(stored) as State
    if (value.version === 1) return upgrade(value)
  }
  const data = initial()
  localStorage.setItem(localKey, JSON.stringify(data))
  return data
}
function getScreen(): Screen {
  const [path, query] = window.location.hash.replace(/^#\/?/, '').split('?')
  const [page, id] = path.split('/')
  const params = new URLSearchParams(query)
  const safe = (p: string | null) => (navigation.includes(p as Page) ? (p as Page) : undefined)
  return {
    page: safe(page) || 'queue',
    id,
    from: safe(params.get('from')),
    focus: params.get('focus') || undefined,
    timing: timings.find((t) => t === params.get('timing')),
  }
}
export class ApiFailure extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message)
  }
}
export async function api(path: string, data?: unknown, keepalive = false) {
  const r = await fetch('/api/' + path, {
    method: data ? 'POST' : 'GET',
    cache: 'no-store',
    headers: { 'X-Aster-Lease': sessionToken, ...(data ? { 'Content-Type': 'application/json' } : {}) },
    ...(data ? { body: JSON.stringify(data), keepalive } : {}),
  })
  const body = await r.json().catch(() => null)
  if (!r.ok || !body)
    throw new ApiFailure(body?.error || 'Could not reach the team workspace. Try again.', r.status)
  return body
}
const staffKey = (id?: string) => profiles.find((u) => u.id === id) || profiles[0]
// A browser may close a tab without delivering pagehide. In the local demo
// only, the browser can attest that the editing tab has gone away. Older
// sessions and browsers without Web Locks still use the expiring lease.
const tabName = (token: string) => localKey + '.tab.' + token
let localPresence: Promise<boolean> | undefined
function watchableTab() {
  if (!navigator.locks) return false
  return (localPresence ??= new Promise<boolean>((resolve) => {
    void navigator.locks
      .request(tabName(sessionToken), () => {
        resolve(true)
        // The browser releases this lock when it discards the document.
        return new Promise<void>(() => {})
      })
      .catch(() => resolve(false))
  }))
}
function watchLocalTabs(state: State, update: (state: State) => void) {
  if (!navigator.locks) return
  const stop = new AbortController()
  const { signal } = stop
  for (const [chart, r] of Object.entries(state.reviews)) {
    const lock = currentLock(r)
    if (!lock?.localTab || lock.token === sessionToken) continue
    void navigator.locks
      .request(tabName(lock.token), { signal }, () =>
        navigator.locks.request(localKey, { signal }, () => {
          const latest = snapshot()
          const active = latest.reviews[chart] && currentLock(latest.reviews[chart])
          // A manager may have taken over or the owner may have already
          // released the chart. Never overwrite a newer lease or decision.
          if (!active?.localTab || active.by !== lock.by || active.token !== lock.token) {
            update(latest)
            return
          }
          const released = apply(
            latest,
            { type: 'release', chart },
            {
              actor: staffKey(lock.by),
              token: lock.token,
              now: Date.now(),
              random: Math.random,
            },
          )
          localStorage.setItem(localKey, JSON.stringify(released))
          update(released)
        }),
      )
      .catch(() => {
        /* Cancelled on navigation. The lease also expires independently. */
      })
  }
  return () => stop.abort()
}
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [scope, setScope] = useState(() => (hosted ? sessionStorage.getItem('aster.team') || '' : ''))
  const [profile, setProfile] = useState(() => staffKey(sessionStorage.getItem(initialKey) || undefined))
  const [state, setState] = useState<State>(snapshot)
  const [year, updateYear] = useState(Number(sessionStorage.getItem('aster.year')) || 2026)
  const [screen, setScreen] = useState<Screen>(getScreen)
  const [notice, setNotice] = useState<Notice>()
  const [cloud, updateCloud] = useState<Cloud>({ loggedIn: false, teams: [] })
  const [switchPage, toggle] = useState<Page>()
  const [currentTeam, showTeam] = useState('')
  const timer = useRef(0)
  const notify = useCallback((text: string, error = false) => {
    clearTimeout(timer.current)
    setNotice({ text, error })
    timer.current = window.setTimeout(() => setNotice(undefined), error ? 6000 : 3500)
  }, [])
  const setYear = (v: number) => {
    sessionStorage.setItem('aster.year', String(v))
    updateYear(v)
  }
  const team = cloud.teams.find((t) => t.id === scope)
  const actor = scope ? state.users.find((u) => u.id === team?.actorId) || profile : profile
  const who = actor.id
  const entering = useRef('')
  const showRef = useRef(scope)
  showRef.current = scope
  const cloudRefresh = useCallback(async () => {
    if (hosted) updateCloud((await api('session')) as Cloud)
  }, [])
  const pull = useCallback(
    async (force = false) => {
      const id = scope
      if (!id) {
        setState(snapshot())
        return
      }
      const result = await api('workspace?id=' + encodeURIComponent(id)).catch((e) => {
        if (showRef.current === id && e instanceof ApiFailure && [401, 403, 404].includes(e.status)) {
          sessionStorage.removeItem('aster.team')
          setScope('')
          showTeam('')
          setState(snapshot())
          void cloudRefresh().catch(() => {})
          window.location.hash = '#/queue'
        }
        throw e
      })
      if (id === showRef.current) {
        setState((old) => (force || old.revision < result.state.revision ? result.state : old))
        showTeam(id)
      }
    },
    [scope, cloudRefresh],
  )
  useEffect(() => {
    let active = true
    const update = () => {
      if (!active) return
      const next = getScreen()
      setScreen(next)
      toggle(undefined)
      if (next.page !== 'review') sessionStorage.setItem('aster.last', next.page)
      window.scrollTo(0, 0)
    }
    const storage = (e: StorageEvent) => {
      if (!scope && e.key === localKey) setState(snapshot())
    }
    window.addEventListener('hashchange', update)
    window.addEventListener('storage', storage)
    if (hosted) cloudRefresh().catch((e) => notify(e.message, true))
    if (scope)
      pull(true).catch((e) => {
        if (!active) return
        sessionStorage.removeItem('aster.team')
        setScope('')
        showTeam('')
        setState(snapshot())
        notify(e.message, true)
      })
    const refresh = window.setInterval(() => {
      if (scope && document.visibilityState === 'visible') pull().catch((e) => notify(e.message, true))
    }, 15000)
    return () => {
      active = false
      clearInterval(refresh)
      window.removeEventListener('hashchange', update)
      window.removeEventListener('storage', storage)
    }
  }, [scope, pull, cloudRefresh, notify])
  useEffect(() => {
    document.title = title[screen.page] + ' · Aster CDI'
  }, [screen.page])
  useEffect(() => {
    if (!scope) return watchLocalTabs(state, setState)
  }, [scope, state])
  const go = useCallback(
    (p: Page, id?: string, from?: Page, focus?: string, timing?: Timing) => {
      if (!allowed(p, actor)) {
        if (scope) {
          notify('This area requires a manager or administrator.', true)
          return
        }
        toggle(p)
        return
      }
      const q = new URLSearchParams()
      if (from) q.set('from', from)
      if (focus) q.set('focus', focus)
      if (timing) q.set('timing', timing)
      const hash = '#/' + p + (id ? '/' + id : '') + (q.size ? '?' + q.toString() : '')
      if (window.location.hash === hash) setScreen(getScreen())
      else window.location.hash = hash
    },
    [actor, scope, notify],
  )
  const open = (c: Chart, focus?: string) => {
    if (c.year !== year) setYear(c.year)
    go('review', c.id, screen.page === 'review' ? screen.from || 'queue' : screen.page, focus)
  }
  const queue = useRef(Promise.resolve<unknown>(undefined))
  const send = useCallback(
    (a: Command, message?: string): Promise<State | undefined> => {
      const work = async () => {
        try {
          const watch = !scope && a.type === 'acquire' && (await watchableTab())
          const change = () => {
            const saved = snapshot()
            const result = apply(saved, a, {
              actor: staffKey(who),
              token: sessionToken,
              now: Date.now(),
              random: Math.random,
            })
            if (watch && a.type === 'acquire') result.reviews[a.chart].lock!.localTab = true
            localStorage.setItem(localKey, JSON.stringify(result))
            return result
          }
          const result: State = scope
            ? (await api('command', { workspace: scope, token: sessionToken, action: a }, a.type === 'release'))
                .state
            : await (navigator.locks ? navigator.locks.request(localKey, change) : change())
          if (showRef.current === scope) {
            setState((old) => (result.revision >= old.revision ? result : old))
            if (message) notify(message)
          }
          return result
        } catch (e) {
          if (a.type !== 'release') notify(e instanceof Error ? e.message : 'Could not save the change.', true)
          pull().catch(() => {})
        }
      }
      const pending = queue.current.then(work, work)
      queue.current = pending
      return pending
    },
    [who, scope, pull, notify],
  )
  const charts = useMemo(() => allCharts(state).filter((c) => c.year === year), [state, year])
  function next(from?: string, list = charts) {
    if (from) {
      const prior = charts.find((c) => c.id === from)
      if (prior) list = list.filter((c) => !!c.concurrent === !!prior.concurrent)
    }
    const i = list.findIndex((c) => c.id === from)
    const ranked = i === -1 ? list : [...list.slice(i + 1), ...list.slice(0, i)]
    const available = ranked.filter((c) => {
      const r = state.reviews[c.id]
      return (
        !currentLock(r) &&
        !serviceHold(state, c) &&
        canWork(r, actor) &&
        c.id !== from &&
        (actor.role === 'Auditor' ? r.status === 'In audit' : r.status !== 'In audit')
      )
    })
    return (
      available.find((c) => ['Ready', 'Returned', 'In audit'].includes(state.reviews[c.id].status)) ||
      available[0]
    )
  }
  function choose(u: Staff, p: Page = 'queue') {
    if (scope) return
    sessionStorage.setItem(initialKey, u.id)
    if (p === 'queue' && u.role === 'CDI Specialist') {
      setYear(2026)
      p = 'cdi'
    }
    setProfile(u)
    toggle(undefined)
    window.location.hash = '#/' + (allowed(p, u) ? p : 'queue')
    notify('Viewing as ' + u.name + ' · ' + u.role)
  }
  function switchTeam(id = '') {
    if (id === scope) {
      toggle(undefined)
      go(actor.role === 'CDI Specialist' ? 'cdi' : 'queue')
      return
    }
    entering.current = id
    sessionStorage.setItem('aster.team', id)
    toggle(undefined)
    showTeam('')
    setScope(id)
    if (!id) setState(snapshot())
    window.location.hash = !id && profile.role === 'CDI Specialist' ? '#/cdi' : '#/queue'
  }
  useEffect(() => {
    // When joining or changing teams, land on the assigned role's home
    // page. Reloads and direct links should retain their current chart.
    if (entering.current && entering.current === currentTeam && team && actor.id === team.actorId) {
      entering.current = ''
      if (actor.role === 'CDI Specialist') {
        setYear(2026)
        window.location.hash = '#/cdi'
      }
    }
  }, [currentTeam, team, actor.id, actor.role])
  useEffect(() => {
    const releaseOnExit = () => {
      const r = screen.id && screen.page === 'review' ? state.reviews[screen.id] : undefined
      if (!screen.id || r?.lock?.token !== sessionToken || r.lock.by !== who) return
      const action: Command = { type: 'release', chart: screen.id }
      if (scope) {
        void api('command', { workspace: scope, token: sessionToken, action }, true).catch(() => {})
      } else {
        try {
          const n = apply(snapshot(), action, {
            actor: profile,
            token: sessionToken,
            now: Date.now(),
            random: Math.random,
          })
          localStorage.setItem(localKey, JSON.stringify(n))
        } catch {
          /* Expires automatically. */
        }
      }
    }
    window.addEventListener('pagehide', releaseOnExit)
    return () => window.removeEventListener('pagehide', releaseOnExit)
  }, [scope, profile, screen, state, who])
  const ready = !scope || (currentTeam === scope && !!team && actor.id === team.actorId && !actor.disabled)
  return (
    <WorkspaceContext.Provider
      value={{
        state,
        actor,
        year,
        setYear,
        screen,
        charts,
        go,
        open,
        send,
        notify,
        choose,
        scope,
        switchTeam,
        cloud,
        sync: cloudRefresh,
        next,
        switchPage,
        switcher: (p = 'queue') => toggle(p),
        closeSwitcher: () => toggle(undefined),
      }}
    >
      {ready ? (
        children
      ) : (
        <div className="splash">
          <strong>Opening team workspace…</strong>
          <button className="button" onClick={() => switchTeam()}>
            Return to demo
          </button>
        </div>
      )}
      {notice &&
        createPortal(
          <div className={'toast ' + (notice.error ? 'error' : '')} role={notice.error ? 'alert' : 'status'}>
            <span>{notice.text}</span>
            <button aria-label="Dismiss message" onClick={() => setNotice(undefined)}>
              ×
            </button>
          </div>,
          document.querySelector('dialog[open] .modal-shell') || document.body,
        )}
    </WorkspaceContext.Provider>
  )
}
