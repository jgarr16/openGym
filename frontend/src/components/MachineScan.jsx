import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t, exerciseNameFor, exerciseNameClass } from '../lib/i18n.js'
import { exerciseNameText } from '../lib/format.js'
import { allExercises } from '../lib/exercises.js'
import { api } from '../lib/api.js'
import { MOBILE } from '../lib/mobile.js'
import { offlineBuild } from '../lib/build-caps.js'
import { navToWorkout } from '../lib/nav.js'
import { scanCode, webScanner, MODULE_MISSING } from '../lib/scan.js'
import { shownText } from '../lib/scan-route.js'
import {
  extractMachineCode,
  lfconnectQrUrl,
  lookupMachineCode,
  videosForExercise,
  withExVideos,
  withMachineCode,
  withMachinePref,
} from '../lib/machine-codes.ts'
import { openExternal } from './CustomMedia.jsx'
import { Thumb } from './Media.jsx'
import CameraScan from './CameraScan.jsx'
import { addExerciseToSession } from './Nfc.jsx'
import { Button, Row, Section } from './ui.jsx'
import { customExSheet, exerciseDetailSheet, exercisePicker } from '../sheets.jsx'

const ui = () => useUI.getState()

const isLiveWorkout = S => !!S?.active && !S.active.editingWorkoutId && !S.active.backfill

async function resolveVideoIfMissing(code, ex) {
  if (offlineBuild()) return
  const store = useStore.getState()
  if (videosForExercise(store.S, ex).length > 0) return
  if (MOBILE && !store.user) return
  try {
    const res = await api(`/api/machine-video?code=${encodeURIComponent(code)}`)
    if (res?.videoUrl) {
      store.update(s => {
        if (!videosForExercise(s, ex).length) {
          s.exVideos = withExVideos(s.exVideos, ex.id, [{ url: res.videoUrl }])
        }
      })
    }
  } catch {
    // Offline or non-hosted — fallback external QR link remains available.
  }
}

export function MachineScanResultSheet({ code, close, onPickExercise }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const exercises = allExercises(S)
  const lookup = lookupMachineCode(S, code, exercises)
  const [selectedId, setSelectedId] = useState(lookup.preferredId)

  useEffect(() => {
    setSelectedId(prev => (prev && lookup.matches.some(m => m.id === prev) ? prev : lookup.preferredId))
  }, [code, lookup.preferredId, lookup.matches])

  useEffect(() => {
    if (lookup.kind === 'single' && lookup.matches[0]) {
      void resolveVideoIfMissing(code, lookup.matches[0])
    }
  }, [code, lookup.kind, lookup.matches])

  const live = isLiveWorkout(S)
  const activeEntries = Array.isArray(S?.active?.entries) ? S.active.entries : []

  const actOnExercise = ex => {
    if (lookup.kind === 'multiple') {
      update(s => { s.machinePrefs = withMachinePref(s.machinePrefs, code, ex.id) })
    }
    if (onPickExercise) {
      close()
      onPickExercise(ex)
      return
    }
    if (live) {
      const idx = activeEntries.findIndex(e => e?.id === ex.id)
      if (idx >= 0) {
        update(s => { if (s.active?.entries?.[idx]) s.active.cur = idx })
        close()
        navToWorkout()
        ui().toast(exerciseNameText(ex))
        return
      }
      const addedAt = addExerciseToSession(ex.id)
      close()
      if (addedAt >= 0) {
        navToWorkout()
        ui().toast(t('“{0}” added', exerciseNameText(ex)))
      }
      return
    }
    close()
    exerciseDetailSheet(ex)
  }

  const actionLabel = ex => {
    const name = exerciseNameText(ex)
    if (onPickExercise) return t('Select {0}', name)
    if (live) {
      const inWorkout = activeEntries.some(e => e?.id === ex.id)
      return inWorkout ? t('Jump to {0}', name) : t('Add {0} to workout', name)
    }
    return t('Open {0}', name)
  }

  const picked = lookup.matches.find(m => m.id === selectedId) || lookup.matches[0] || null

  return <>
    <div className="row between" style={{ marginBottom: 10 }}>
      <h3 style={{ margin: 0 }}>{t('Machine Scan')}</h3>
      <button type="button" className="chip on nocap" onClick={() => openExternal(lfconnectQrUrl(code))}>
        LF {code}
      </button>
    </div>

    {lookup.kind === 'single' && picked && <>
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="item" style={{ padding: 4 }}>
          <Thumb ex={picked} />
          <div className="grow">
            <div className={`tt ${exerciseNameClass(picked)}`}>{exerciseNameFor(picked)}</div>
            <div className="ss capitalize">{String(picked.tg || picked.bp || '')}{picked.eq ? ` · ${t(String(picked.eq))}` : ''}</div>
          </div>
        </div>
      </div>
      <Button variant="primary" onClick={() => actOnExercise(picked)}>{actionLabel(picked)}</Button>
      {live && !onPickExercise && (
        <Button variant="ghost" style={{ marginTop: 8 }} onClick={() => { close(); exerciseDetailSheet(picked) }}>
          {t('Open exercise details')}
        </Button>
      )}
    </>}

    {lookup.kind === 'multiple' && <>
      <div className="small muted" style={{ marginBottom: 8 }}>{t('Shared code: which machine are you on?')}</div>
      <Section>
        {lookup.matches.map(ex => (
          <Row
            key={ex.id}
            title={exerciseNameFor(ex)}
            subtitle={ex.eq ? t(String(ex.eq)) : undefined}
            accessory={ex.id === selectedId ? 'check' : 'none'}
            onClick={() => setSelectedId(ex.id)}
          />
        ))}
      </Section>
      {picked && <Button variant="primary" onClick={() => actOnExercise(picked)}>{actionLabel(picked)}</Button>}
    </>}

    {lookup.kind === 'unknown' && <>
      <div className="muted small" style={{ marginBottom: 14, lineHeight: 1.5 }}>
        {t('No exercise uses code “{0}” yet. Link it once to an exercise and future scans will jump straight to it.', code)}
      </div>
      <Button variant="primary" icon="link" onClick={() => {
        close()
        exercisePicker(ex => {
          update(s => { s.machineCodes = withMachineCode(s, code, ex.id) })
          openMachineScanResult(code, { onPickExercise })
        }, { title: t('Link code {0}', code) })
      }}>
        {t('Link to existing exercise')}
      </Button>
      <div style={{ height: 8 }} />
      <Button icon="plusCircle" onClick={() => {
        close()
        customExSheet(null, ex => {
          if (ex?.id) {
            update(s => { s.machineCodes = withMachineCode(s, code, ex.id) })
            openMachineScanResult(code, { onPickExercise })
          }
        })
      }}>
        {t('Create new exercise')}
      </Button>
      {!offlineBuild() && (
        <Button variant="ghost" icon="play" style={{ marginTop: 8 }} onClick={() => openExternal(lfconnectQrUrl(code))}>
          {t('Open Life Fitness video')}
        </Button>
      )}
    </>}
  </>
}

