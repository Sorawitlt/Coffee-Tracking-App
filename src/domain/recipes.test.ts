import { ratio } from './calc'
import { METHOD_PROFILES } from './methods'
import { recipeSources } from './recipeSources'
import {
  BUILT_IN_RECIPES, DEFAULT_RECIPES, defaultRecipeId, espressoTimeLimits, getBuiltInRecipe, getDefaultRecipe, recipeIdOf,
  recipeTimeRange, resolveRecipe, TECHNIQUE_RECIPES,
} from './recipes'
import { METHODS, type Method, type Recipe } from './types'
import en from '../i18n/en.json'
import th from '../i18n/th.json'

/** ค่าจากตาราง PLAN ข้อ 5.1 */
const PLAN: Record<Method, { ratio: [number, number]; dose: number; water: number; time: [number, number] }> = {
  espresso: { ratio: [2, 2], dose: 18, water: 36, time: [25, 30] },
  v60: { ratio: [16, 16], dose: 15, water: 240, time: [150, 210] },
  kalita: { ratio: [16, 16], dose: 20, water: 320, time: [180, 240] },
  flatBottom: { ratio: [15, 15], dose: 15, water: 225, time: [120, 180] },
  chemex: { ratio: [16, 16], dose: 30, water: 480, time: [240, 300] },
  aeropress: { ratio: [15, 15], dose: 15, water: 225, time: [90, 150] },
  frenchPress: { ratio: [15, 15], dose: 30, water: 450, time: [240, 240] },
  moka: { ratio: [7, 10], dose: 17, water: 150, time: [240, 360] },
  coldBrew: { ratio: [8, 8], dose: 100, water: 800, time: [12 * 3600, 18 * 3600] },
}

describe('สูตรตั้งต้น (Default recipes)', () => {
  it('มีครบ 9 วิธีชง ไม่ซ้ำ และ ID คงที่', () => {
    expect(DEFAULT_RECIPES).toHaveLength(9)
    expect(DEFAULT_RECIPES.map((r) => r.method).sort()).toEqual([...METHODS].sort())
    expect(new Set(DEFAULT_RECIPES.map((r) => r.id)).size).toBe(9)
    for (const r of DEFAULT_RECIPES) expect(r.id).toBe(defaultRecipeId(r.method))
  })

  it('สร้างซ้ำได้ผลเหมือนเดิมทุกครั้ง (deterministic)', () => {
    expect(getDefaultRecipe('v60')).toEqual(DEFAULT_RECIPES.find((r) => r.method === 'v60'))
    expect(getDefaultRecipe('v60')).not.toBe(getDefaultRecipe('v60'))
  })

  describe.each(DEFAULT_RECIPES.map((r) => [r.method, r] as const))('%s', (method, r) => {
    const plan = PLAN[method]

    it('ปริมาณ อัตราส่วน และเวลา ตรงตาม PLAN', () => {
      expect(r.doseG).toBe(plan.dose)
      expect(r.waterG).toBe(plan.water)
      const x = ratio(r.doseG, r.waterG)!
      expect(x).toBeGreaterThanOrEqual(plan.ratio[0])
      expect(x).toBeLessThanOrEqual(plan.ratio[1])
      expect(r.totalTimeSec).toBeGreaterThanOrEqual(plan.time[0])
      expect(r.totalTimeSec).toBeLessThanOrEqual(plan.time[1])
    })

    it('อุณหภูมิอยู่ในช่วงของวิธีชง (หรือไม่ระบุถ้าไม่เกี่ยวข้อง)', () => {
      const range = METHOD_PROFILES[method].tempRangeC
      if (range) {
        expect(r.tempC).toBeGreaterThanOrEqual(range[0])
        expect(r.tempC).toBeLessThanOrEqual(range[1])
      } else {
        expect(r.tempC).toBeUndefined()
      }
    })

    it('ข้อมูลประกอบถูกต้อง', () => {
      expect(r.isDefault).toBe(true)
      expect(r.category).toBe('coffee')
      expect(r.grindHint).toBe(METHOD_PROFILES[method].grindHint)
      expect(r.name.length).toBeGreaterThan(0)
    })

    it('ขั้นตอนเริ่มที่ 0, เรียงตามเวลา, ไม่เกินเวลารวม', () => {
      expect(r.steps.length).toBeGreaterThan(0)
      expect(r.steps[0].atSec).toBe(0)
      for (let i = 1; i < r.steps.length; i++) {
        expect(r.steps[i].atSec).toBeGreaterThan(r.steps[i - 1].atSec)
      }
      expect(r.steps.at(-1)!.atSec).toBeLessThanOrEqual(r.totalTimeSec)
    })

    it('น้ำสะสมเพิ่มขึ้นเรื่อย ๆ และจบที่ปริมาณน้ำของสูตร', () => {
      const targets = r.steps.flatMap((s) => (s.targetWaterG === undefined ? [] : [s.targetWaterG]))
      for (let i = 1; i < targets.length; i++) expect(targets[i]).toBeGreaterThan(targets[i - 1])
      if (targets.length > 0) expect(targets.at(-1)).toBe(r.waterG)
    })
  })

  it('V60 ตรงตัวอย่างใน PLAN: Bloom 45 g → 0:45 ถึง 150 g → 1:15 ถึง 240 g', () => {
    const v60 = getDefaultRecipe('v60')
    expect(v60.steps.slice(0, 3)).toEqual([
      { atSec: 0, action: 'bloom', targetWaterG: 45 },
      { atSec: 45, action: 'pour', targetWaterG: 150 },
      { atSec: 75, action: 'pour', targetWaterG: 240 },
    ])
  })

  it('Bloom ประมาณ 2–3 เท่าของน้ำหนักกาแฟ', () => {
    for (const r of DEFAULT_RECIPES) {
      const bloom = r.steps.find((s) => s.action === 'bloom')
      if (!bloom?.targetWaterG) continue
      expect(bloom.targetWaterG / r.doseG).toBeGreaterThanOrEqual(2)
      expect(bloom.targetWaterG / r.doseG).toBeLessThanOrEqual(3)
    }
  })
})

