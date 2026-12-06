// Life Fitness / Hammer Strength machine codes, QR parsing, shared-code disambiguation,
// multi-video form links, and gym equipment presets (ported from hanadul).
//
// Everything maps onto openGym's existing 5,632-exercise catalogue (lib/exercises.js) or user
// custom exercises, and stores user edits in stamped maps (S.machineCodes, S.machinePrefs,
// S.exVideos) so field-level sync (lib/sync-merge.js) works across devices without touching
// catalogue/ JSON files.
import type { State } from '../types/model.ts'

export interface MachineSeed {
  exId: string
  code?: string
  machineName?: string
  brand: string
  videos?: VideoLink[]
}

export interface VideoLink {
  url: string
  label?: string
}

export interface MachineCodeEntry {
  exIds: string[]
  _ts?: number
}

export interface MachinePrefEntry {
  exId: string | null
  _ts?: number
}

export interface ExVideosEntry {
  links: VideoLink[]
  _ts?: number
}

export interface ExerciseLike {
  id: string
  n?: string
  url?: string
  [key: string]: unknown
}

export interface MachineLookupResult<T extends ExerciseLike = ExerciseLike> {
  kind: 'single' | 'multiple' | 'unknown'
  code: string
  matches: T[]
  preferredId: string | null
}

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/**
 * Curated Life Fitness / Hammer Strength floor mapping (ported from hanadul SeedData.swift)
 * onto openGym's 5,632-exercise catalogue IDs.
 */
export const BUILTIN_MACHINE_SEEDS: readonly MachineSeed[] = [
  { exId: '0603', code: 'hssp', machineName: 'Shoulder Press', brand: 'Hammer Strength', videos: [{ url: 'https://www.youtube.com/watch?v=MjVDrYPD7Rs' }] },
  { exId: '0584', code: 'hslr', machineName: 'Lateral Raise', brand: 'Hammer Strength', videos: [{ url: 'https://m.youtube.com/watch?v=tavibkNpZLI' }] },
  { exId: '1870', code: 'hspd', machineName: 'Lat Pulldown', brand: 'Hammer Strength', videos: [{ url: 'https://m.youtube.com/watch?v=NAIEnMjN-6w' }] },
  { exId: '0607', code: 'hste', machineName: 'Triceps Extension', brand: 'Hammer Strength', videos: [{ url: 'https://m.youtube.com/watch?v=_JoblP7fggo' }] },
  { exId: '0575', code: 'hsbc', machineName: 'Bicep Curl', brand: 'Hammer Strength', videos: [{ url: 'https://m.youtube.com/watch?v=rwo-3PTM8U4' }] },
  { exId: '0573', code: 'hsbe', machineName: 'Back Extension', brand: 'Hammer Strength', videos: [{ url: 'https://m.youtube.com/watch?v=4sla2xidkD0' }] },
  { exId: '1452', code: 'hsabc', machineName: 'Crunch', brand: 'Hammer Strength', videos: [{ url: 'https://m.youtube.com/watch?v=yUHmHlVdVqM' }] },
  { exId: '0602', code: 'hsfly', machineName: 'Rear Delt Fly', brand: 'Hammer Strength', videos: [{ url: 'https://m.youtube.com/watch?v=sAeDw6xhFFw' }] },
  { exId: '0596', code: 'hsfly', machineName: 'Pec Fly', brand: 'Hammer Strength', videos: [{ url: 'https://m.youtube.com/watch?v=sAeDw6xhFFw' }] },
  { exId: '0577', code: 'hscp', machineName: 'Chest Press', brand: 'Hammer Strength', videos: [{ url: 'https://m.youtube.com/watch?v=tzudm_FA4ew' }] },
  { exId: '0599', code: 'hslc', machineName: 'Leg Curl', brand: 'Hammer Strength', videos: [{ url: 'https://m.youtube.com/watch?v=SiwJ_T62l9c' }] },
  { exId: '0585', code: 'hsle', machineName: 'Leg Extension', brand: 'Hammer Strength', videos: [{ url: 'https://m.youtube.com/watch?v=MpEydcQ1oDw' }] },
  { exId: '0598', code: 'ishaa', machineName: 'Hip Adduction', brand: 'Life Fitness Insignia', videos: [{ url: 'https://m.youtube.com/watch?v=22VZTO7JIII' }, { url: 'https://youtu.be/7nazTC6EshM?t=48', label: 'Hammer Strength Hip & Glute (Adduction)' }] },
  { exId: '0597', code: 'ishaa', machineName: 'Hip Abduction', brand: 'Life Fitness Insignia', videos: [{ url: 'https://m.youtube.com/watch?v=22VZTO7JIII' }, { url: 'https://youtu.be/7nazTC6EshM?t=71', label: 'Hammer Strength Hip & Glute (Abduction)' }] },
  { exId: '8191', machineName: 'Hip Flexion', brand: 'Hammer Strength', videos: [{ url: 'https://youtu.be/7nazTC6EshM?t=9', label: 'Hammer Strength Hip & Glute (Flexion)' }] },
  { exId: '1031', code: 'hshg', machineName: 'Hip Extension', brand: 'Hammer Strength', videos: [{ url: 'https://m.youtube.com/watch?v=7nazTC6EshM' }, { url: 'https://youtu.be/7nazTC6EshM?t=26', label: 'Hammer Strength Hip & Glute (Extension)' }] },
  { exId: '1034', machineName: 'Hip Abduction (Machine)', brand: 'Hammer Strength' },
  { exId: '1035', machineName: 'Hip Adduction (Machine)', brand: 'Hammer Strength' },
  { exId: '1350', machineName: 'Seated Row', brand: 'Hammer Strength', videos: [{ url: 'https://www.youtube.com/watch?v=3_PZBozhZJg' }] },
  { exId: '0594', machineName: 'Seated Calf Raise', brand: 'Hammer Strength', videos: [{ url: 'https://www.youtube.com/watch?v=jBfUVMtFvpk' }] },
]

