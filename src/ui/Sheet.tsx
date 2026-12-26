import { useEffect, useState, type ReactNode } from 'react'
import { Empty, Pagination, SortLabel } from './primitives'
import type { Chart } from '../domain/types'
import { useWorkspace } from '../session'

export type Column<T> = {
  name: string
  render: (row: T) => ReactNode
  sort?: (row: T) => string | number
  className?: string
}
type Props<T> = {
  label: string
  rows: T[]
  id: (row: T) => string
  columns: Column<T>[]
  size?: number
  unit?: string
  empty?: ReactNode
  onRow?: (row: T) => void
  compact?: boolean
}
export function Sheet<T>({
  label,
  rows,
  id,
  columns,
  size = 9,
  unit = 'records',
  empty,
  onRow,
  compact = false,
}: Props<T>) {
  const [sort, setSort] = useState(''),
    [dir, direction] = useState(1),
    [page, paginate] = useState(1)
  const key = columns.find((c) => c.name === sort)?.sort
  const sorted = key
    ? [...rows].sort((a, b) => {
        const x = key(a),
          y = key(b)
        return (
          (typeof x === 'number' && typeof y === 'number'
            ? x - y
            : String(x).localeCompare(String(y), 'en', { numeric: true })) * dir
        )
      })
    : rows
  const p = Math.min(page, Math.ceil(rows.length / size))
  useEffect(() => {
    paginate(1)
  }, [rows.length, sort, dir, label])
  if (!rows.length)
    return (
      empty || (
        <Empty title="No matching records">
          <p>Try another filter or calendar year.</p>
        </Empty>
      )
    )
  return (
    <>
      <div className="sheet-viewport">
        <table aria-label={label} className={'sheet ' + (compact ? 'dense' : '')}>
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col.name}
                  className={col.className}
                  scope="col"
                  aria-sort={sort === col.name ? (dir === 1 ? 'ascending' : 'descending') : undefined}
                >
                  {col.sort ? (
                    <SortLabel
                      name={col.name}
                      dir={dir}
                      sort={sort}
                      click={(name) => {
                        direction(name === sort && dir === 1 ? -1 : 1)
                        setSort(name)
                      }}
                    />
                  ) : (
                    <span>{col.name}</span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.slice((p - 1) * size, p * size).map((row) => (
              <tr
                key={id(row)}
                className={onRow ? 'action-row' : ''}
                onClick={(e) => {
                  const clicked = e.target as HTMLElement
                  if (
                    !clicked.closest('button,a,input,label,select,textarea') &&
                    !window.getSelection()?.toString()
                  )
                    onRow?.(row)
                }}
              >
                {columns.map((col) => (
                  <td key={col.name} data-label={col.name} className={col.className}>
                    <div>{col.render(row)}</div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(rows.length > size || !compact) && (
        <Pagination count={rows.length} page={p} size={size} onPage={paginate} label={unit} />
      )}
    </>
  )
}
export function Member({ chart, click, secondary }: { chart: Chart; click?: () => void; secondary?: string }) {
  const { open } = useWorkspace()
  return (
    <div className="member">
      <button onClick={click || (() => open(chart))}>{chart.name}</button>
      <small>{secondary || chart.memberId}</small>
    </div>
  )
}
export function matches(c: Chart, q: string, more = '') {
  return [c.name, c.memberId, c.provider, c.clinic, c.payer, more]
    .join(' ')
    .toLowerCase()
    .includes(q.trim().toLowerCase())
}
export const distinct = (labels: string[]) => Array.from(new Set(labels)).sort()
export function PanelTitle({ title, children, info }: { title: string; children?: ReactNode; info?: string }) {
  return (
    <header className="panel-title">
      <div>
        <h2>{title}</h2>
        {info && <p className="minor">{info}</p>}
      </div>
      {children}
    </header>
  )
}
