import { describe, it, expect } from 'vitest'
import {
  BUILTIN_MACHINE_SEEDS,
  buildHammerStrengthProfile,
  cleanVideoLinks,
  codesForExercise,
  exerciseIdsForCode,
  extractMachineCode,
  isValidMachineCode,
  lfconnectQrUrl,
  lookupMachineCode,
  preferredExerciseId,
  videosForExercise,
  withExVideos,
  withMachineCode,
  withMachinePref,
  withoutMachineCode,
} from './machine-codes.ts'

describe('extractMachineCode', () => {
  it('extracts codes from full lfconnect URLs and normalizes case', () => {
    expect(extractMachineCode('https://lfconnect.com/q?t=s&m=hssp')).toBe('hssp')
    expect(extractMachineCode('http://lfconnect.com/q?t=s&m=ISHAA&x=1')).toBe('ishaa')
    expect(extractMachineCode('https://prod-qmobileapp.lfconnect.com/q?m=HSFLY')).toBe('hsfly')
    expect(extractMachineCode('lfconnect.com/q?t=s&m=hspd')).toBe('hspd')
  })

  it('ignores bare codes unless allowBare is enabled (preserves EAN barcode handling)', () => {
    expect(extractMachineCode('hssp')).toBeNull()
    expect(extractMachineCode('4006381333931')).toBeNull()
    expect(extractMachineCode('  HSSP  ', { allowBare: true })).toBe('hssp')
    expect(extractMachineCode('a', { allowBare: true })).toBeNull()
    expect(extractMachineCode('hs-sp', { allowBare: true })).toBeNull()
  })

  it('rejects unrelated URLs', () => {
    expect(extractMachineCode('https://www.youtube.com/watch?v=MjVDrYPD7Rs')).toBeNull()
    expect(extractMachineCode('https://opengym.ch/nfc?ex=0025')).toBeNull()
    expect(extractMachineCode('')).toBeNull()
  })

  it('validates boundaries and builds canonical QR links', () => {
    expect(isValidMachineCode('a1')).toBe(true)
    expect(isValidMachineCode('a'.repeat(16))).toBe(true)
    expect(isValidMachineCode('a'.repeat(17))).toBe(false)
    expect(lfconnectQrUrl('HSSP')).toBe('https://lfconnect.com/q?t=s&m=hssp')
  })
})

describe('machine code catalog lookup & preferences', () => {
  const sampleExercises = [
    { id: '0603', n: 'lever shoulder press' },
    { id: '0602', n: 'lever seated reverse fly' },
    { id: '0596', n: 'lever seated fly' },
    { id: '0598', n: 'lever seated hip adduction' },
    { id: '0597', n: 'lever seated hip abduction' },
    { id: 'custom1', n: 'Hammer Strength Plate Loaded Row' },
  ]

  it('resolves built-in single and shared codes without modifying catalogue files', () => {
    expect(BUILTIN_MACHINE_SEEDS.length).toBeGreaterThanOrEqual(18)

    const single = lookupMachineCode({}, 'HSSP', sampleExercises)
    expect(single.kind).toBe('single')
    expect(single.matches.map(m => m.id)).toEqual(['0603'])

    const shared = lookupMachineCode({}, 'hsfly', sampleExercises)
    expect(shared.kind).toBe('multiple')
    expect(shared.matches.map(m => m.id)).toEqual(['0596', '0602'])
    expect(shared.preferredId).toBe('0596')
  })

  it('remembers shared-code preference and supports linking/unlinking custom codes', () => {
    const prefs = withMachinePref({}, 'hsfly', '0602', 1000)
    expect(preferredExerciseId({ machinePrefs: prefs }, 'HSFLY')).toBe('0602')

    const res = lookupMachineCode({ machinePrefs: prefs }, 'hsfly', sampleExercises)
    expect(res.preferredId).toBe('0602')

    const added = withMachineCode({}, 'hsrow', 'custom1', 2000)
    expect(exerciseIdsForCode({ machineCodes: added }, 'hsrow')).toEqual(['custom1'])
    expect(codesForExercise({ machineCodes: added }, 'custom1')).toEqual(['hsrow'])

    const removed = withoutMachineCode({ machineCodes: added }, 'hsrow', 'custom1', 3000)
    expect(exerciseIdsForCode({ machineCodes: removed }, 'hsrow')).toEqual([])
  })
})

describe('exercise form video links & presets', () => {
  it('exposes seeded YouTube links including timestamped standing hip links', () => {
    expect(videosForExercise({}, { id: '0603' })).toEqual([
      { url: 'https://www.youtube.com/watch?v=MjVDrYPD7Rs' },
    ])
    expect(videosForExercise({}, { id: '0598' })).toEqual([
      { url: 'https://m.youtube.com/watch?v=22VZTO7JIII' },
      { url: 'https://youtu.be/7nazTC6EshM?t=48', label: 'Hammer Strength Hip & Glute (Adduction)' },
    ])
    expect(videosForExercise({}, { id: '1031' })).toEqual([
      { url: 'https://m.youtube.com/watch?v=7nazTC6EshM' },
      { url: 'https://youtu.be/7nazTC6EshM?t=26', label: 'Hammer Strength Hip & Glute (Extension)' },
    ])
    expect(exerciseIdsForCode({}, 'hshg')).toEqual(['1031'])
  })

  it('supports user overrides including clearing all videos', () => {
    const updated = withExVideos({}, '0603', [
      { url: 'https://youtu.be/MjVDrYPD7Rs', label: 'Official' },
      { url: 'youtube.com/watch?v=3_PZBozhZJg', label: 'Alt angle' },
    ], 1000)
    expect(videosForExercise({ exVideos: updated }, { id: '0603' })).toHaveLength(2)

    const cleared = withExVideos(updated, '0603', [], 2000)
    expect(videosForExercise({ exVideos: cleared }, { id: '0603' })).toEqual([])
    expect(cleanVideoLinks([{ url: 'not a url' }])).toEqual([])
  })

  it('builds a valid Life Fitness / Hammer Strength gym profile', () => {
    const p = buildHammerStrengthProfile('hs1')
    expect(p.id).toBe('hs1')
    expect(p.machines).toContain('pec-deck')
    expect(p.machines).toContain('hip-abduction')
  })
})
