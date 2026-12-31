import { describe, it, expect } from 'vitest'
import { planChecks, checkValue } from './planCompletion.js'

const workout = { id: 'w', type: 'bike', tss: 187, totalMin: 240, blocks: [] }
const ride = (minutes, tss) => ({ moving_time_s: minutes * 60, est_tss: tss })

describe('planChecks (CIQ-337)', () => {
  it('marks time met and TSS and intensity under', () => {
    const [time, tss, intensity] = planChecks(workout, [ride(240, 140)])
    expect([time.result, time.tone]).toEqual(['met', 'good'])
    expect([tss.result, tss.tone]).toEqual(['under', 'medium'])
    expect(intensity.result).toBe('under')
    expect(checkValue('time', time.done)).toBe('4h 00m')
    expect(checkValue('intensity', intensity.planned)).toBe('0.68')
  })
  it('marks well over, and far under in the bad colour', () => {
    expect(planChecks(workout, [ride(360, 187)])[0]).toMatchObject({ result: 'over', tone: 'medium' })
    expect(planChecks(workout, [ride(60, 40)])[0]).toMatchObject({ result: 'under', tone: 'bad' })
  })
  it('leaves out what the plan has no number for, and has nothing without a ride', () => {
    expect(planChecks({ ...workout, tss: null }, [ride(240, 140)]).map(c => c.key)).toEqual(['time'])
    expect(planChecks(workout, [])).toEqual([])
  })
})
