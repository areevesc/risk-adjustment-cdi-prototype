import { describe, it, expect } from 'vitest'
import { feedCharts, baseCharts } from '../src/fixtures/charts'
import { fhirExample, mockExample } from '../src/fixtures/examples'
import { readCharts, readSchedule, duplicates, fromFhir, fromMock } from '../src/domain/imports'
import { packet, parsePacket } from '../src/domain/validation'
import { initial } from '../src/domain/seed'
import { blocked } from '../src/domain/review'
import { csv } from '../src/domain/downloads'
const raw = (input: unknown) => readCharts(JSON.stringify(input))
describe('Synthetic imports', () => {
  it('imports every chart in a reconciled packet and rejects conflicting IDs', () => {
    const match = raw(packet(feedCharts))
    expect(match.packet.charts).toHaveLength(12)
    expect(duplicates([baseCharts[0], feedCharts[0], feedCharts[0]], initial())).toHaveLength(2)
    expect(() => raw({ ...packet(feedCharts), synthetic: false })).toThrow(/synthetic/)
    expect(() => raw({})).toThrow()
    expect(() => readCharts('text')).toThrow(/Invalid JSON/)
  })
  it('rejects unsafe IDs, stale evidence, invalid dates and claim flag mismatches', () => {
    for (const alter of [
      (c: (typeof feedCharts)[0]) => (c.id = '__proto__'),
      (c: (typeof feedCharts)[0]) => (c.id = 'constructor'),
      (c: (typeof feedCharts)[0]) => (c.findings[0].evidence = ['missing']),
      (c: (typeof feedCharts)[0]) => (c.findings[0].claim!.date = '2025-08-02'),
      (c: (typeof feedCharts)[0]) => (c.documents[0].date = '2026-02-29'),
      (c: (typeof feedCharts)[0]) => (c.documents[1].id = c.documents[0].id),
      (c: (typeof feedCharts)[0]) => (c.findings[1].id = c.findings[0].id),
      (c: (typeof feedCharts)[0]) => (c.dob = '1982-01-01'),
      (c: (typeof feedCharts)[0]) => (c.findings[0].claim!.eligible = false),
      (c: (typeof feedCharts)[0]) => c.findings[0].evidence.push(c.findings[0].evidence[0]),
      (c: (typeof feedCharts)[0]) => (c.documents[0].sections[0].lines[0].excerpt = 'missing excerpt'),
      (c: (typeof feedCharts)[0]) =>
        (c.documents[0].sections[0].lines[0].mentions = [{ code: 'J44.9', phrase: 'altered excerpt' }]),
      (c: (typeof feedCharts)[0]) => (c.documents[0].sections[0].columns = ['Test', 'Result']),
    ]) {
      const incoming = structuredClone(feedCharts[0])
      alter(incoming)
      expect(() => parsePacket(packet([incoming]))).toThrow()
    }
  })
  it('makes prospective questions only for the legacy Mock EMR adapter', () => {
    const r = raw(mockExample),
      c = r.packet.charts[0]
    expect(r.source).toBe('Mock EMR')
    expect(c.findings.map((f) => f.code)).toEqual(['I50.32'])
    expect(c.findings[0].bucket).toBe('cdi')
    expect(blocked(c, c.findings[0], 'Add to claim')).toBeTruthy()
    expect(c.documents.map((d) => d.kind)).toEqual(
      expect.arrayContaining(['Notes', 'History', 'Labs', 'Medications', 'Vitals']),
    )
    expect(c.documents[0].encounter?.vitals).toEqual(['128/76', '75', '98%', '25.8'])
    expect(c.documents[0].eligibility).toBeUndefined()
    for (const kind of ['Medications', 'Labs', 'Vitals'])
      expect(c.documents.find((d) => d.kind === kind)?.sections[0].columns?.length).toBeGreaterThan(2)
    expect(() => fromMock({ ...mockExample, problems: [] })).toThrow(/chronic/)
  })
  it('requires a test-labelled, single-patient R4 collection with linked records', () => {
    const r = raw(fhirExample),
      c = r.packet.charts[0]
    expect(r.source).toBe('FHIR R4')
    expect(c.findings[0].code).toBe('J44.9')
    expect(c.nextVisit).toBe('2026-12-30')
    expect(() => fromFhir({ ...fhirExample, meta: { security: [] } })).toThrow(/HTEST/)
    const { entry } = fhirExample
    expect(() => fromFhir({ ...fhirExample, entry: [...entry, entry[0]] })).toThrow(/exactly one/)
    expect(() =>
      fromFhir({
        ...fhirExample,
        entry: [...entry, { resource: { ...entry[1].resource, subject: { reference: 'Patient/another' } } }],
      }),
    ).toThrow(/every resource/)
  })
  it('validates dates and member matches before applying any schedule changes', () => {
    const s = initial()
    const value = csv([
      ['memberId', 'date'],
      [baseCharts[0].memberId, '2027-01-12'],
    ])
    expect(readSchedule(value, s)).toEqual([{ memberId: 'MBR-104832', date: '2027-01-12' }])
    expect(() => readSchedule(value + 'MBR-104832,2027-03-05', s)).toThrow(/Duplicate/)
    expect(() => readSchedule(value + 'invalid,2027-03-05', s)).toThrow(/No CY/)
    expect(() => readSchedule(value.replace('2027-01-12', '2026-12-25'), s)).toThrow(/upcoming/)
    expect(() => readSchedule('memberID,Date,extra', s)).toThrow(/header/)
  })
  it('quotes CSV cells and neutralizes spreadsheet formulas', () => {
    const out = csv([['  =A1', '+SUM(A1)', 'a,b', 'a"b', -5.4]])
    expect(out).toContain("'  =A1")
    expect(out).toContain("'+SUM(A1)")
    expect(out).toContain('"a""b"')
    expect(out).toContain('"-5.4"')
  })
})
