import { useState } from 'react'
import { ArrowRight, Check, Clipboard, LogIn, ShieldCheck, UserRoundPlus, UsersRound } from 'lucide-react'
import { api, useWorkspace } from '../session'
import { roles, timeText, type Staff, type Role } from '../domain/types'
import { Avatar, Button, Confirm, Field, Modal, Notice, Select, Tabs } from '../ui/primitives'
import { PanelTitle, Sheet } from '../ui/Sheet'

function Enroll({ close, own }: { close: () => void; own: boolean }) {
  const { cloud, sync, notify, switchTeam } = useWorkspace()
  const [mode, set] = useState<'Create team' | 'Join team'>(own ? 'Join team' : 'Create team')
  const [name, change] = useState(cloud.name || ''),
    [label, input] = useState(''),
    [code, enter] = useState(''),
    [busy, wait] = useState(false)
  const creating = mode === 'Create team'
  async function save() {
    wait(true)
    try {
      const result = await api(creating ? 'create' : 'join', creating ? { label, name } : { code, name })
      await sync()
      close()
      switchTeam(result.id)
      notify(creating ? 'Team workspace created' : 'Team workspace joined')
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Unable to open a team.', true)
    } finally {
      wait(false)
    }
  }
  return (
    <Modal
      title="Team workspace"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="primary"
            disabled={
              busy || name.trim().length < 2 || (creating ? label.trim().length < 2 : code.trim().length !== 73)
            }
            onClick={save}
          >
            {mode}
          </Button>
        </>
      }
    >
      <div className="flow">
        {!own && <Tabs options={['Create team', 'Join team'] as const} value={mode} onChange={set} />}
        {creating ? (
          <Field label="Team name">
            <input
              maxLength={60}
              value={label}
              onChange={(e) => input(e.target.value)}
              placeholder="Example Review Group"
            />
          </Field>
        ) : (
          <Field label="One-time invitation code">
            <input
              type="text"
              autoComplete="off"
              spellCheck={false}
              maxLength={100}
              value={code}
              onChange={(e) => enter(e.target.value)}
              placeholder="Paste the code from your administrator"
            />
          </Field>
        )}
        <Field label="Your display name">
          <input
            maxLength={60}
            value={name}
            onChange={(e) => change(e.target.value)}
            placeholder="Name shown to reviewers"
          />
        </Field>
        <Notice>
          {creating
            ? 'You’ll be the administrator. The team starts with a separate copy of the synthetic training library.'
            : 'The team administrator sets your role. Other members will see your display name and review actions.'}{' '}
          Use synthetic patient information only.
        </Notice>
      </div>
    </Modal>
  )
}
function Invite({ close }: { close: () => void }) {
  const { scope, notify } = useWorkspace()
  const [role, change] = useState<Role>('CDI Coder'),
    [busy, set] = useState(false)
  const [generated, show] = useState<{ code: string; expires: number }>()
  const [copied, check] = useState(false)
  async function create() {
    set(true)
    try {
      show(await api('invite', { workspace: scope, role }))
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not create code.', true)
    } finally {
      set(false)
    }
  }
  async function copy() {
    if (!generated) return
    try {
      await navigator.clipboard.writeText(generated.code)
      check(true)
    } catch {
      document.querySelector<HTMLInputElement>('#invitation')?.select()
    }
  }
  return (
    <Modal
      title={generated ? 'Invitation ready' : 'Create invitation'}
      onClose={close}
      footer={
        generated ? (
          <>
            <Button onClick={close}>Done</Button>
            <Button icon={copied ? Check : Clipboard} variant="primary" onClick={copy}>
              {copied ? 'Copied' : 'Copy code'}
            </Button>
          </>
        ) : (
          <>
            <Button onClick={close}>Cancel</Button>
            <Button variant="primary" onClick={create} disabled={busy}>
              Create code
            </Button>
          </>
        )
      }
    >
      <div className="flow">
        {generated ? (
          <>
            <Field label={role + ' invitation code'}>
              <input readOnly id="invitation" value={generated.code} onFocus={(e) => e.target.select()} />
            </Field>
            <p>
              This code works once and expires {timeText(new Date(generated.expires).toISOString())}. Copy it
              before closing. It cannot be displayed again.
            </p>
          </>
        ) : (
          <Field label="Team role">
            <Select value={role} onChange={(e) => change(e.target.value as Role)}>
              {roles.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </Select>
          </Field>
        )}
        <Notice tone={role === 'Administrator' ? 'warning' : 'info'}>
          Share the code privately with one person who already has access to this ChatGPT Site. The site owner
          must grant site access separately. No messages are sent automatically.
        </Notice>
        {role === 'Administrator' && (
          <p className="minor">
            Administrators can manage membership, change policies and reset the shared training data.
          </p>
        )}
      </div>
    </Modal>
  )
}
function ChangeMember({ user, close }: { user: Staff; close: () => void }) {
  const { send } = useWorkspace()
  const [role, change] = useState(user.role),
    [inactive, disable] = useState(user.disabled || false)
  return (
    <Modal
      title="Manage member"
      onClose={close}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant={inactive ? 'danger' : 'primary'}
            onClick={async () => {
              if (await send({ type: 'member', user: user.id, role, disabled: inactive }, 'Member updated'))
                close()
            }}
          >
            Save changes
          </Button>
        </>
      }
    >
      <div className="flow">
        <h3>{user.name}</h3>
        <Field label="Role">
          <Select value={role} onChange={(e) => change(e.target.value as Role)}>
            {roles.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </Select>
        </Field>
        <label>
          <input type="checkbox" checked={inactive} onChange={(e) => disable(e.target.checked)} />
          Disable team access
        </label>
        <Notice>
          Changing a member’s role releases their review locks. Their prior decisions and assignments stay in
          the history. Reassign open charts as needed.
        </Notice>
      </div>
    </Modal>
  )
}
export function TeamAccess() {
  const { scope, state, cloud, actor, notify, switchTeam } = useWorkspace()
  const [dialog, show] = useState(''),
    [selected, select] = useState<Staff>()
  const close = () => {
    show('')
    select(undefined)
  }
  const admin = actor.role === 'Administrator'
  const current = cloud.teams.find((t) => t.id === scope)
  const owns = cloud.teams.some((t) => t.isOwner)
  const members = state.users.filter((u) => !u.demo)
  async function revoke() {
    try {
      const result = await api('revoke', { workspace: scope })
      notify(result.count + ' invitations withdrawn')
      close()
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not revoke codes.', true)
    }
  }
  return (
    <div className="stack">
      <section className="panel padded flow">
        <div className="setting-icon">
          <span className="icon box add">
            <UsersRound size={21} />
          </span>
          <div>
            <h2>Team workspaces</h2>
            <p className="muted">
              {cloud.loggedIn
                ? 'Signed in with ChatGPT' + (cloud.name ? ' · ' + cloud.name : '')
                : 'Sign in to store shared review activity across devices.'}
            </p>
          </div>
        </div>
        {cloud.loggedIn ? (
          <>
            {cloud.teams.length > 0 && (
              <div className="list-options">
                {cloud.teams.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => switchTeam(t.id)}
                    className={'option ' + (t.id === scope ? 'chosen' : '')}
                  >
                    <UsersRound size={18} />
                    <span>
                      <strong>{t.label}</strong>
                      <small>{t.isOwner ? 'Workspace owner' : 'Team member'}</small>
                    </span>
                    {t.id === scope ? <Check size={17} /> : <ArrowRight size={17} />}
                  </button>
                ))}
              </div>
            )}
            <p className="muted">
              Teams share synthetic charts, locks, queries and audit history. Your individual training copy
              stays in this browser. Access to a team also requires access to the Site.
            </p>
            <div className="inline">
              <Button icon={LogIn} variant="primary" onClick={() => show('enroll')}>
                {owns ? 'Join another team' : 'Create or join team'}
              </Button>
              {scope && <Button onClick={() => switchTeam()}>Individual demo</Button>}
              <a className="button plain" target="_top" href="/signout-with-chatgpt?return_to=/">
                Sign out
              </a>
            </div>
          </>
        ) : (
          <div>
            <a className="button primary" target="_top" href="/signin-with-chatgpt?return_to=/">
              Sign in with ChatGPT
            </a>
          </div>
        )}
      </section>
      {current && (
        <section className="panel">
          <PanelTitle
            title={current.label}
            info={members.length + (members.length === 1 ? ' member' : ' members')}
          >
            {admin && (
              <div className="inline">
                <Button variant="plain" className="sm" onClick={() => show('revoke')}>
                  Revoke unused codes
                </Button>
                <Button icon={UserRoundPlus} onClick={() => show('invite')}>
                  Invite member
                </Button>
              </div>
            )}
          </PanelTitle>
          <Sheet
            label="Team membership"
            rows={members}
            id={(u) => u.id}
            compact
            columns={[
              {
                name: 'Member',
                render: (u) => (
                  <span className="inline">
                    <Avatar user={u} />
                    <strong>{u.name}</strong>
                    {u.id === actor.id && <small>You</small>}
                  </span>
                ),
              },
              { name: 'Role', render: (u) => u.role },
              { name: 'Status', render: (u) => (u.disabled ? 'Inactive' : 'Active') },
              {
                name: 'Access',
                className: 'buttons',
                render: (u) =>
                  u.id === current.ownerActorId ? (
                    <span className="tag add">
                      <ShieldCheck size={15} />
                      Owner
                    </span>
                  ) : admin && u.id !== actor.id ? (
                    <Button className="sm" onClick={() => select(u)}>
                      Manage
                    </Button>
                  ) : (
                    'Member'
                  ),
              },
            ]}
          />
        </section>
      )}
      {dialog === 'enroll' && <Enroll own={owns} close={close} />}
      {dialog === 'invite' && <Invite close={close} />}
      {dialog === 'revoke' && (
        <Confirm title="Revoke all unused codes?" submit={revoke} onClose={close} action="Revoke codes" danger>
          <p>This invalidates all pending invitations. Existing members keep access.</p>
        </Confirm>
      )}
      {selected && <ChangeMember user={selected} close={close} />}
    </div>
  )
}
