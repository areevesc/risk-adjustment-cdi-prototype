import { useState } from 'react'
import { Download } from 'lucide-react'
import { Button, Empty, Select, StatusTag } from '../ui/primitives'
import { Sheet, Member, distinct } from '../ui/Sheet'
import { useWorkspace } from '../session'
import { assignee, fullName } from '../domain/types'
import { downloadCSV } from '../domain/downloads'
import { exceptions } from '../domain/exceptions'
import type { MemberRow } from '../domain/metrics'

export function Exceptions({ rows }: { rows: MemberRow[] }) {
  const { state, year, open } = useWorkspace()
  const [filter, set] = useState('')
  const all = exceptions(rows, state)
  const kinds = distinct(all.map((item) => item.reason))
  const filtered = all.filter((e) => !filter || e.reason === filter)
  const members = new Set(filtered.map((e) => e.row.c.id))
  const download = () =>
    downloadCSV('review-exceptions-' + year, [
      [
        'Review year',
        'Member ID',
        'Patient',
        'Clinic',
        'Provider',
        'Payer',
        'Assigned to',
        'Status',
        'Reason',
        'Details',
        'ICD-10-CM',
      ],
      ...filtered.map(({ row: { c, r }, reason, detail, finding }) => [
        c.year,
        c.memberId,
        c.name,
        c.clinic,
        c.provider,
        c.payer,
        fullName(state, assignee(r)),
        r.status,
        reason,
        detail,
        c.findings.find((f) => f.id === finding)?.code || '',
      ]),
    ])
  return (
    <>
      <div className="tools">
        <span className="minor">
          {filtered.length} {filtered.length === 1 ? 'issue' : 'issues'} across {members.size}{' '}
          {members.size === 1 ? 'patient' : 'patients'}
        </span>
        <div className="inline">
          <Select aria-label="Review issue" value={filter} onChange={(e) => set(e.target.value)}>
            <option value="">All issues</option>
            {distinct([...kinds, ...(filter ? [filter] : [])]).map((k) => (
              <option key={k} value={k}>
                {k} ({all.filter((e) => e.reason === k).length})
              </option>
            ))}
          </Select>
          <Button className="sm" icon={Download} onClick={download} disabled={!filtered.length}>
            Export issues
          </Button>
        </div>
      </div>
      <Sheet
        key={filter}
        compact
        label="Review exceptions"
        id={(m) => m.key}
        rows={filtered}
        size={8}
        empty={
          <Empty title="No matching review issues">
            {filter && <Button onClick={() => set('')}>All issues</Button>}
          </Empty>
        }
        onRow={(m) => open(m.row.c, m.finding)}
        columns={[
          {
            name: 'Patient',
            sort: (m) => m.row.c.name,
            render: (m) => <Member chart={m.row.c} click={() => open(m.row.c, m.finding)} />,
          },
          {
            name: 'Issue',
            sort: (m) => m.reason,
            render: (m) => (
              <>
                <strong>{m.reason}</strong>
                <small className="issue-detail" title={m.detail}>
                  {m.detail}
                </small>
              </>
            ),
          },
          {
            name: 'ICD-10-CM',
            render: (m) =>
              m.finding ? (
                <button className="text-link" onClick={() => open(m.row.c, m.finding)}>
                  {m.row.c.findings.find((f) => f.id === m.finding)?.code}
                </button>
              ) : (
                '—'
              ),
          },
          {
            name: 'Clinic',
            sort: (m) => m.row.c.clinic,
            render: (m) => (
              <>
                {m.row.c.clinic}
                <small>{m.row.c.provider}</small>
              </>
            ),
          },
          {
            name: 'Reviewer',
            sort: (m) => fullName(state, assignee(m.row.r)),
            render: (m) => fullName(state, assignee(m.row.r)),
          },
          { name: 'Status', sort: (m) => m.row.r.status, render: (m) => <StatusTag status={m.row.r.status} /> },
        ]}
      />
    </>
  )
}