/** Machine kinds from lib/machine-kinds.js covered by the Life Fitness / Hammer Strength floor. */
export const HAMMER_STRENGTH_MACHINE_KINDS: readonly string[] = [
  'shoulder-press',
  'lateral-raise',
  'lat-pulldown',
  'triceps-machine',
  'biceps-curl',
  'back-extension',
  'ab-machine',
  'pec-deck',
  'chest-press',
  'leg-curl',
  'leg-extension',
  'hip-abduction',
  'glute-machine',
  'seated-row',
  'calf-raise',
]

export const HAMMER_STRENGTH_BASE_EQUIPMENT: readonly string[] = [
  'body weight',
  'dumbbell',
  'cable',
  'leverage machine',
  'bench',
  'adjustable bench',
]

const SEED_BY_CODE = new Map<string, string[]>()
const SEED_VIDEOS = new Map<string, VideoLink[]>()
const SEED_BY_EX = new Map<string, MachineSeed>()

for (const seed of BUILTIN_MACHINE_SEEDS) {
  SEED_BY_EX.set(seed.exId, seed)
  if (seed.code) {
    const code = seed.code.toLowerCase()
    const list = SEED_BY_CODE.get(code) || []
    if (!list.includes(seed.exId)) list.push(seed.exId)
    SEED_BY_CODE.set(code, list)
  }
  if (seed.videos?.length) {
    SEED_VIDEOS.set(seed.exId, seed.videos.map(v => ({ ...v })))
  }
}

/** 2-16 ASCII alphanumeric code (e.g. `hssp`, `hsfly`, `ishaa`). */
export function isValidMachineCode(candidate: unknown): boolean {
  if (typeof candidate !== 'string') return false
  const trimmed = candidate.trim()
  if (trimmed.length < 2 || trimmed.length > 16) return false
  return /^[A-Za-z0-9]+$/.test(trimmed)
}

/** Canonical Life Fitness QR URL for a normalized machine code. */
export function lfconnectQrUrl(code: string): string {
  return `https://lfconnect.com/q?t=s&m=${encodeURIComponent(code.trim().toLowerCase())}`
}

const LFCONNECT_HOSTS = new Set(['lfconnect.com', 'www.lfconnect.com', 'prod-qmobileapp.lfconnect.com'])

/**
 * Extracts a lowercase Life Fitness machine code from an LFconnect QR URL
 * (`https://lfconnect.com/q?t=s&m=hssp`), or from a bare code when `allowBare` is true.
 * Returns null when the input is not a recognized machine code.
 */
