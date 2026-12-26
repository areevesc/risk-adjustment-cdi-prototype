import {
  useLayoutEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type FormEvent,
} from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleMinus,
  CirclePlus,
  FileSearch,
  FlaskConical,
  Info,
  RefreshCw,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react'
import { type Bucket, type Staff, type Status } from '../domain/types'
import { useWorkspace } from '../session'

export const icons: Record<Bucket, LucideIcon> = {
  validated: CircleCheck,
  delete: CircleMinus,
  add: CirclePlus,
  cdi: RefreshCw,
}
export function Icon({ bucket, size = 19, box = false }: { bucket: Bucket; size?: number; box?: boolean }) {
  const Glyph = icons[bucket]
  return (
    <span aria-hidden className={['icon', bucket, box ? 'box' : ''].join(' ')}>
      <Glyph size={size} />
    </span>
  )
}
export function Avatar({ user }: { user: Staff }) {
  return user.id === 'sarah' ? (
    <img className="avatar" src={import.meta.env.BASE_URL + 'sarah.webp'} alt="" />
  ) : (
    <span className={'avatar avatar-' + user.role.split(' ')[0]} aria-hidden>
      {user.name
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')}
    </span>
  )
}
export function StatusTag({ status }: { status: Status | string }) {
  return (
    <span className={'tag status s-' + status.toLowerCase().replaceAll(' ', '-')}>
      <i />
      {status}
    </span>
  )
}
export function Button({
  icon: Glyph,
  variant = 'secondary',
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: LucideIcon
  variant?: 'primary' | 'secondary' | 'danger' | 'plain' | 'link' | 'soft'
}) {
  return (
    <button
      type="button"
      className={['button', variant, !children ? 'square' : '', className].join(' ')}
      {...props}
    >
      {Glyph && <Glyph size={18} aria-hidden />}
      {children}
    </button>
  )
}
export function Select({
  icon: Glyph,
  children,
  className = '',
  ...props
}: SelectHTMLAttributes<HTMLSelectElement> & { icon?: LucideIcon }) {
  return (
    <span className={'select ' + className}>
      {Glyph && <Glyph size={17} aria-hidden />}
      <select {...props}>{children}</select>
      <ChevronDown size={16} aria-hidden />
    </span>
  )
}
export function YearSelect() {
  const { year, setYear } = useWorkspace()
  return (
    <Select
      icon={CalendarDays}
      className="year"
      aria-label="Calendar year"
      value={year}
      onChange={(e) => setYear(+e.target.value)}
    >
      <option value="2026">CY 2026</option>
      <option value="2025">CY 2025</option>
    </Select>
  )
}
export function PageHead({
  title,
  children,
  demo = false,
  year = true,
}: {
  title: string
  children?: ReactNode
  demo?: boolean
  year?: boolean
}) {
  const { scope, go } = useWorkspace()
  return (
    <header className="page-head">
      <div className="heading">
        <h1>{title}</h1>
        {demo && (
          <button
            className="demo"
            onClick={() => go('help')}
            title={
              scope
                ? 'Signed-in team simulation · Synthetic records only'
                : 'Synthetic patients only · Simulated AI · Saved in this browser'
            }
          >
            <FlaskConical size={15} />
            {scope ? 'Team demo' : 'Demo'}
          </button>
        )}
      </div>
      <div className="actions">
        {year && <YearSelect />}
        {children}
      </div>
    </header>
  )
}
export function SearchBox({
  value,
  onChange,
  placeholder = 'Search patient or ID',
  className = '',
}: {
  value: string
  onChange: (s: string) => void
  placeholder?: string
  className?: string
}) {
  return (
    <div className={'search ' + className}>
      <Search size={18} />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button className="clear" aria-label="Clear search" onClick={() => onChange('')}>
          <X size={16} />
        </button>
      )}
    </div>
  )
}
export function Tabs<T extends string>({
  options,
  value,
  onChange,
  counts,
  className = '',
}: {
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  counts?: Partial<Record<T, number>>
  className?: string
}) {
  return (
    <div className={'tabs ' + className}>
      {options.map((k) => (
        <button
          key={k}
          className={value === k ? 'active' : ''}
          aria-pressed={value === k}
          onClick={() => onChange(k)}
        >
          {k}
          {counts?.[k] != null && <span className="count">{counts[k]}</span>}
        </button>
      ))}
    </div>
  )
}
export function SortLabel({
  name,
  sort,
  dir,
  click,
}: {
  name: string
  sort: string
  dir: number
  click: (k: string) => void
}) {
  const Glyph = name === sort ? (dir > 0 ? ArrowUp : ArrowDown) : ArrowUpDown
  return (
    <button
      className={'sort ' + (name === sort ? 'sorted' : '')}
      onClick={() => click(name)}
      aria-label={'Sort by ' + name}
    >
      {name}
      <Glyph size={14} />
    </button>
  )
}
export function Modal({
  title,
  onClose,
  children,
  footer,
  wide = false,
  description,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
  description?: string
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId()
  useLayoutEffect(() => {
    const node = ref.current!
    const trigger = document.activeElement
    node.showModal()
    return () => {
      node.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [])
  return createPortal(
    <dialog
      className={'modal ' + (wide ? 'wide' : '')}
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="modal-shell">
        <div className="modal-top">
          <div>
            <h2 id={id}>{title}</h2>
            {description && <p className="muted">{description}</p>}
          </div>
          <Button icon={X} aria-label="Close dialog" variant="plain" onClick={onClose} />
        </div>
        <div className="modal-content">{children}</div>
        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </dialog>,
    document.body,
  )
}
export function Confirm({
  title,
  children,
  submit,
  onClose,
  action,
  danger = false,
  reason,
  defaultValue = '',
  placeholder,
  required = true,
}: {
  title: string
  children?: ReactNode
  submit: (text: string) => Promise<unknown> | unknown
  onClose: () => void
  action: string
  danger?: boolean
  reason?: string
  defaultValue?: string
  placeholder?: string
  required?: boolean
}) {
  const [text, change] = useState(defaultValue),
    [busy, setBusy] = useState(false)
  const formId = useId()
  const valid = !reason || !required || text.trim()
  async function apply(e: FormEvent) {
    e.preventDefault()
    if (busy || !valid) return
    setBusy(true)
    try {
      await submit(text.trim())
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button form={formId} type="submit" variant={danger ? 'danger' : 'primary'} disabled={busy || !valid}>
            {action}
          </Button>
        </>
      }
    >
      <form id={formId} className="flow" onSubmit={apply}>
        {children}
        {reason && (
          <label>
            {reason}
            <textarea
              rows={4}
              maxLength={2400}
              autoFocus
              value={text}
              onChange={(e) => change(e.target.value)}
              placeholder={placeholder || 'Enter details…'}
              required={required}
            />
          </label>
        )}
      </form>
    </Modal>
  )
}
export function Empty({
  title,
  children,
  icon: Glyph = FileSearch,
}: {
  title: string
  children?: ReactNode
  icon?: LucideIcon
}) {
  return (
    <div className="empty">
      <Glyph size={30} />
      <h3>{title}</h3>
      {children}
    </div>
  )
}
export function Notice({
  children,
  tone = 'info',
  className = '',
}: {
  children: ReactNode
  tone?: 'info' | 'warning' | 'success' | 'danger'
  className?: string
}) {
  return (
    <div className={'notice ' + tone + ' ' + className}>
      {tone === 'success' ? <Check size={18} /> : <Info size={18} />}
      <div>{children}</div>
    </div>
  )
}
export function Pagination({
  count,
  page,
  onPage,
  size = 8,
  label = 'charts',
}: {
  count: number
  page: number
  onPage: (n: number) => void
  size?: number
  label?: string
}) {
  const total = Math.ceil(count / size)
  if (!total) return null
  const numbers = Array.from({ length: total }, (_, i) => i + 1).filter(
    (n) =>
      n === 1 ||
      n === total ||
      total <= 6 ||
      (n >= page - 1 && n <= page + 1) ||
      (page < 4 && n <= 5) ||
      (page > total - 3 && n > total - 5),
  )
  return (
    <div className="pagination">
      <span>
        {(page - 1) * size + 1}–{Math.min(page * size, count)} of {count}{' '}
        {count === 1 ? label.replace(/s$/, '') : label}
      </span>
      <nav aria-label="Pagination">
        <button
          className="outline"
          disabled={page === 1}
          aria-label="Previous page"
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft size={17} />
        </button>
        {numbers.map((n, i) => (
          <span key={n}>
            {n > numbers[i - 1] + 1 && <span className="ellipsis">…</span>}
            <button
              aria-label={'Page ' + n}
              aria-current={n === page ? 'page' : undefined}
              className={n === page ? 'selected' : ''}
              onClick={() => onPage(n)}
            >
              {n}
            </button>
          </span>
        ))}
        <button
          className="outline"
          disabled={page >= total}
          onClick={() => onPage(page + 1)}
          aria-label="Next page"
        >
          <ChevronRight size={17} />
        </button>
      </nav>
    </div>
  )
}
export function Spark({ data, color, description }: { data: number[]; color?: string; description: string }) {
  const id = useId().replace(/:/g, '')
  const lo = Math.min(...data),
    hi = Math.max(...data)
  const coords = data.map((v, i) => [
    (i * 160) / (data.length - 1),
    hi === lo ? 35 : 53 - ((v - lo) / (hi - lo)) * 48,
  ])
  let line = 'M' + coords[0].join(',')
  for (let i = 1; i < coords.length; i++) {
    const [x, y] = coords[i],
      prev = coords[i - 1],
      d = (x - prev[0]) / 2.9
    const p1 = Math.min(54, Math.max(3, prev[1] + (y - (coords[i - 2]?.[1] ?? prev[1])) / 6))
    const p2 = Math.min(54, Math.max(3, y - ((coords[i + 1]?.[1] ?? y) - prev[1]) / 6))
    line += ' C' + (prev[0] + d) + ',' + p1 + ' ' + (x - d) + ',' + p2 + ' ' + x + ',' + y
  }
  return (
    <svg
      className="spark"
      viewBox="0 0 160 60"
      preserveAspectRatio="none"
      style={{ color }}
      aria-label={description}
      role="img"
    >
      <title>{description}</title>
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity=".28" />
          <stop offset="100%" stopColor="currentColor" stopOpacity=".01" />
        </linearGradient>
      </defs>
      <path d={line + ' L160,60 L0,60 Z'} fill={'url(#' + id + ')'} />
      <path
        d={line}
        fill="none"
        stroke="currentColor"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
        strokeWidth="2.1"
      />
    </svg>
  )
}
export function Details({
  title,
  children,
  open = false,
}: {
  title: string
  children: ReactNode
  open?: boolean
}) {
  return (
    <details className="disclosure" open={open}>
      <summary>
        {title}
        <ChevronDown size={17} />
      </summary>
      <div>{children}</div>
    </details>
  )
}
export function Field({ children, label }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  )
}
