import { ageAt } from '../domain/risk'
import { dayOffset, type Chart } from '../domain/types'

// Authored clinical courses in the same order as the roster. Only the fictional
// fixtures use these values. Imported measurements are never filled in or changed.
type Series = [number, number, number]
const sugars: Record<number, [Series, Series]> = {
  // A1c and fasting serum glucose, newest to oldest.
  0: [
    [8.7, 8.4, 8.1],
    [186, 173, 169],
  ],
  18: [
    [8.3, 7.8, 7.6],
    [164, 152, 137],
  ],
  22: [
    [9.2, 9.6, 8.5],
    [206, 227, 181],
  ],
  33: [
    [8.5, 8.9, 9.3],
    [171, 196, 205],
  ],
  41: [
    [8.6, 7.9, 8.1],
    [177, 155, 169],
  ],
  45: [
    [9.4, 8.5, 8.2],
    [219, 191, 168],
  ],
  47: [
    [8.4, 8.2, 7.7],
    [178, 163, 148],
  ],
  52: [
    [8.1, 8.7, 8.6],
    [158, 179, 183],
  ],
  60: [
    [9.1, 8.3, 8.5],
    [202, 184, 170],
  ],
  66: [
    [8.2, 7.6, 7.9],
    [159, 144, 162],
  ],
  74: [
    [9.0, 8.9, 9.2],
    [196, 187, 209],
  ],
  77: [
    [8.9, 8.5, 7.7],
    [189, 167, 149],
  ],
  81: [
    [8.6, 8.9, 9.1],
    [179, 191, 188],
  ],
  91: [
    [9.3, 9.2, 8.6],
    [211, 205, 175],
  ],
}

const stageThree: Record<number, Series> = {
  3: [39, 41, 40],
  6: [36, 38, 41],
  8: [42, 41, 43],
  17: [37, 37, 40],
  20: [35, 36, 34],
  27: [38, 40, 40],
  31: [32, 35, 36],
  34: [41, 42, 44],
  35: [39, 37, 40],
  44: [34, 33, 35],
  53: [37, 38, 38],
  55: [40, 39, 42],
  59: [33, 34, 36],
  64: [36, 36, 37],
  67: [41, 39, 37],
  70: [34, 36, 38],
  73: [43, 42, 42],
  79: [39, 40, 38],
  85: [36, 37, 41],
  89: [32, 33, 35],
  91: [35, 34, 37],
}
const stageFour: Record<number, Series> = { 10: [22, 23, 34], 38: [27, 26, 29] }

export function observations(i: number) {
  const [a1c, glucose] = sugars[i] || [[], []]
  return {
    a1c,
    glucose,
    stageThree: stageThree[i] ?? [38, 39, 40],
    stageFour: stageFour[i] ?? [22, 23, 34],
    phq: 14 - ((i * 7) % 5),
    bmi: (40.3 + ((i * 7) % 55) / 10).toFixed(1),
    reducedEF: [31, 37, 32, 36, 34, 38, 33, 39, 30, 35][i % 10],
    ratio: (i === 0 ? 0.59 : 0.51 + ((i * 7) % 15) / 100).toFixed(2),
  }
}

// Clinical paragraphs and the corresponding result tables use the same values.
export function studyText(template: string, i: number) {
  const m = observations(i)
  const substitutions: Record<string, string | number> = {
    a1c: m.a1c[0]?.toFixed(1),
    glucoseLow: m.glucose[0] - 20,
    glucoseHigh: m.glucose[0] + 15,
    gfr3: m.stageThree[0],
    previousGfr3: m.stageThree[1],
    gfr4: m.stageFour[0],
    phq: m.phq,
    bmi: m.bmi,
    ef: m.reducedEF,
    ratio: m.ratio,
  }
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = substitutions[key]
    if (value == null || Number.isNaN(value))
      throw new Error('Missing synthetic measurement ' + key + ' for roster entry ' + i)
    return String(value)
  })
}

// Construct plausible paired serum creatinine and filtration results for the
// authored cases. Reference equations and scope are listed in docs/scoring.md.
export function kidneyPanel(c: Chart, date: string, targets: Series) {
  return targets.map((target, index) => {
    const female = c.sex === 'F'
    const age = ageAt(c.dob, dayOffset(date, -90 * index))
    const standard = 142 * 0.9938 ** age * (female ? 1.012 : 1)
    const exponent = target > standard ? (female ? -0.241 : -0.302) : -1.2
    const creatinine = (female ? 0.7 : 0.9) * (target / standard) ** (1 / exponent)
    const high = Number(creatinine.toFixed(2)) > (female ? 1.1 : 1.3)
    return {
      filtration: String(target) + (target < 60 ? ' L' : ''),
      creatinine: creatinine.toFixed(2) + (high ? ' H' : ''),
    }
  })
}
