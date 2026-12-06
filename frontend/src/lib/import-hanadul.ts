// Converter & helpers for importing hanadul (하나 둘) backup JSON exports into openGym.
//
// Maps hanadul exercise names and lfconnect QR codes onto openGym's built-in 5,632-exercise
// catalogue (falling back to unknown names so parseWorkoutRows creates custom exercises only
// when no catalogue match exists).
import { exerciseIdsForCode } from './machine-codes.ts'

export interface HanadulExercise {
  id?: string
  name?: string
  lfconnectCode?: string | null
  videoURL?: string | null
  notes?: string | null
  defaultSets?: number | null
  defaultReps?: number | null
}

export interface HanadulTemplateSlot {
  id?: string
  exerciseID?: string
  order?: number
}

export interface HanadulTemplate {
  id?: string
  name?: string
  order?: number
  slots?: HanadulTemplateSlot[]
}

export interface HanadulSet {
  done?: boolean
  reps?: number | null
  weight?: number | null
  unit?: string | null
  completedAt?: string | null
  order?: number
}

export interface HanadulSessionExercise {
  id?: string
  exerciseID?: string
  exerciseName?: string
  sets?: HanadulSet[]
  targetSets?: number | null
  targetReps?: number | null
  order?: number
}

export interface HanadulSession {
  id?: string
  date?: string | null
  startedAt?: string | null
  duration?: number | null
  completed?: boolean
  templateName?: string | null
  unit?: string | null
  exercises?: HanadulSessionExercise[]
}

export interface HanadulBackup {
  app: 'hanadul'
  exportVersion?: number
  exportedAt?: string
  settings?: {
    defaultUnit?: string
    poolMeters?: number
    restSeconds?: number
    showDualUnits?: boolean
  }
  exercises: HanadulExercise[]
  templates?: HanadulTemplate[]
  sessions: HanadulSession[]
  cardio?: Array<{
    id?: string
    date?: string
    loggedAt?: string
    kind?: string
    amount?: number
  }>
}

/** Curated map from normalized hanadul exercise names to openGym catalogue IDs. */
export const HANADUL_NAME_TO_EX_ID: Readonly<Record<string, string>> = {
  'shoulder press': '0603',
  'lateral raise': '0584',
  'lat pulldown': '1870',
  'triceps extension': '0607',
  'bicep curl': '0575',
  'back extension': '0573',
  'crunch': '1452',
  'rear delt fly': '0602',
  'pec fly': '0596',
  'chest press': '0577',
  'leg curl': '0599',
  'leg extension': '0585',
  'hip adduction': '0598',
  'hip abduction': '0597',
  'hip extension': '1031',
  'hip & glute': '1031',
  'hip flexion': '8191',
  'hip abduction (machine)': '1034',
  'hip adduction (machine)': '1035',
  'row': '1350',
  'seated calf raise': '0594',
  'goblet squat': '1760',
  'dumbbell bench press': '0289',
  'one-arm dumbbell row': '0293',
  'seated dumbbell shoulder press': '0405',
  'dumbbell romanian deadlift': '1459',
  "farmer's carry": '2917',
  'farmers carry': '2917',
  'dumbbell curl': '0294',
  'overhead triceps extension': '2188',
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === 'object' && !Array.isArray(v)

const normName = (name: string | null | undefined): string =>
  String(name || '')
    .toLowerCase()
    .replace(/\u2019/g, "'")
    .replace(/\s+/g, ' ')
    .trim()

/** Type guard for hanadul backup JSON objects. */
export function isHanadulJson(o: unknown): o is HanadulBackup {
  return (
    isObj(o) &&
    o.app === 'hanadul' &&
    Array.isArray(o.exercises) &&
    Array.isArray(o.sessions)
  )
}

/**
 * Resolves a hanadul exercise (name + optional lfconnect code) to an openGym catalogue ID,
 * returning null if no deterministic mapping exists.
 */
export function resolveHanadulCatalogueId(ex: {
  name?: string | null
  lfconnectCode?: string | null
}): string | null {
  const byName = HANADUL_NAME_TO_EX_ID[normName(ex.name)]
  if (byName) return byName

  const code = String(ex.lfconnectCode || '').trim().toLowerCase()
  if (code) {
    const ids = exerciseIdsForCode({}, code)
    if (ids.length === 1 && ids[0]) return ids[0]
  }
  return null
}

/** Catalogue lookup key (`exIdx[id].n`) so `parseWorkoutRows` & `routineResolver` resolve cleanly. */
export function hanadulMatchName(
  ex: { name?: string | null; lfconnectCode?: string | null },
  exIdx: Readonly<Record<string, { n?: string } | undefined>>
): string {
  const id = resolveHanadulCatalogueId(ex)
  if (!id) return ''
  const entry = exIdx[id]
  return entry?.n ? String(entry.n) : ''
}

export interface HanadulRowInput {
  date: string
  endTime: string
  session: string
  workoutName: string
  exercise: string
  matchName: string
  weight: number | string
  weightUnit: string
  reps: number | string
}

/** Converts hanadul workout sessions into rows consumable by `parseWorkoutRows`. */
export function extractHanadulWorkoutRows(
  backup: HanadulBackup,
  exIdx: Readonly<Record<string, { n?: string } | undefined>>,
  formatStamp: (msOrIso: string | number) => string
): { rows: HanadulRowInput[]; skipped: number } {
  const byId = new Map<string, HanadulExercise>()
  for (const ex of backup.exercises) {
    if (ex && typeof ex.id === 'string') byId.set(ex.id, ex)
  }

  const defaultUnit =
    backup.settings?.defaultUnit === 'kg' || backup.settings?.defaultUnit === 'lb'
      ? backup.settings.defaultUnit
      : ''

  const rows: HanadulRowInput[] = []
  let skipped = 0

  for (let i = 0; i < backup.sessions.length; i++) {
    const sess = backup.sessions[i]
    if (!sess || !Array.isArray(sess.exercises)) {
      skipped++
      continue
    }
    const rawStart = sess.startedAt || sess.date || ''
    const startMs = Date.parse(String(rawStart))
    if (!Number.isFinite(startMs)) {
      skipped++
      continue
    }
    const start = formatStamp(startMs)
    if (!start) {
      skipped++
      continue
    }
    const durSec = typeof sess.duration === 'number' && Number.isFinite(sess.duration) && sess.duration > 0 ? sess.duration : 0
    const endTime = durSec > 0 ? formatStamp(startMs + durSec * 1000) : ''
    const sessionKey = String(sess.id || `hanadul-${i}-${startMs}`)
    const workoutName = String(sess.templateName || 'Workout').trim() || 'Workout'
    const sessUnit = sess.unit === 'kg' || sess.unit === 'lb' ? sess.unit : defaultUnit

    for (const exEntry of sess.exercises) {
      if (!exEntry || !Array.isArray(exEntry.sets)) continue
      const def = typeof exEntry.exerciseID === 'string' ? byId.get(exEntry.exerciseID) : undefined
      const exercise = String(exEntry.exerciseName || def?.name || '').trim()
      if (!exercise) {
        skipped++
        continue
      }
      const matchName = hanadulMatchName(
        { name: exercise, lfconnectCode: def?.lfconnectCode },
        exIdx
      )

      const sortedSets = exEntry.sets.slice().sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0))
      for (const s of sortedSets) {
        if (!s || s.done === false) continue
        const reps = typeof s.reps === 'number' && Number.isFinite(s.reps) ? s.reps : 0
        const weight = typeof s.weight === 'number' && Number.isFinite(s.weight) ? s.weight : 0
        if (reps <= 0 && weight <= 0) continue
        const weightUnit = s.unit === 'kg' || s.unit === 'lb' ? s.unit : sessUnit
        rows.push({
          date: start,
          endTime,
          session: sessionKey,
          workoutName,
          exercise,
          matchName,
          weight,
          weightUnit,
          reps,
        })
      }
    }
  }

  return { rows, skipped }
}