describe('สูตร/เทคนิคอื่นของแอป', () => {
  it('ID ของแอปห้ามเปลี่ยน (บันทึกการชงและไฟล์สำรองอ้างถึง) — เพิ่มใหม่ได้ แต่ห้ามแก้/ลบ', () => {
    expect(BUILT_IN_RECIPES.map((r) => r.id)).toEqual(expect.arrayContaining([
      'default-espresso', 'default-v60', 'default-kalita', 'default-flatBottom', 'default-chemex', 'default-aeropress',
      'default-frenchPress', 'default-moka', 'default-coldBrew',
      'espresso-preinfusion', 'espresso-declining', 'espresso-lever', 'espresso-low-pressure', 'espresso-blooming',
      'espresso-turbo', 'espresso-allonge', 'espresso-ristretto',
      'v60-four-six', 'v60-pulse', 'v60-single-pour', 'v60-iced', 'kalita-pulse',
      'flatBottom-two-pour', 'flatBottom-single-pour', 'flatBottom-fast-four',
    ]))
    expect(new Set(BUILT_IN_RECIPES.map((r) => r.id)).size).toBe(BUILT_IN_RECIPES.length)
  })

  it('Espresso มีหลายรูปแบบแรงดัน และดริปมีหลายเทคนิค', () => {
    const count = (m: Method) => BUILT_IN_RECIPES.filter((r) => r.method === m).length
    expect(count('espresso')).toBe(9)
    expect(count('v60')).toBe(5)
    expect(count('kalita')).toBe(2)
    expect(count('flatBottom')).toBe(4)
  })

  describe.each(TECHNIQUE_RECIPES.map((r) => [r.id, r] as const))('%s', (id, r) => {
    it('มีแหล่งที่มา (https) แหล่งแรกเป็นแหล่งหลัก', () => {
      const sources = recipeSources(id)
      expect(sources.length).toBeGreaterThan(0)
      for (const s of sources) {
        expect(s.url).toMatch(/^https:\/\/[^\s]+$/)
        expect(s.title.length).toBeGreaterThan(0)
      }
    })

    it('มีชื่อ คำอธิบาย และข้อจำกัดของแหล่งครบทั้งไทยและอังกฤษ', () => {
      for (const dict of [th, en] as Record<string, string>[]) {
        for (const field of ['name', 'summary', 'caveat']) expect(dict[`recipe.${id}.${field}`], field).toBeTruthy()
      }
    })

    it('ค่าตัวเลขสมเหตุสมผล และเวลาเป้าหมายอยู่ในช่วงของสูตร', () => {
      expect(r.isDefault).toBe(true)
      expect(r.doseG).toBeGreaterThan(0)
      expect(r.tempC).toBeGreaterThanOrEqual(80)
      expect(r.tempC).toBeLessThanOrEqual(100)
      const [lo, hi] = recipeTimeRange(r)
      expect(r.totalTimeSec).toBeGreaterThanOrEqual(lo)
      expect(r.totalTimeSec).toBeLessThanOrEqual(hi)
    })

    it('ขั้นตอนเริ่มที่ 0 เรียงตามเวลา น้ำสะสมเพิ่มขึ้นและจบที่น้ำของสูตร', () => {
      expect(r.steps[0].atSec).toBe(0)
      for (let i = 1; i < r.steps.length; i++) expect(r.steps[i].atSec).toBeGreaterThan(r.steps[i - 1].atSec)
      expect(r.steps.at(-1)!.atSec).toBeLessThan(r.totalTimeSec)
      const targets = r.steps.flatMap((s) => (s.targetWaterG === undefined ? [] : [s.targetWaterG]))
      for (let i = 1; i < targets.length; i++) expect(targets[i]).toBeGreaterThan(targets[i - 1])
      expect(targets.at(-1)).toBe(r.waterG)
    })

    it('แรงดันมีเฉพาะ Espresso และอยู่ในช่วง 0–9 บาร์', () => {
      const pressures = r.steps.flatMap((s) => [s.pressureBar, s.pressureFromBar]).filter((p) => p !== undefined)
      if (r.method !== 'espresso') return expect(pressures).toEqual([])
      expect(pressures.length).toBeGreaterThan(0)
      for (const p of pressures) {
        expect(p).toBeGreaterThanOrEqual(0)
        expect(p).toBeLessThanOrEqual(9)
      }
    })
  })

  it('ตัวเลขหลักตรงกับแหล่งที่มา', () => {
    const key = (id: string) => {
      const r = getBuiltInRecipe(id)!
      return [r.doseG, r.waterG, r.tempC, r.totalTimeSec]
    }
    expect(key('espresso-preinfusion')).toEqual([18, 40, 90, 30])
    expect(key('espresso-turbo')).toEqual([15, 40, 92, 15])
    expect(key('espresso-allonge')).toEqual([18, 90, 92, 35])
    expect(getBuiltInRecipe('espresso-blooming')!.timeRangeSec).toEqual([60, 70])
    expect(getBuiltInRecipe('v60-four-six')!.steps.slice(0, 5).map((s) => [s.atSec, s.targetWaterG])).toEqual([
      [0, 60], [45, 120], [90, 180], [135, 240], [165, 300],
    ])
    const iced = getBuiltInRecipe('v60-iced')!
    expect(iced.iceG! / (iced.iceG! + iced.waterG)).toBeCloseTo(0.4)
    expect((iced.doseG / (iced.iceG! + iced.waterG)) * 1000).toBeCloseTo(65, -1)
  })
})

