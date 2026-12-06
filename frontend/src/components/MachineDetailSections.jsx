import { useState } from 'react'
import { useStore } from '../store/useStore.js'
import { useUI } from '../store/useUI.js'
import { t } from '../lib/i18n.js'
import {
  cleanVideoLinks,
  codesForExercise,
  isValidMachineCode,
  lfconnectQrUrl,
  machineSeedForExercise,
  videosForExercise,
  withExVideos,
  withMachineCode,
  withoutMachineCode,
} from '../lib/machine-codes.ts'
import { offlineBuild } from '../lib/build-caps.js'
import { openExternal } from './CustomMedia.jsx'
import { Button } from './ui.jsx'
import Icon from './Icon.jsx'

/** Machine code links & external form videos on ExerciseDetail (leaf component, no circular deps). */
export function MachineDetailSections({ ex }) {
  const S = useStore(s => s.S)
  const update = useStore(s => s.update)
  const toast = useUI(s => s.toast)

  const codes = codesForExercise(S, ex.id)
  const videos = videosForExercise(S, ex)
  const seed = machineSeedForExercise(ex.id)
  const hasVideoOverride = !!S?.exVideos && Object.prototype.hasOwnProperty.call(S.exVideos, ex.id)

  const [codeDraft, setCodeDraft] = useState('')
  const [addingCode, setAddingCode] = useState(false)
  const [addingVideo, setAddingVideo] = useState(false)
  const [videoUrl, setVideoUrl] = useState('')
  const [videoLabel, setVideoLabel] = useState('')

  const linkCode = () => {
    const clean = codeDraft.trim().toLowerCase()
    if (!isValidMachineCode(clean)) {
      toast(t('Enter a 2 to 16 character alphanumeric machine code'))
      return
    }
    update(s => { s.machineCodes = withMachineCode(s, clean, ex.id) })
    setCodeDraft('')
    setAddingCode(false)
    toast(t('Machine code linked'))
  }

  const unlinkCode = code => {
    update(s => { s.machineCodes = withoutMachineCode(s, code, ex.id) })
    toast(t('Machine code removed'))
  }

  const addVideo = () => {
    const cleaned = cleanVideoLinks([{ url: videoUrl, label: videoLabel }])
    if (!cleaned.length) {
      toast(t('That link is not a web address'))
      return
    }
    update(s => { s.exVideos = withExVideos(s.exVideos, ex.id, [...videos, ...cleaned]) })
    setVideoUrl('')
    setVideoLabel('')
    setAddingVideo(false)
    toast(t('Video saved'))
  }

  const removeVideo = url => {
    const next = videos.filter(v => v.url !== url)
    update(s => { s.exVideos = withExVideos(s.exVideos, ex.id, next) })
  }

  return <>
    <h4 className="sec">{t('Life Fitness machine')}</h4>
    {seed?.brand && <div className="small muted" style={{ marginBottom: 6 }}>{seed.brand}{seed.machineName ? ` · ${seed.machineName}` : ''}</div>}
    <div className="chips" style={{ flexWrap: 'wrap', marginBottom: 8 }}>
      {codes.map(code => (
        <span key={code} className="chip on nocap" style={{ gap: 6 }}>
          <button type="button" onClick={() => openExternal(lfconnectQrUrl(code))}
            style={{ background: 'none', border: 0, color: 'inherit', font: 'inherit', padding: 0, cursor: 'pointer' }}>
            LF {code}
          </button>
          <button type="button" aria-label={t('Remove machine code {0}', code)} onClick={() => unlinkCode(code)}
            style={{ background: 'none', border: 0, color: 'inherit', padding: '0 2px', cursor: 'pointer', display: 'inline-flex' }}>
            <Icon name="xmark" />
          </button>
        </span>
      ))}
      {!addingCode && (
        <button type="button" className="chip nocap" onClick={() => setAddingCode(true)}>
          <Icon name="plus" /> {codes.length ? t('Add machine code') : t('Link machine code')}
        </button>
      )}
    </div>
    {addingCode && (
      <div className="row" style={{ gap: 8, marginBottom: 10 }}>
        <input
          className="input"
          value={codeDraft}
          onChange={e => setCodeDraft(e.target.value)}
          placeholder={t('Machine code (e.g. hssp)')}
          autoCapitalize="none"
          autoCorrect="off"
          onKeyDown={e => { if (e.key === 'Enter') linkCode() }}
        />
        <Button variant="primary" onClick={linkCode} style={{ flex: '0 0 auto', width: 'auto' }}>{t('Save')}</Button>
        <Button variant="ghost" onClick={() => { setAddingCode(false); setCodeDraft('') }} style={{ flex: '0 0 auto', width: 'auto' }}>{t('Cancel')}</Button>
      </div>
    )}

    {!offlineBuild() && <>
      <h4 className="sec">{t('Form videos')}</h4>
      {videos.map((v, i) => (
        <div key={v.url} className="row" style={{ gap: 6, marginBottom: 6 }}>
          <Button variant="tinted" icon="play" onClick={() => openExternal(v.url)} style={{ flex: 1, justifyContent: 'flex-start' }}>
            {v.label || (videos.length > 1 ? t('Form video {0}', i + 1) : t('Watch form video'))}
          </Button>
          {(hasVideoOverride || i >= (seed?.videos?.length || 0)) && (
            <button type="button" className="iconbtn" aria-label={t('Remove video')} onClick={() => removeVideo(v.url)}>
              <Icon name="trash" />
            </button>
          )}
        </div>
      ))}
      {!addingVideo
        ? <Button variant="ghost" icon="plus" onClick={() => setAddingVideo(true)}>{t('Add form video link')}</Button>
        : <div className="card" style={{ marginTop: 6 }}>
            <input
              className="input"
              value={videoUrl}
              onChange={e => setVideoUrl(e.target.value)}
              placeholder={t('YouTube or video URL')}
              autoCapitalize="none"
              autoCorrect="off"
              inputMode="url"
              style={{ marginBottom: 8 }}
            />
            <input
              className="input"
              value={videoLabel}
              onChange={e => setVideoLabel(e.target.value)}
              placeholder={t('Label (optional)')}
              style={{ marginBottom: 8 }}
            />
            <div className="row" style={{ gap: 8 }}>
              <Button variant="primary" onClick={addVideo}>{t('Save')}</Button>
              <Button variant="ghost" onClick={() => { setAddingVideo(false); setVideoUrl(''); setVideoLabel('') }}>{t('Cancel')}</Button>
            </div>
          </div>}
    </>}
  </>
}