export interface HanadulExtractedTemplate {
  importKey: string
  name: string
  exercises: Array<{
    name: string
    matchName: string
    sets: number
    reps: number
  }>
}

/** Extracts deduplicated hanadul templates cleanly ready for `routineResolver`. */
export function extractHanadulTemplates(
  backup: HanadulBackup,
  exIdx: Readonly<Record<string, { n?: string } | undefined>>
): HanadulExtractedTemplate[] {
  const byId = new Map<string, HanadulExercise>()
  for (const ex of backup.exercises) {
    if (ex && typeof ex.id === 'string') byId.set(ex.id, ex)
  }

  const out: HanadulExtractedTemplate[] = []
  const templates = Array.isArray(backup.templates) ? backup.templates.slice().sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0)) : []

  for (const tpl of templates) {
    if (!tpl || !Array.isArray(tpl.slots)) continue
    const name = String(tpl.name || '').trim()
    if (!name) continue

    const seenKeys = new Set<string>()
    const exercises: HanadulExtractedTemplate['exercises'] = []
    const sortedSlots = tpl.slots.slice().sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0))

    for (const slot of sortedSlots) {
      if (!slot || typeof slot.exerciseID !== 'string') continue
      const ex = byId.get(slot.exerciseID)
      if (!ex?.name) continue

      const catId = resolveHanadulCatalogueId(ex)
      const dedupeKey = catId || normName(ex.name)
      if (seenKeys.has(dedupeKey)) continue
      seenKeys.add(dedupeKey)

      const sets = typeof ex.defaultSets === 'number' && ex.defaultSets > 0 ? Math.min(20, Math.round(ex.defaultSets)) : 3
      const reps = typeof ex.defaultReps === 'number' && ex.defaultReps > 0 ? Math.min(200, Math.round(ex.defaultReps)) : 12
      exercises.push({
        name: String(ex.name).trim(),
        matchName: hanadulMatchName(ex, exIdx),
        sets,
        reps,
      })
    }

    if (exercises.length > 0) {
      out.push({
        importKey: 'hanadul|' + String(tpl.id || name).trim(),
        name: name.slice(0, 80),
        exercises,
      })
    }
  }

  return out
}