describe('เลือกสูตรและเกณฑ์เวลา', () => {
  const own: Recipe = { ...getDefaultRecipe('espresso'), id: 'mine', isDefault: false, name: 'ของฉัน' }

  it('resolveRecipe: ไม่พบ / ไม่ได้ระบุ / เป็นของวิธีอื่น → สูตรตั้งต้นของวิธีนั้น', () => {
    expect(resolveRecipe([], 'v60', undefined).id).toBe('default-v60')
    expect(resolveRecipe([], 'v60', 'deleted').id).toBe('default-v60')
    expect(resolveRecipe([], 'v60', 'espresso-turbo').id).toBe('default-v60')
    expect(resolveRecipe([], 'espresso', 'espresso-turbo').id).toBe('espresso-turbo')
    expect(resolveRecipe([own], 'espresso', 'mine')).toBe(own)
  })

  it('recipeIdOf: บันทึกเก่าที่ไม่มีสูตร = สูตรตั้งต้นของวิธี', () => {
    expect(recipeIdOf({ method: 'v60' })).toBe('default-v60')
    expect(recipeIdOf({ method: 'v60', recipeId: 'v60-iced' })).toBe('v60-iced')
  })

  it('เกณฑ์เวลา Espresso ตามสูตร — สูตรมาตรฐานและไม่ระบุสูตรยังเป็น 20/35', () => {
    expect(espressoTimeLimits()).toEqual({ fastSec: 20, slowSec: 35 })
    expect(espressoTimeLimits(getDefaultRecipe('espresso'))).toEqual({ fastSec: 20, slowSec: 35 })
    expect(espressoTimeLimits(getBuiltInRecipe('espresso-turbo'))).toEqual({ fastSec: 5, slowSec: 25 })
    expect(espressoTimeLimits(getBuiltInRecipe('espresso-blooming'))).toEqual({ fastSec: 55, slowSec: 75 })
  })

  it('สูตรของผู้ใช้ที่ไม่มีช่วงเวลา: เป้าอยู่ในช่วงปกติใช้ช่วงปกติ อยู่นอกช่วงใช้เป้าของสูตรเอง', () => {
    expect(espressoTimeLimits(own)).toEqual({ fastSec: 20, slowSec: 35 })
    expect(espressoTimeLimits({ ...own, totalTimeSec: 50 })).toEqual({ fastSec: 45, slowSec: 55 })
  })
})
