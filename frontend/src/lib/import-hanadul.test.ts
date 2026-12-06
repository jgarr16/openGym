import { describe, it, expect } from 'vitest'
import {
  isHanadulJson,
  resolveHanadulCatalogueId,
  extractHanadulTemplates,
  type HanadulBackup,
} from './import-hanadul.ts'
import { parseImportFile, mergeImportedRoutines } from './import-apps.js'
import { mergeImport } from './import-csv.js'
import { EXIDX } from './exercises.js'

const SAMPLE_HANADUL_BACKUP: HanadulBackup = {
  app: 'hanadul',
  exportVersion: 1,
  exportedAt: '2026-12-06T08:22:00Z',
  settings: {
    defaultUnit: 'lb',
    poolMeters: 25,
    restSeconds: 90,
    showDualUnits: true,
  },
  exercises: [
    { id: 'ex-sp', name: 'Shoulder Press', lfconnectCode: 'hssp', defaultSets: 3, defaultReps: 15 },
    { id: 'ex-pf', name: 'Pec Fly', lfconnectCode: 'hsfly', defaultSets: 3, defaultReps: 15 },
    { id: 'ex-rf', name: 'Rear Delt Fly', lfconnectCode: 'hsfly', defaultSets: 3, defaultReps: 15 },
    { id: 'ex-ha', name: 'Hip Abduction', lfconnectCode: 'ishaa', defaultSets: 3, defaultReps: 15 },
    { id: 'ex-ham', name: 'Hip Abduction (Machine)', defaultSets: 3, defaultReps: 15 },
    { id: 'ex-he1', name: 'Hip Extension', lfconnectCode: 'hshg', defaultSets: 3, defaultReps: 15 },
    { id: 'ex-he2', name: 'Hip Extension', defaultSets: 3, defaultReps: 15 },
    { id: 'ex-custom', name: 'Secret Cable Thing', defaultSets: 3, defaultReps: 12 },
  ],
  templates: [
    {
      id: 'tpl-upper',
      name: 'Upper',
      order: 0,
      slots: [
        { id: 's1', exerciseID: 'ex-sp', order: 0 },
        { id: 's2', exerciseID: 'ex-pf', order: 1 },
        { id: 's3', exerciseID: 'ex-rf', order: 2 },
      ],
    },
    {
      id: 'tpl-lower',
      name: 'Lower',
      order: 1,
      slots: [
        { id: 's4', exerciseID: 'ex-ha', order: 0 },
        { id: 's5', exerciseID: 'ex-ham', order: 1 },
        { id: 's6', exerciseID: 'ex-he1', order: 2 },
        { id: 's7', exerciseID: 'ex-he2', order: 3 },
      ],
    },
  ],
  sessions: [
    {
      id: 'sess-1',
      date: '2026-10-25T15:00:00Z',
      startedAt: '2026-10-26T10:33:05Z',
      duration: 673,
      completed: true,
      templateName: 'Upper',
      unit: 'lb',
      exercises: [
        {
          id: 'se-1',
          exerciseID: 'ex-sp',
          exerciseName: 'Shoulder Press',
          sets: [
            { order: 0, done: true, weight: 50, reps: 15, unit: 'lb' },
            { order: 1, done: true, weight: 50, reps: 15, unit: 'lb' },
            { order: 2, done: false, weight: 50, reps: 15, unit: 'lb' },
          ],
        },
        {
          id: 'se-2',
          exerciseID: 'ex-custom',
          exerciseName: 'Secret Cable Thing',
          sets: [{ order: 0, done: true, weight: 40, reps: 12, unit: 'lb' }],
        },
      ],
    },
  ],
}

describe('hanadul backup importer', () => {
  it('identifies hanadul backups and maps exercises deterministically onto openGym catalogue', () => {
    expect(isHanadulJson(SAMPLE_HANADUL_BACKUP)).toBe(true)
    expect(isHanadulJson({ app: 'other', exercises: [], sessions: [] })).toBe(false)

    expect(resolveHanadulCatalogueId({ name: 'Shoulder Press', lfconnectCode: 'hssp' })).toBe('0603')
    expect(resolveHanadulCatalogueId({ name: 'Pec Fly', lfconnectCode: 'hsfly' })).toBe('0596')
    expect(resolveHanadulCatalogueId({ name: 'Rear Delt Fly', lfconnectCode: 'hsfly' })).toBe('0602')
    expect(resolveHanadulCatalogueId({ name: 'Hip Abduction', lfconnectCode: 'ishaa' })).toBe('0597')
    expect(resolveHanadulCatalogueId({ name: 'Hip Abduction (Machine)' })).toBe('1034')
    expect(resolveHanadulCatalogueId({ name: 'Hip Extension', lfconnectCode: 'hshg' })).toBe('1031')
    expect(resolveHanadulCatalogueId({ name: 'Unknown Custom Machine' })).toBeNull()
  })

  it('deduplicates repeated mapped exercises inside a template', () => {
    const tpls = extractHanadulTemplates(SAMPLE_HANADUL_BACKUP, EXIDX)
    expect(tpls).toHaveLength(2)
    expect(tpls[1]?.name).toBe('Lower')
    expect(tpls[1]?.exercises.map(e => e.name)).toEqual([
      'Hip Abduction',
      'Hip Abduction (Machine)',
      'Hip Extension',
    ])
  })

  it('parses and merges hanadul workouts and routines via parseImportFile', () => {
    const parsed = parseImportFile(JSON.stringify(SAMPLE_HANADUL_BACKUP), { unit: 'lb' }) as {
      error?: string
      source?: string
      workouts: Array<{ name: string; entries: Array<{ id: string; sets: Array<Record<string, unknown>> }> }>
      routines?: { routines: unknown[] }
      unmatchedNames?: string[]
    }
    expect(parsed.error).toBeUndefined()
    expect(parsed.source).toBe('hanadul')
    expect(parsed.workouts).toHaveLength(1)
    expect(parsed.workouts[0]?.name).toBe('Upper')
    expect(parsed.workouts[0]?.entries[0]?.id).toBe('0603')
    expect(parsed.workouts[0]?.entries[0]?.sets).toHaveLength(2)
    expect(parsed.workouts[0]?.entries[0]?.sets[0]).toMatchObject({ w: 50, r: 15, done: true })
    expect(parsed.routines?.routines).toHaveLength(2)
    expect(parsed.unmatchedNames).toEqual(['Secret Cable Thing'])

    const state: { workouts: unknown[]; routines: unknown[]; customEx: unknown[]; exWeights: Record<string, unknown> } = {
      workouts: [],
      routines: [],
      customEx: [],
      exWeights: {},
    }
    const wRes = mergeImport(state, parsed)
    const rRes = mergeImportedRoutines(state, parsed.routines)
    expect(wRes.added).toBe(1)
    expect(rRes.added).toBe(2)
    expect(state.routines).toHaveLength(2)
    expect(state.exWeights['0603']).toBeTruthy()
  })
})
