// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MachineScanResultSheet } from './MachineScan.jsx'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const mocks = vi.hoisted(() => {
  const state = {
    S: {},
    user: null,
    update: fn => {
      const next = structuredClone(state.S)
      fn(next)
      state.S = next
    },
  }
  const ui = { toast: vi.fn(), openSheet: vi.fn(), shiftRestOwner: vi.fn() }
  return { state, ui }
})

vi.mock('../store/useStore.js', () => {
  const useStore = selector => (selector ? selector(mocks.state) : mocks.state)
  useStore.getState = () => mocks.state
  return { useStore }
})

vi.mock('../store/useUI.js', () => {
  const useUI = selector => (selector ? selector(mocks.ui) : mocks.ui)
  useUI.getState = () => mocks.ui
  return { useUI }
})

const sheetsMock = vi.hoisted(() => ({
  exerciseDetailSheet: vi.fn(),
  exercisePicker: vi.fn(),
  customExSheet: vi.fn(),
}))

vi.mock('../sheets.jsx', () => sheetsMock)

const mounted = []
function renderSheet(code, onPickExercise) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  mounted.push(root)
  const close = vi.fn()
  act(() => {
    root.render(<MachineScanResultSheet code={code} close={close} onPickExercise={onPickExercise} />)
  })
  return { host, close }
}

beforeEach(() => {
  mocks.state.S = {
    unit: 'kg',
    lang: 'en',
    routines: [],
    workouts: [],
    customEx: [],
    machineCodes: {},
    machinePrefs: {},
    exVideos: {},
    active: null,
  }
  document.body.innerHTML = ''
  vi.clearAllMocks()
})

afterEach(() => {
  act(() => {
    for (const root of mounted.splice(0)) root.unmount()
  })
})

describe('MachineScanResultSheet', () => {
  it('resolves a single Life Fitness code and opens exercise details outside a workout', () => {
    const { host, close } = renderSheet('hssp')
    expect(host.textContent).toContain('LF hssp')
    expect(host.textContent).toContain('lever shoulder press')
    const btn = [...host.querySelectorAll('button')].find(b => b.textContent?.includes('Open Lever Shoulder Press'))
    expect(btn).toBeTruthy()
    act(() => { btn.click() })
    expect(close).toHaveBeenCalledTimes(1)
    expect(sheetsMock.exerciseDetailSheet).toHaveBeenCalledWith(expect.objectContaining({ id: '0603' }))
  })

  it('asks the user to pick on shared code hsfly and remembers the choice', () => {
    const onPick = vi.fn()
    const { host } = renderSheet('hsfly', onPick)
    expect(host.textContent).toContain('Shared code')
    expect(host.textContent).toContain('lever seated fly')
    expect(host.textContent).toContain('lever seated reverse fly')

    const reverseRow = [...host.querySelectorAll('.row, button, [role="button"]')].find(el =>
      el.textContent?.includes('lever seated reverse fly')
    )
    expect(reverseRow).toBeTruthy()
    act(() => { reverseRow.click() })

    const confirmBtn = [...host.querySelectorAll('button')].find(b =>
      b.textContent?.includes('Select Lever Seated Reverse Fly')
    )
    expect(confirmBtn).toBeTruthy()
    act(() => { confirmBtn.click() })

    expect(mocks.state.S.machinePrefs.hsfly?.exId).toBe('0602')
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: '0602' }))
  })

  it('offers linking an unknown code to the existing 5,632-exercise catalogue', () => {
    const { host } = renderSheet('zzzz')
    expect(host.textContent).toContain('No exercise uses code')
    const linkBtn = [...host.querySelectorAll('button')].find(b =>
      b.textContent?.includes('Link to existing exercise')
    )
    expect(linkBtn).toBeTruthy()
    act(() => { linkBtn.click() })
    expect(sheetsMock.exercisePicker).toHaveBeenCalledTimes(1)
  })
})
