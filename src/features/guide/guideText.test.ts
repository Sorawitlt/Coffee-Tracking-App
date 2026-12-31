import { GEAR_ADVICE } from '../../domain/guide'
import { METHODS } from '../../domain/types'
import { SCENES, START, endState, stateAt, type BrewState } from './scenes'
import en from './text/en.json'
import th from './text/th.json'
import { createGuideT, guideList } from './useGuideT'

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
const base = (d: Record<string, string>) => Object.keys(d).filter((k) => !k.endsWith('_one'))

describe('ข้อความของคู่มือ', () => {
  it('คีย์และตัวแปรของสองภาษาตรงกัน อังกฤษไม่มีอักษรไทย ไม่มีข้อความว่าง', () => {
    expect(base(en).sort()).toEqual(base(th).sort())
    expect(Object.keys(th).filter((k) => k.endsWith('_one'))).toEqual([])
    const [t, e] = [th, en] as Record<string, string>[]
    for (const k of Object.keys(e)) {
      expect(placeholders(e[k]), k).toEqual(placeholders(t[k.replace(/_one$/, '')]))
      expect(e[k], k).not.toMatch(/[ก-๙]/)
      expect(e[k].trim(), k).not.toBe('')
    }
    for (const k of Object.keys(t)) expect(t[k].trim(), k).not.toBe('')
  })

  it('ทุกวิธีมีข้อความครบ และจำนวนคำบรรยายเท่ากับจำนวนขั้นของภาพ', () => {
    const gt = createGuideT('th')
    for (const m of METHODS) {
      for (const part of ['one', 'taste', 'good', 'unc']) expect(th, m).toHaveProperty([`${m}.${part}`])
      for (const part of ['pro', 'con', 'tip']) expect(guideList(`${m}.${part}`, gt).length, `${m}.${part}`).toBeGreaterThan(0)
      expect(guideList(`${m}.anim`, gt).length, m).toBe(SCENES[m].length)
    }
    for (const a of GEAR_ADVICE) expect(th).toHaveProperty([`ga.${a.id}.why`])
  })
})

describe('บทของภาพเคลื่อนไหว', () => {
  it('ค่าทุกตัวอยู่ในช่วง และขั้นต่อเนื่องกัน (จบขั้นก่อน = เริ่มขั้นถัดไป)', () => {
    for (const m of METHODS) {
      const same = (a: BrewState, b: BrewState) => Object.entries(b).forEach(([k, v]) => expect(a[k as keyof BrewState], `${m} ${k}`).toBeCloseTo(v))
      same(stateAt(m, 0, 0), START)
      SCENES[m].forEach((_, i) => {
        same(stateAt(m, i, 1), endState(m, i))
        if (i > 0) same(stateAt(m, i, 0), endState(m, i - 1))
        const { bar, ...rest } = endState(m, i)
        expect(bar).toBeLessThanOrEqual(12)
        for (const v of Object.values(rest)) expect(v >= 0 && v <= 1).toBe(true)
      })
      // จบแล้วต้องมีกาแฟให้ดื่ม (เฟรนช์เพรสอยู่ในโถเดิม)
      expect(endState(m, SCENES[m].length - 1)[m === 'frenchPress' ? 'brew' : 'cup'], m).toBeGreaterThan(0.9)
    }
  })
})
