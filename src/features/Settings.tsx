import { useEffect, useState } from 'react'
import {
  Check,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileLock2,
  RotateCcw,
  Settings2,
  ShieldCheck,
  UsersRound,
} from 'lucide-react'
import { useWorkspace, hosted } from '../session'
import { canAudit, fullName, profiles, timeText, type Role } from '../domain/types'
import { lookup } from '../domain/review'
import { downloadCSV } from '../domain/downloads'
import { Avatar, Button, Field, Modal, Notice, PageHead, SearchBox, Select, Tabs } from '../ui/primitives'
import { Sheet, Member, PanelTitle, distinct } from '../ui/Sheet'
import { TeamAccess } from './TeamAccess'
const descriptions: Record<Role, string> = {
  'CDI Coder': 'Combined role. Work coding reviews and perform CDI reviews in their separate workspaces.',
  'Risk Adjustment Coder':
    'Review signed documentation for concurrent coding or retrospective claim reconciliation. Refer documentation questions to CDI.',
  'CDI Specialist':
    'Plan for upcoming visits, review documentation during and after encounters, and manage provider clarifications.',
  Auditor: 'Check documentation, draw quality samples, resolve escalations and return charts for correction.',
  Manager:
    'Assign and cover reviews, oversee team performance, manage audits, import files and prepare exports.',
  Administrator: 'Manage team access, simulation policies and training data, with all manager permissions.',
}
function Profile() {
  const { actor, go, scope, choose } = useWorkspace()
  const [hidden, toggle] = useState(localStorage.getItem('aster.hideAI') === '1')
  return (
    <div className="settings-grid">
      <section className="panel padded flow">
        <div className="setting-icon account-id">
          <Avatar user={actor} />
          <div>
            <h2>{actor.name}</h2>
            <p className="muted">{actor.role}</p>
          </div>
        </div>
        <p className="muted">{descriptions[actor.role]}</p>
        <div className="rule" />
        <h3>Review preferences</h3>
        <label>
          <input
            type="checkbox"
            checked={hidden}
            onChange={(e) => {
              toggle(e.target.checked)
              localStorage.setItem('aster.hideAI', e.target.checked ? '1' : '0')
            }}
          />
          Hide simulated suggestions on this device
        </label>
        <p className="minor">
          This applies to all profiles in this browser. Decisions made without a visible suggestion are excluded
          from agreement rates.
        </p>
        <div className="rule" />
        <div className="setting-icon">
          <FileLock2 size={20} />
          <h3>Data and privacy</h3>
        </div>
        <p className="muted">
          {scope
            ? 'This training workspace is shared with its signed-in team members.'
            : 'Your demo changes are saved in browser storage. A different device or browser has its own records.'}{' '}
          Use fictional information only. Never enter real patient data.
        </p>
        <div className="inline">
          <Button variant="link" onClick={() => go('help')}>
            Help & resources
            <ChevronRight size={15} />
          </Button>
        </div>
      </section>
      {scope ? (
        <section className="panel padded flow">
          <div className="setting-icon">
            <ShieldCheck size={21} />
            <h2>Your access</h2>
          </div>
          <p className="muted">
            Your current role is controlled by this team’s administrator. Profile switching is limited to the
            individual demo.
          </p>
          <div>
            <Button onClick={() => go('settings', 'teams')}>Team access</Button>
          </div>
        </section>
      ) : (
        <section className="panel padded flow">
          <div className="setting-icon">
            <UsersRound size={21} />
            <h2>Demo profiles</h2>
          </div>
          <p className="muted">
            Switch roles to try another workflow. These are fictional accounts in one shared browser demo.
          </p>
          <div className="list-options">
            {profiles.map((u) => (
              <button
                className={'option ' + (u.id === actor.id ? 'chosen' : '')}
                key={u.id}
                disabled={actor.id === u.id}
                onClick={() => choose(u, 'settings')}
              >
                <Avatar user={u} />
                <span>
                  <strong>{u.name}</strong>
                  <small>{u.role}</small>
                </span>
                {u.id === actor.id ? <Check size={18} /> : <ChevronRight size={16} />}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function Policy() {
  const { state, actor, scope, send, switcher } = useWorkspace()
  const admin = actor.role === 'Administrator'
  const { settings } = state
  const [ai, toggle] = useState(settings.ai),
    [rate, set] = useState(String(settings.sampleRate))
  const [reset, ask] = useState(false),
    [text, write] = useState('')
  useEffect(() => {
    toggle(settings.ai)
    set(String(settings.sampleRate))
  }, [settings.ai, settings.sampleRate])
  const valid = rate !== '' && Number.isInteger(+rate) && +rate >= 0 && +rate <= 100
  const changed = ai !== settings.ai || +rate !== settings.sampleRate
  async function restore() {
    if (text !== 'RESET') return
    if (await send({ type: 'reset' }, 'Demo data restored')) {
      ask(false)
      write('')
      for (const k of Object.keys(sessionStorage))
        if (k.startsWith('aster.queue.')) sessionStorage.removeItem(k)
    }
  }
  return (
    <div className="settings-grid">
      <section className="panel padded flow">
        <div className="setting-icon">
          <Settings2 size={22} />
          <h2>Review policy</h2>
        </div>
        {!admin && (
          <Notice>
            Only administrators can change this policy.{' '}
            {!scope && (
              <Button variant="link" onClick={() => switcher('settings')}>
                Switch profile
              </Button>
            )}
          </Notice>
        )}
        <label>
          <input type="checkbox" disabled={!admin} checked={ai} onChange={(e) => toggle(e.target.checked)} />
          Enable simulated suggestions
        </label>
        <p className="minor">
          Show authored suggestions with evidence and rationale. No AI API is connected. Reviewers can hide
          suggestions individually.
        </p>
        <Field label="Automatic audit sample (%)">
          <input
            type="number"
            min="0"
            max="100"
            step="1"
            value={rate}
            disabled={!admin}
            onChange={(e) => set(e.target.value)}
          />
        </Field>
        <p className="minor">
          Applies to each newly completed chart. Set to 0 for manual sampling only or 100 to send every
          completed chart to audit.
        </p>
        {admin && (
          <div>
            <Button
              variant="primary"
              disabled={!valid || !changed}
              onClick={() => send({ type: 'settings', ai, sampleRate: +rate }, 'Review policy saved')}
            >
              Save policy
            </Button>
          </div>
        )}
        {admin && (
          <>
            <div className="rule" />
            <h3>Reset training data</h3>
            <p className="muted">
              Restore the original synthetic charts and policy. This clears{' '}
              {scope ? 'everyone’s team activity, outstanding invitations' : 'local review history'}, imports,
              tasks and export batches. Accounts and roles are retained.
            </p>
            <div>
              <Button icon={RotateCcw} onClick={() => ask(true)}>
                Reset demo
              </Button>
            </div>
          </>
        )}
      </section>
      <section className="panel padded flow">
        <div className="setting-icon">
          <ClipboardCheck size={21} />
          <h2>Review rules</h2>
        </div>
        <div className="rule-list">
          <div>
            <strong>Review years</strong>
            <span>CY 2026 and CY 2025</span>
          </div>
          <div>
            <strong>Historical lookback</strong>
            <span>Three calendar years</span>
          </div>
          <div>
            <strong>Model</strong>
            <span>2026 CMS-HCC V28</span>
          </div>
          <div>
            <strong>Segment</strong>
            <span>Community non-dual aged</span>
          </div>
          <div>
            <strong>Same-HCC threshold</strong>
            <span>{settings.threshold} validations</span>
          </div>
          <div>
            <strong>Chart lock</strong>
            <span>2 minutes, renewed while active</span>
          </div>
          <div>
            <strong>Encounter checks</strong>
            <span>Service, provider, signature and face-to-face</span>
          </div>
          <div>
            <strong>Review approval</strong>
            <span>Human decision required</span>
          </div>
        </div>
      </section>
      {reset && (
        <Modal
          title="Reset training data?"
          onClose={() => ask(false)}
          footer={
            <>
              <Button onClick={() => ask(false)}>Cancel</Button>
              <Button variant="danger" disabled={text !== 'RESET'} onClick={restore}>
                Reset demo
              </Button>
            </>
          }
        >
          <div className="flow">
            <Notice tone="danger">
              This permanently removes {scope ? 'your team’s' : 'this browser’s'} work in the demo, including
              any saved charts and review activity. It cannot be undone.
            </Notice>
            <Field label="Type RESET to confirm">
              <input value={text} onChange={(e) => write(e.target.value)} autoComplete="off" />
            </Field>
          </div>
        </Modal>
      )}
    </div>
  )
}

function ActivityLog() {
  const { state, actor } = useWorkspace()
  const [q, search] = useState(''),
    [person, filter] = useState(''),
    [event, choose] = useState('')
  const allowed = canAudit(actor)
  const rows = state.events
    .filter((e) => allowed || e.by === actor.id)
    .map((e, i) => ({ ...e, id: e.at + '-' + i, member: e.chart ? lookup(state, e.chart) : undefined }))
  const list = rows.filter(
    (e) =>
      (!person || e.by === person) &&
      (!event || event === e.title) &&
      [e.member?.name, e.member?.memberId, e.title, e.detail, fullName(state, e.by)]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase().trim()),
  )
  function report() {
    downloadCSV('activity', [
      ['When (UTC)', 'Profile', 'Activity', 'Member ID', 'Detail'],
      ...list.map((e) => [e.at, fullName(state, e.by), e.title, e.member?.memberId, e.detail]),
    ])
  }
  return (
    <section className="panel">
      <PanelTitle
        title={allowed ? 'Workspace activity' : 'My activity'}
        info="Recorded review changes across calendar years"
      >
        <Button icon={Download} onClick={report} disabled={!list.length}>
          Export log
        </Button>
      </PanelTitle>
      <div className="tools">
        <SearchBox value={q} onChange={search} placeholder="Search activity" />
        <div className="inline">
          <Select aria-label="Activity type" value={event} onChange={(e) => choose(e.target.value)}>
            <option value="">All activity</option>
            {distinct(rows.map((e) => e.title)).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
          {allowed && (
            <Select aria-label="Profile" value={person} onChange={(e) => filter(e.target.value)}>
              <option value="">All profiles</option>
              {state.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          )}
        </div>
      </div>
      <Sheet
        rows={list}
        id={(e) => e.id}
        unit="events"
        label="Activity log"
        size={8}
        columns={[
          { name: 'Activity', render: (e) => <strong>{e.title}</strong>, sort: (e) => e.title },
          { name: 'When', render: (e) => timeText(e.at), sort: (e) => e.at },
          { name: 'Profile', render: (e) => fullName(state, e.by), sort: (e) => fullName(state, e.by) },
          {
            name: 'Patient',
            render: (e) => (e.member ? <Member chart={e.member} /> : <span className="muted">Workspace</span>),
          },
          { name: 'Details', render: (e) => <span className="minor">{e.detail || '—'}</span> },
        ]}
      />
    </section>
  )
}
export function Settings() {
  const { screen, go } = useWorkspace()
  const tabs = ['Profile', ...(hosted ? ['Team access'] : []), 'Review policy', 'Activity log']
  const section: Record<string, string> = {
    Profile: '',
    'Team access': 'teams',
    'Review policy': 'policy',
    'Activity log': 'activity',
  }
  const tab = tabs.find((name) => section[name] === screen.id) || tabs[0]
  const select = (name: string) => go('settings', section[name])
  return (
    <>
      <PageHead title="Settings" year={false} demo />
      <div className="stack">
        <div className="section-tabs">
          <Tabs options={tabs} value={tab} onChange={select} />
        </div>
        {tab === 'Profile' ? (
          <Profile />
        ) : tab === 'Team access' ? (
          <TeamAccess />
        ) : tab === 'Review policy' ? (
          <Policy />
        ) : (
          <ActivityLog />
        )}
      </div>
    </>
  )
}
