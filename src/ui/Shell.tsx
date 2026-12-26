import { useEffect, useState, type ReactNode } from 'react'
import {
  ChartNoAxesColumnIncreasing,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  ClipboardPlus,
  Download,
  Layers,
  Menu,
  MessageSquare,
  Settings,
  Upload,
  Users,
  X,
  UsersRound,
} from 'lucide-react'
import { allowed, hosted, title, useWorkspace } from '../session'
import { assignee, management, profiles } from '../domain/types'
import { ongoing } from '../domain/workflow'
import { Avatar, Button, Modal, Notice } from './primitives'

const groups = [
  {
    name: 'Workspace',
    items: [
      ['queue', Layers],
      ['cdi', ClipboardPlus],
      ['stats', ChartNoAxesColumnIncreasing],
      ['follow-up', MessageSquare],
      ['audits', ClipboardCheck],
    ],
  },
  {
    name: 'Management',
    items: [
      ['team', Users],
      ['imports', Download],
      ['exports', Upload],
    ],
  },
  {
    name: 'Account',
    items: [
      ['help', CircleHelp],
      ['settings', Settings],
    ],
  },
] as const
function Brand() {
  return (
    <div className="brand">
      <img src={import.meta.env.BASE_URL + 'aster.webp'} alt="" />
      <span>Aster</span>
    </div>
  )
}
function Switcher() {
  const { actor, choose, switchPage, closeSwitcher, scope, cloud, switchTeam, go } = useWorkspace()
  if (!switchPage) return null
  const gated = !allowed(switchPage, actor)
  return (
    <Modal
      title={gated ? 'Open ' + title[switchPage].toLowerCase() : 'Switch workspace'}
      onClose={closeSwitcher}
    >
      <div className="flow">
        {scope ? (
          <>
            <Notice>
              This team workspace uses your signed-in account. Demo profiles are only available in the
              individual sandbox.
            </Notice>
            <Button onClick={() => switchTeam()}>Return to individual demo</Button>
          </>
        ) : (
          <>
            <p className="muted">
              {gated
                ? 'This area is available to managers and administrators. Choose a demo profile to continue.'
                : 'Explore the demo with a different role. Changes are shared by these profiles in this browser.'}
            </p>
            <div className="list-options">
              {profiles
                .filter((u) => !gated || allowed(switchPage, u))
                .map((u) => (
                  <button key={u.id} className="option" onClick={() => choose(u, switchPage)}>
                    <Avatar user={u} />
                    <span>
                      <strong>{u.name}</strong>
                      <small>{u.role}</small>
                    </span>
                    {actor.id === u.id ? <Check size={18} /> : <ChevronRight size={17} />}
                  </button>
                ))}
            </div>
          </>
        )}
        {hosted && (
          <>
            <h3>Team workspace</h3>
            {cloud.teams.map((t) => (
              <button className="option" key={t.id} onClick={() => switchTeam(t.id)}>
                <UsersRound size={20} />
                {t.label}
              </button>
            ))}
            <Button
              onClick={() => {
                closeSwitcher()
                go('settings', 'teams')
              }}
            >
              Manage team access
            </Button>
          </>
        )}
      </div>
    </Modal>
  )
}
export function Shell({ children }: { children: ReactNode }) {
  const { screen, actor, go, state, scope, switcher, charts } = useWorkspace()
  const [drawer, setDrawer] = useState(false)
  const compact = screen.page === 'review'
  const page = compact ? screen.from || 'queue' : screen.page
  const count = state.tasks.filter(
    (t) =>
      ongoing(t) &&
      charts.some((c) => c.id === t.chart) &&
      (management(actor) || t.owner === actor.id || assignee(state.reviews[t.chart]) === actor.id),
  ).length
  useEffect(() => {
    setDrawer(false)
  }, [screen])
  useEffect(() => {
    if (!drawer) return
    const button = document.querySelector<HTMLElement>('.mobile-header .button')
    const hidden = Array.from(
      document.querySelectorAll<HTMLElement>('.app > main, .app > .mobile-header, .app > .skip'),
    )
    const resize = () => {
      if (window.innerWidth > 900) setDrawer(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawer(false)
    }
    hidden.forEach((el) => {
      el.inert = true
    })
    document.querySelector<HTMLElement>('.close-menu')?.focus()
    window.addEventListener('keydown', key)
    window.addEventListener('resize', resize)
    return () => {
      hidden.forEach((el) => {
        el.inert = false
      })
      if (!document.querySelector('dialog[open]')) button?.focus({ preventScroll: true })
      window.removeEventListener('keydown', key)
      window.removeEventListener('resize', resize)
    }
  }, [drawer])
  return (
    <div className={'app ' + (compact ? 'compact ' : '') + (drawer ? 'drawer-open' : '')}>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        Skip to content
      </a>
      <header className="mobile-header">
        <Button
          icon={Menu}
          variant="plain"
          aria-expanded={drawer}
          aria-controls="sidebar"
          aria-label="Open navigation"
          onClick={() => setDrawer(true)}
        />
        <Brand />
        <button className="mobile-profile" aria-label="Switch workspace" onClick={() => switcher()}>
          <Avatar user={actor} />
        </button>
      </header>
      {drawer && (
        <button
          className="shade"
          tabIndex={-1}
          onClick={() => setDrawer(false)}
          aria-label="Close navigation"
        />
      )}
      <aside className="sidebar" id="sidebar">
        <div className="logo-row">
          <button
            className="home"
            aria-label="Aster work queue"
            onClick={() => go(actor.role === 'CDI Specialist' ? 'cdi' : 'queue')}
          >
            <Brand />
          </button>
          <Button
            icon={X}
            variant="plain"
            className="close-menu"
            aria-label="Close menu"
            onClick={() => setDrawer(false)}
          />
        </div>
        <nav aria-label="Primary">
          {groups.map(({ name, items }) => {
            const visible = items.filter(([p]) => !scope || allowed(p, actor))
            if (!visible.length) return null
            return (
              <div className={'navgroup ' + name} key={name}>
                {name !== 'Account' && <div className="navtitle">{name}</div>}
                {visible.map(([p, Glyph]) => (
                  <button
                    title={title[p]}
                    key={p}
                    aria-current={page === p ? 'page' : undefined}
                    onClick={() => {
                      setDrawer(false)
                      go(p)
                    }}
                  >
                    <Glyph size={20} strokeWidth={1.8} />
                    <span>{title[p]}</span>
                    {p === 'follow-up' && count > 0 && <b> {count}</b>}
                  </button>
                ))}
              </div>
            )
          })}
        </nav>
        <button
          className="profile"
          title={'Switch workspace · ' + actor.name + ' · ' + actor.role}
          onClick={() => {
            setDrawer(false)
            switcher()
          }}
        >
          <span className="sr-only">Switch workspace </span>
          <Avatar user={actor} />
          <span className="profile-copy">
            <strong>{actor.name} </strong>
            <small>{actor.role}</small>
          </span>
          <ChevronDown size={16} />
        </button>
      </aside>
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <Switcher />
    </div>
  )
}