export function extractMachineCode(
  raw: unknown,
  { allowBare = false }: { allowBare?: boolean } = {}
): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed) return null

  const candidateUrl = /^(?:www\.|prod-qmobileapp\.)?lfconnect\.com\//i.test(trimmed)
    ? `https://${trimmed}`
    : trimmed

  if (/^https?:\/\//i.test(candidateUrl)) {
    try {
      const u = new URL(candidateUrl)
      const host = u.hostname.toLowerCase()
      if (!LFCONNECT_HOSTS.has(host)) return null
      for (const [key, value] of u.searchParams.entries()) {
        if (key.toLowerCase() === 'm' && isValidMachineCode(value)) {
          return value.toLowerCase()
        }
      }
      return null
    } catch {
      return null
    }
  }

  if (!allowBare) return null
  return isValidMachineCode(trimmed) ? trimmed.toLowerCase() : null
}

/** Effective exercise IDs linked to `code` (user map overrides built-in seeds for that code). */
export function exerciseIdsForCode(S: Partial<State> | null | undefined, code: string): string[] {
  const norm = code.trim().toLowerCase()
  if (!isValidMachineCode(norm)) return []
  const userMap = isMap(S?.machineCodes) ? (S?.machineCodes as Record<string, MachineCodeEntry>) : null
  if (userMap && Object.prototype.hasOwnProperty.call(userMap, norm)) {
    const entry = userMap[norm]
    if (isMap(entry) && Array.isArray(entry.exIds)) {
      return [...new Set(entry.exIds.filter((id): id is string => typeof id === 'string' && id.length > 0))]
    }
    return []
  }
  return [...(SEED_BY_CODE.get(norm) || [])]
}

/** All machine codes linked to `exId`, sorted alphabetically. */
export function codesForExercise(S: Partial<State> | null | undefined, exId: string): string[] {
  if (!exId) return []
  const userMap = isMap(S?.machineCodes) ? (S?.machineCodes as Record<string, MachineCodeEntry>) : {}
  const codes = new Set<string>()
  for (const [code, ids] of SEED_BY_CODE.entries()) {
    if (!Object.prototype.hasOwnProperty.call(userMap, code) && ids.includes(exId)) {
      codes.add(code)
    }
  }
  for (const [code, entry] of Object.entries(userMap)) {
    if (isMap(entry) && Array.isArray(entry.exIds) && entry.exIds.includes(exId) && isValidMachineCode(code)) {
      codes.add(code.toLowerCase())
    }
  }
  return [...codes].sort()
}

/** Preferred exercise ID remembered when a shared code (`hsfly`, `ishaa`) maps to 2+ machines. */
export function preferredExerciseId(S: Partial<State> | null | undefined, code: string): string | null {
  const norm = code.trim().toLowerCase()
  const prefs = isMap(S?.machinePrefs) ? (S?.machinePrefs as Record<string, MachinePrefEntry>) : null
  const pref = prefs?.[norm]
  const exId = isMap(pref) && typeof pref.exId === 'string' ? pref.exId : null
  return exId || null
}

/** Resolves a machine code against `exercises` (catalogue + custom). */
export function lookupMachineCode<T extends ExerciseLike>(
  S: Partial<State> | null | undefined,
  code: string,
  exercises: readonly T[]
): MachineLookupResult<T> {
  const norm = code.trim().toLowerCase()
  const ids = exerciseIdsForCode(S, norm)
  const byId = new Map<string, T>()
  for (const ex of exercises) {
    if (ex?.id) byId.set(ex.id, ex)
  }
  const matches = ids
    .map(id => byId.get(id))
    .filter((ex): ex is T => !!ex)
    .sort((a, b) => String(a.n || '').localeCompare(String(b.n || '')))

  const pref = preferredExerciseId(S, norm)
  const preferredId = pref && matches.some(m => m.id === pref) ? pref : (matches[0]?.id ?? null)

  if (matches.length === 1) return { kind: 'single', code: norm, matches, preferredId }
  if (matches.length > 1) return { kind: 'multiple', code: norm, matches, preferredId }
  return { kind: 'unknown', code: norm, matches: [], preferredId: null }
}

/** Returns a new `S.machineCodes` map linking `exId` to `code`, stamped `now`. */
export function withMachineCode(
  S: Partial<State> | null | undefined,
  code: string,
  exId: string,
  now = Date.now()
): Record<string, MachineCodeEntry> {
  const norm = code.trim().toLowerCase()
  const prev = isMap(S?.machineCodes) ? (S?.machineCodes as Record<string, MachineCodeEntry>) : {}
  if (!isValidMachineCode(norm) || !exId) return { ...prev }
  const current = exerciseIdsForCode(S, norm)
  const exIds = current.includes(exId) ? current : [...current, exId]
  return { ...prev, [norm]: { exIds, _ts: now } }
}