export function openMachineScanResult(code, opts = {}) {
  ui().openSheet(close => (
    <MachineScanResultSheet code={code} close={close} onPickExercise={opts.onPickExercise} />
  ))
}

function MachineScannerSheet({ close, onPickExercise }) {
  const [draft, setDraft] = useState('')

  const submitText = raw => {
    const code = extractMachineCode(raw, { allowBare: true })
    if (!code) {
      ui().toast(t('Could not find a machine code in “{0}”.', shownText(raw) || '?'))
      return
    }
    close()
    openMachineScanResult(code, { onPickExercise })
  }

  const startCamera = async () => {
    const openWebCam = () => ui().openSheet(camClose => (
      <CameraScan
        importPhoto
        onImportError={msg => ui().toast(msg)}
        onCancel={camClose}
        onFound={res => {
          camClose()
          if (res?.value) submitText(res.value)
        }}
      />
    ))
    if (await webScanner()) {
      openWebCam()
      return
    }
    try {
      const res = await scanCode()
      if (res?.value) submitText(res.value)
    } catch (e) {
      const msg = String(e?.message || '')
      if (msg === MODULE_MISSING) {
        openWebCam()
        return
      }
      if (msg === 'permission-denied') ui().toast(t('Camera permission is needed to scan. Enable it in Settings.'))
      else if (msg === 'unsupported') ui().toast(t('Scanning is not available on this device.'))
      else ui().toast(t('Could not start the scanner'))
    }
  }

  return <>
    <h3>{t('Scan a machine QR code')}</h3>
    <div className="muted small" style={{ marginBottom: 14, lineHeight: 1.5 }}>
      {t('Point your camera at a Life Fitness or Hammer Strength QR sticker, or enter its code below.')}
    </div>
    <Button variant="primary" icon="qr" onClick={startCamera}>{t('Scan with camera')}</Button>
    <div className="small dim" style={{ margin: '14px 0 6px' }}>{t('Or type the machine code')}</div>
    <div className="row" style={{ gap: 8 }}>
      <input
        className="input"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        placeholder={t('Machine code (e.g. hssp)')}
        autoCapitalize="none"
        autoCorrect="off"
        onKeyDown={e => { if (e.key === 'Enter' && draft.trim()) submitText(draft) }}
      />
      <Button onClick={() => submitText(draft)} disabled={!draft.trim()} style={{ flex: '0 0 auto', width: 'auto' }}>
        {t('Look up')}
      </Button>
    </div>
  </>
}

export function openMachineScannerSheet(opts = {}) {
  ui().openSheet(close => (
    <MachineScannerSheet close={close} onPickExercise={opts.onPickExercise} />
  ))
}