/** Returns a new `S.machineCodes` map with `exId` unlinked from `code`, stamped `now`. */
export function withoutMachineCode(
  S: Partial<State> | null | undefined,
  code: string,
  exId: string,
  now = Date.now()
): Record<string, MachineCodeEntry> {
  const norm = code.trim().toLowerCase()
  const prev = isMap(S?.machineCodes) ? (S?.machineCodes as Record<string, MachineCodeEntry>) : {}
  if (!isValidMachineCode(norm) || !exId) return { ...prev }
  const exIds = exerciseIdsForCode(S, norm).filter(id => id !== exId)
  return { ...prev, [norm]: { exIds, _ts: now } }
}

/** Returns a new `S.machinePrefs` map remembering `exId` for shared `code`, stamped `now`. */
export function withMachinePref(
  map: unknown,
  code: string,
  exId: string | null,
  now = Date.now()
): Record<string, MachinePrefEntry> {
  const prev = isMap(map) ? (map as Record<string, MachinePrefEntry>) : {}
  const norm = code.trim().toLowerCase()
  if (!isValidMachineCode(norm)) return { ...prev }
  return { ...prev, [norm]: { exId: exId || null, _ts: now } }
}

/** Cleans and validates a list of external video links (YouTube / http(s)). */
export function cleanVideoLinks(links: readonly VideoLink[] | null | undefined): VideoLink[] {
  if (!Array.isArray(links)) return []
  const out: VideoLink[] = []
  const seen = new Set<string>()
  for (const item of links) {
    if (!item || typeof item.url !== 'string') continue
    const rawUrl = item.url.trim()
    if (!rawUrl) continue
    const withScheme = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`
    let parsed: URL
    try {
      parsed = new URL(withScheme)
    } catch {
      continue
    }
    if (!['https:', 'http:'].includes(parsed.protocol)) continue
    const url = parsed.toString()
    if (seen.has(url)) continue
    seen.add(url)
    const label = typeof item.label === 'string' ? item.label.trim().slice(0, 80) : ''
    out.push(label ? { url, label } : { url })
  }
  return out
}

/** Video links for `exId`: user overrides (`S.exVideos`), else built-in seeds + custom `ex.url`. */
export function videosForExercise(
  S: Partial<State> | null | undefined,
  ex: ExerciseLike | string | null | undefined
): VideoLink[] {
  const exId = typeof ex === 'string' ? ex : ex?.id
  if (!exId) return []
  const map = isMap(S?.exVideos) ? (S?.exVideos as Record<string, ExVideosEntry>) : null
  if (map && Object.prototype.hasOwnProperty.call(map, exId)) {
    const entry = map[exId]
    if (isMap(entry) && Array.isArray(entry.links)) {
      return cleanVideoLinks(entry.links)
    }
    return []
  }
  const seeded = SEED_VIDEOS.get(exId) || []
  const customUrl = typeof ex === 'object' && typeof ex?.url === 'string' ? ex.url : ''
  return cleanVideoLinks([...seeded, ...(customUrl ? [{ url: customUrl }] : [])])
}

/** Returns a new `S.exVideos` map with `links` stored for `exId`, stamped `now`. */
export function withExVideos(
  map: unknown,
  exId: string,
  links: readonly VideoLink[],
  now = Date.now()
): Record<string, ExVideosEntry> {
  const prev = isMap(map) ? (map as Record<string, ExVideosEntry>) : {}
  if (!exId) return { ...prev }
  return { ...prev, [exId]: { links: cleanVideoLinks(links), _ts: now } }
}

/** Seed metadata for a known built-in Life Fitness / Hammer Strength exercise ID, if any. */
export function machineSeedForExercise(exId: string): MachineSeed | null {
  return SEED_BY_EX.get(exId) || null
}

/** Builds a ready-to-add Life Fitness / Hammer Strength gym profile for `S.equipProfiles`. */
export function buildHammerStrengthProfile(
  id: string,
  name = 'Life Fitness / Hammer Strength',
  now = Date.now()
) {
  return {
    id,
    name,
    equipment: [...HAMMER_STRENGTH_BASE_EQUIPMENT, 'sled machine', 'smith machine', 'assisted'],
    machines: [...HAMMER_STRENGTH_MACHINE_KINDS],
    accV: 2,
    _ts: now,
  }
}
