import { getBuiltInRecipe } from '../recipes'
import type { Brew } from '../types'
import {
  BASE_TASTES, DRINKS_MENU, DRINK_ADVICE_KINDS, DRINK_FAMILIES, DRINK_IDS, ICE_PACK, STEP_KEYS, SUGAR_PER_TSP, TASTES_OF_DRINK,
  adviseDrink, asksBase, coffeeReady, defaultSettings, getDrink, hasIce, isCoffeeDrink, lastCoffeeBrew, lastDrink, meltedG, planDrink, planSteps,
  sizesOf, startingPoint, tasteOptions, withSize, withTea,
  type Amounts, type DrinkFix, type DrinkId, type DrinkLog, type DrinkSettings, type DrinkSpec, type StepKey,
} from './index'

const LEVELS = [-2, -1, 0, 1, 2] as const
const settingsOf = (id: DrinkId, patch: Partial<DrinkSettings> = {}): DrinkSettings => ({ ...defaultSettings(getDrink(id)), ...patch })
const plan = (id: DrinkId, patch: Partial<DrinkSettings> = {}) => planDrink(getDrink(id), settingsOf(id, patch))

/** ทุกแบบที่กดเลือกได้ของเมนู (ชารวมแบบร้อน/เย็น กาใหญ่/กาเล็ก) */
function* everySetting(spec: DrinkSpec): Generator<DrinkSettings> {
  const base = defaultSettings(spec)
  const styles = spec.tea ? [base, withTea(base, { iced: true }), ...(spec.tea.small ? [withTea(base, { style: 'small' })] : [])] : [base]
  for (const style of styles)
    for (const sizeMl of sizesOf(spec, style))
      for (const strength of LEVELS)
        for (const ice of [-1, 0, 1] as const)
          for (const sweet of [0, 1, 2, 3] as const) yield { ...withSize(spec, style, sizeMl), strength, ice, sweet }
}

describe('planDrink — ทุกเมนู ทุกตัวเลือก', () => {
  it.each(DRINK_IDS)('%s: ไม่ติดลบ ไม่ล้นแก้ว และมีส่วนหลักครบ', (id) => {
    const spec = getDrink(id)
    for (const s of everySetting(spec)) {
      const p = planDrink(spec, s)
      const label = JSON.stringify(s)
      for (const [part, g] of Object.entries(p.amounts)) {
        expect(Number.isFinite(g), `${part} ${label}`).toBe(true)
        expect(g, `${part} ${label}`).toBeGreaterThan(0)
      }
      if (!spec.tea && spec.build !== 'whisk') expect(p.volumeMl, label).toBeLessThanOrEqual(s.sizeMl)
      expect(p.flags, label).not.toContain('overflow')
      expect(p.flags, label).not.toContain('icePacked')
      if (hasIce(spec, s)) {
        expect(p.amounts.ice, label).toBeGreaterThan(0)
        if (!spec.tea) expect(p.amounts.ice, label).toBeLessThanOrEqual(s.sizeMl * ICE_PACK * 1.05)
        expect(p.meltG ?? 0, label).toBeLessThanOrEqual(p.amounts.ice!)
      } else expect(p.amounts.ice, label).toBeUndefined()
      if (spec.base === 'espresso') expect(p.amounts.shot, label).toBeGreaterThan(0)
      // มัทฉะเย็นแก้วเล็กแบบเข้มสุด: น้ำที่ใช้ตีเต็มแก้วพอดี ไม่ต้องเติมน้ำ
      if (spec.liquid && id !== 'icedMatcha') expect(p.amounts[spec.liquid], label).toBeGreaterThan(0)
    }
  })

  it.each(DRINK_IDS)('%s: เข้มขึ้น = ส่วนผสมต่อกาแฟ/มัทฉะ/ใบชาไม่เพิ่ม และจากอ่อนสุดถึงเข้มสุดต้องต่างจริง', (id) => {
    const main = (a: Amounts) => a.coffee ?? a.concentrate ?? a.matcha ?? a.leaf!
    const dilution = (strength: (typeof LEVELS)[number]) => {
      const { amounts: a } = plan(id, { strength })
      return ((a.water ?? 0) + (a.hotWater ?? 0) + (a.milk ?? 0) + (a.evaporated ?? 0) + (a.ice ?? 0) + (a.brewIce ?? 0)) / main(a)
    }
    const values = LEVELS.map(dilution)
    values.forEach((v, i) => i > 0 && expect(v, `${values}`).toBeLessThanOrEqual(values[i - 1] * 1.03))
    expect(values[4]).toBeLessThan(values[0])
  })
})

describe('ค่าตั้งต้นตรงกับแหล่งอ้างอิง', () => {
  it('อเมริกาโนเย็น: 18 → 36 g น้ำราว 70–120 g น้ำแข็งราว 100–150 g', () => {
    const { amounts: a } = plan('icedAmericano')
    expect(a).toMatchObject({ coffee: 18, shot: 36 })
    expect(a.water).toBeGreaterThanOrEqual(70)
    expect(a.water).toBeLessThanOrEqual(120)
    expect(a.ice).toBeGreaterThanOrEqual(100)
    expect(a.ice).toBeLessThanOrEqual(150)
  })

  it('ลาเต้เย็น: นม 120–155 g น้ำแข็ง 120 g', () => {
    const { amounts: a } = plan('icedLatte')
    expect(a.milk).toBeGreaterThanOrEqual(120)
    expect(a.milk).toBeLessThanOrEqual(155)
    expect(a.ice).toBe(120)
  })

  it('Dirty นม 130 g · ลาเต้ร้อน 1:4 · คาปูชิโน 1:3', () => {
    expect(plan('dirty').amounts.milk).toBe(130)
    expect(plan('latte', { sizeMl: 240 }).milkRatio).toBeCloseTo(4, 0)
    expect(plan('cappuccino').milkRatio).toBeCloseTo(3, 0)
  })

  it('มัทฉะ: อุซุฉะ 2 g ต่อ 60 g · โคฉะ 4 g ต่อ 30 g · ลาเต้เย็น 3 g ที่ 80 °C', () => {
    expect(plan('usucha')).toMatchObject({ amounts: { matcha: 2, hotWater: 60 }, tempC: 80 })
    expect(plan('koicha').amounts).toEqual({ matcha: 4, hotWater: 30 })
    expect(plan('icedMatchaLatte').amounts).toMatchObject({ matcha: 3, hotWater: 100 })
  })

  it('ชา: กาใหญ่ 500 ml ใช้ 6 g · เขียวกาเล็ก 210 ml ใช้ 10 g 60 วินาที', () => {
    expect(plan('oolong').amounts).toEqual({ leaf: 6, hotWater: 500 })
    const small = withTea(settingsOf('greenTea'), { style: 'small' })
    expect(planDrink(getDrink('greenTea'), { ...small, sizeMl: 210 })).toMatchObject({ amounts: { leaf: 10, hotWater: 210 }, tempC: 80, steeps: [60] })
  })

  it('ดริปเย็น: น้ำร้อน 60% น้ำแข็งในเหยือก 40% ราว 65 g ต่อลิตร', () => {
    const { amounts: a } = plan('icedFilter')
    const total = a.hotWater! + a.brewIce!
    expect(a.hotWater! / total).toBeCloseTo(0.6, 1)
    expect((a.coffee! / total) * 1000).toBeGreaterThan(61)
    expect((a.coffee! / total) * 1000).toBeLessThan(68)
  })
})

describe('น้ำแข็ง ความหวาน และการเตือน', () => {
  it('meltedG: ไม่มีน้ำแข็งหรือของเย็นจัด = 0 · ของร้อนมาก = ไม่เกินน้ำแข็งที่มี · ค่ากลางตรงสมดุลความร้อน', () => {
    expect(meltedG(0, [{ g: 100, tempC: 90 }])).toBe(0)
    expect(meltedG(100, [{ g: 100, tempC: 0 }])).toBe(0)
    expect(meltedG(50, [{ g: 500, tempC: 95 }])).toBe(50)
    // 100 g × 4.186 × 50 = 20,930 J ลบ 100 g × 2.09 × 18 = 3,762 J ÷ 334
    expect(meltedG(100, [{ g: 100, tempC: 50 }])).toBeCloseTo(51.4, 1)
  })

  it('น้ำอุณหภูมิห้องละลายน้ำแข็งมากกว่าน้ำจากตู้เย็น', () => {
    expect(plan('icedAmericano', { chilled: false }).meltG).toBeGreaterThan(plan('icedAmericano').meltG!)
  })

  it('อัตราส่วนจางลงเมื่อน้ำแข็งละลายหมด', () => {
    const p = plan('icedAmericano')
    expect(p.ratioFull).toBeGreaterThan(p.ratioFirst!)
  })

  it('เปลี่ยนน้ำแข็งหรือความเข้ม ขยับเฉพาะส่วนนั้น · แก้วเต็มแล้วน้ำแข็งจึงแทนที่น้ำ · กำหนดกรัมเองแล้วใช้ค่านั้นตรง ๆ', () => {
    const [less, more] = [plan('icedAmericano', { ice: -1 }).amounts, plan('icedAmericano', { ice: 1 }).amounts]
    expect(less.ice).toBeLessThan(more.ice!)
    expect(less.water).toBe(more.water)
    expect(plan('icedAmericano', { strength: 1 }).amounts.ice).toBe(plan('icedAmericano').amounts.ice)
    const small = (ice: -1 | 1) => plan('icedAmericano', { sizeMl: 240, ice }).amounts.water!
    expect(small(1)).toBeLessThan(small(-1))
    expect(plan('icedAmericano', { iceG: 90, liquidG: 77 }).amounts).toMatchObject({ ice: 90, water: 77 })
  })

  it('น้ำตาลนับรวมที่อยู่ในนมข้นหวาน', () => {
    expect(plan('icedLatte').sugarG).toBe(0)
    expect(plan('icedLatte', { sweet: 1 }).sugarG / SUGAR_PER_TSP).toBeCloseTo(1.3, 0)
    expect(plan('esYen').sugarG).toBeCloseTo(39 * 0.544, 0)
    expect(plan('esYen', { sweet: 0 }).sugarG).toBe(0)
  })

  it('ธงเตือน: ล้น แก้วเล็กไป เหลือที่ น้ำแข็งแน่นไป', () => {
    expect(plan('icedLatte', { liquidG: 400 }).flags).toContain('overflow')
    expect(plan('icedAmericano', { sizeMl: 240, shots: 2 }).flags).toContain('capped')
    expect(plan('icedAmericano', { sizeMl: 650, shots: 1 }).flags).toContain('roomLeft')
    // คำเตือนนี้ชวนเพิ่มเป็น 2 ช็อต จึงขึ้นเฉพาะเมื่อยังทำได้
    expect(plan('icedMatcha', { liquidG: 0 }).flags).not.toContain('roomLeft')
    expect(plan('icedAmericano', { iceG: 260, liquidG: 10 }).flags).toContain('icePacked')
  })
})

describe('เปลี่ยนตัวเลือก', () => {
  it('แก้วใหญ่ขึ้นเพิ่มช็อตให้ และเลิกใช้กรัมที่กำหนดเอง', () => {
    const spec = getDrink('icedAmericano')
    const s = withSize(spec, settingsOf('icedAmericano', { iceG: 50, liquidG: 50 }), 650)
    expect(s).toMatchObject({ sizeMl: 650, shots: 2, iceG: undefined, liquidG: undefined })
    expect(withSize(spec, s, 240).shots).toBe(1)
  })

  it('ชา: กาเล็กปิดน้ำแข็ง · ใส่น้ำแข็งกลับไปกาใหญ่ · อุณหภูมิที่ปรับไว้ไม่ตามข้ามแบบ', () => {
    const s = settingsOf('oolong', { tempC: 88, steepSec: 99 })
    const small = withTea(s, { style: 'small' })
    expect(small).toMatchObject({ style: 'small', iced: false, sizeMl: 150, tempC: undefined, steepSec: undefined })
    expect(withTea(small, { iced: true })).toMatchObject({ style: 'big', iced: true, sizeMl: 500 })
  })
})

describe('planSteps', () => {
  it('ชงช็อตไว้แล้ว → ไม่บอกให้ชงซ้ำ แต่เลขบนตาชั่งเท่าเดิม · ตั้ง 2 ช็อตแต่มีช็อตเดียว = ยังบอกให้ชง', () => {
    for (const id of ['icedLatte', 'icedAmericano', 'esYen', 'dirty', 'latte'] as DrinkId[]) {
      const spec = getDrink(id)
      const s = settingsOf(id, { shots: 1 })
      const p = planDrink(spec, s)
      const keys = (ready: boolean) => planSteps(spec, p, s, ready)
      const pulls = (x: { key: string }) => ['pullShot', 'floatShot', 'shotCup'].includes(x.key)
      expect(keys(false).some(pulls), id).toBe(true)
      expect(keys(true).some(pulls), id).toBe(false)
      expect(keys(true).at(-1)?.scaleG, id).toBe(keys(false).at(-1)?.scaleG)
      expect(coffeeReady(spec, s, {})).toBe(true)
      expect(coffeeReady(spec, { ...s, shots: 2 }, {})).toBe(false)
      expect(coffeeReady(spec, s, undefined)).toBe(false)
    }
  })

  it('ใช้ทุกขั้นที่ประกาศไว้ และไม่มีขั้นซ้ำในเมนูเดียว', () => {
    const used = new Set<StepKey>()
    for (const spec of DRINKS_MENU)
      for (const s of everySetting(spec)) {
        for (const ready of [false, true]) {
          const keys = planSteps(spec, planDrink(spec, s), s, ready).map((x) => x.key)
          expect(new Set(keys).size).toBe(keys.length)
          keys.forEach((k) => used.add(k))
        }
      }
    expect([...used].sort()).toEqual([...STEP_KEYS].sort())
  })

  it('มัทฉะลาเต้ร้อน: เทมัทฉะลงแก้วก่อนเทนม · เมนูเย็นที่ไม่มีของร้อนใช้น้ำเชื่อม และตาชั่งนับน้ำเชื่อมด้วย', () => {
    const stepsOf = (id: DrinkId, sweet: 0 | 1) => planSteps(getDrink(id), plan(id, { sweet }), settingsOf(id, { sweet }))
    const latte = stepsOf('matchaLatte', 0)
    expect(latte.map((x) => x.key)).toEqual(['sift', 'whiskWater', 'whisk', 'matchaCup', 'foamMilk', 'pourMilk'])
    expect(latte.at(-1)!.scaleG).toBe(198)
    for (const id of ['coldBrewIced', 'dirty'] as const) {
      const sweet = stepsOf(id, 1)
      expect(sweet.map((x) => x.key)).toContain('syrup')
      expect(sweet.map((x) => x.key)).not.toContain('sugarStir')
      const last = (list: typeof sweet) => list.filter((x) => x.scaleG !== undefined).at(-1)!.scaleG!
      expect(last(sweet)).toBeCloseTo(last(stepsOf(id, 0)) + plan(id, { sweet: 1 }).amounts.sugar! * 2, 1)
    }
  })

  it('เลขตาชั่งสะสมจบที่ผลรวมของทุกอย่างในแก้ว', () => {
    for (const id of ['icedAmericano', 'icedLatte', 'coldBrewIced', 'esYen', 'icedMatchaLatte'] as const) {
      const s = settingsOf(id, { sweet: id === 'esYen' ? 3 : 0 })
      const p = planDrink(getDrink(id), s)
      const { coffee: _, ...inCup } = p.amounts
      const last = planSteps(getDrink(id), p, s).filter((x) => x.scaleG !== undefined).at(-1)!
      expect(last.scaleG, id).toBeCloseTo(Object.values(inCup).reduce((a, b) => a + b, 0), 1)
    }
  })
})

describe('adviseDrink', () => {
  const advise = (id: DrinkId, taste: (typeof TASTES_OF_DRINK)[number], base?: (typeof BASE_TASTES)[number], patch: Partial<DrinkSettings> = {}) =>
    adviseDrink(getDrink(id), settingsOf(id, patch), taste, base)

  /** สิ่งที่หัวข้อของแต่ละคำแนะนำบอกว่าจะเปลี่ยน — เขียนแยกจากโค้ดจริงเพื่อให้จับได้ถ้าโค้ดเพี้ยน */
  const NAMED: Record<string, readonly string[]> = {
    longerShot: ['shot'], shorterShot: ['shot'], moreShot: ['coffee', 'shot'], lessShot: ['coffee', 'shot'], moreCoffee: ['coffee'], lessCoffee: ['coffee'],
    lessWater: ['water'], moreWater: ['water'], lessMilk: ['milk', 'evaporated'], moreMilk: ['milk', 'evaporated'], moreIce: ['ice'],
    biggerCup: ['water', 'milk'], lessSweet: ['sugar', 'condensed'], moreSweet: ['sugar', 'condensed'],
    moreMatcha: ['matcha'], lessMatcha: ['matcha'], moreLeaf: ['leaf'], lessLeaf: ['leaf'],
    chillWater: [], coolerWater: [], longerSteep: [], shorterSteep: [],
  }
  const checkFix = (spec: DrinkSpec, s: DrinkSettings, f: DrinkFix) => {
    if (!f.next) return
    const [p, q] = [planDrink(spec, s), planDrink(spec, f.next)]
    const get = (a: Amounts, k: string) => a[k as keyof Amounts] ?? 0
    const changed = Object.keys({ ...p.amounts, ...q.amounts }).filter((k) => get(p.amounts, k) !== get(q.amounts, k))
    const bad = changed.filter((k) => !NAMED[f.kind].includes(k))
    const moved = Math.max(0, ...changed.map((k) => (get(p.amounts, k) ? Math.abs(get(q.amounts, k) / get(p.amounts, k) - 1) : 1)))
    const weakChange = NAMED[f.kind].length > 0 && moved < 0.08
    const up = /^(more|bigger|longerShot)/.test(f.kind)
    const wrongWay = changed.some((k) => get(q.amounts, k) > get(p.amounts, k) !== up)
    if (bad.length || weakChange || wrongWay || q.flags.includes('overflow') || (f.kind !== 'biggerCup' && f.next.sizeMl !== s.sizeMl))
      throw new Error(`${spec.id} ${f.kind} ${JSON.stringify(s)}\n${JSON.stringify(p.amounts)} → ${JSON.stringify(q.amounts)}`)
  }

  it.each(DRINK_IDS)('%s: ทุกขนาดและทุกตัวเลือก คำแนะนำเปลี่ยนเฉพาะส่วนที่หัวข้อบอก ถูกทิศ ชิมออก และไม่ล้น', (id) => {
    const spec = getDrink(id)
    for (const s of everySetting(spec))
      for (const taste of tasteOptions(spec, s))
        for (const b of asksBase(spec, taste) ? BASE_TASTES : (['unknown'] as const)) {
          const a = adviseDrink(spec, s, taste, b)
          if (taste !== 'good' && a.kind === 'keep') throw new Error(`${id} ${taste} ไม่มีคำตอบ`)
          for (const f of [a, ...a.alternatives]) checkFix(spec, s, f)
        }
  })

  it('ทำตามคำแนะนำเดิมซ้ำหลายแก้ว ยังเปลี่ยนเฉพาะส่วนที่บอก และจบที่ "ปรับจนสุดแล้ว" ไม่ใช่ "ใช้ค่าเดิม"', () => {
    for (const spec of DRINKS_MENU)
      for (const taste of tasteOptions(spec, defaultSettings(spec)).filter((x) => x !== 'good')) {
        let s = defaultSettings(spec)
        for (let i = 0; i < 12; i++) {
          const a = adviseDrink(spec, s, taste, 'fine')
          expect(a.kind).not.toBe('keep')
          for (const f of [a, ...a.alternatives]) checkFix(spec, s, f)
          if (!a.next) break
          s = a.next
        }
      }
  })

  it('จากค่าตั้งต้นของทุกขนาด ทุกอาการมีทางแก้ ไม่ใช่ "ปรับจนสุดแล้ว" ตั้งแต่แก้วแรก', () => {
    const stuck: string[] = []
    for (const spec of DRINKS_MENU)
      for (const base of [defaultSettings(spec), ...(spec.tea ? [withTea(defaultSettings(spec), { iced: true })] : []), ...(spec.tea?.small ? [withTea(defaultSettings(spec), { style: 'small' })] : [])])
        for (const ml of sizesOf(spec, base)) {
          const s = withSize(spec, base, ml)
          for (const taste of tasteOptions(spec, s)) for (const b of BASE_TASTES) if (adviseDrink(spec, s, taste, b).kind === 'limit') stuck.push(`${spec.id} ${ml} ${taste} ${b}`)
          if (hasIce(spec, s) && adviseDrink(spec, s, 'notCold').kind !== 'moreIce') stuck.push(`${spec.id} ${ml} notCold`)
        }
    expect(stuck).toEqual([])
  })

  it('ดริปเย็นจืด แม้กาแฟเปล่าก็บาง: เพิ่มผงกาแฟอย่างน้อย 8% ทุกขนาด', () => {
    const spec = getDrink('icedFilter')
    for (const ml of spec.sizes) {
      const s = withSize(spec, defaultSettings(spec), ml)
      const a = adviseDrink(spec, s, 'weak', 'same')
      expect(a.kind).toBe('moreCoffee')
      expect(planDrink(spec, a.next!).amounts.coffee! / planDrink(spec, s).amounts.coffee!).toBeGreaterThanOrEqual(1.08)
    }
  })

  it('อเมริกาโนเย็นจืด: ลดน้ำ น้ำแข็งเท่าเดิม · ลาเต้เย็น 650 ml เข้มไป: เพิ่มนมมากพอให้ชิมออก', () => {
    for (const sizeMl of [240, 360, 480, 650]) {
      const spec = getDrink('icedAmericano')
      const s = withSize(spec, defaultSettings(spec), sizeMl)
      const a = adviseDrink(spec, s, 'weak', 'fine')
      const [p, q] = [planDrink(spec, s).amounts, planDrink(spec, a.next!).amounts]
      expect(a.kind).toBe('lessWater')
      expect(q.ice).toBe(p.ice)
      expect(q.water).toBeLessThan(p.water!)
    }
    const latte = getDrink('icedLatte')
    const s = withSize(latte, defaultSettings(latte), 650)
    const a = adviseDrink(latte, s, 'strong')
    expect(a.kind).toBe('moreMilk')
    expect(planDrink(latte, a.next!).amounts.milk! / planDrink(latte, s).amounts.milk!).toBeGreaterThan(1.1)
  })

  it('ทุกเมนู ทุกอาการที่ถาม มีคำตอบที่ไม่ใช่ "ไม่ต้องแก้"', () => {
    const kinds = new Set<string>()
    for (const spec of DRINKS_MENU) {
      const base = defaultSettings(spec)
      const variants = [base, { ...base, chilled: false, sweet: 1 as const }, ...(spec.tea ? [withTea(base, { iced: true })] : []), ...(spec.tea?.small ? [withTea(base, { style: 'small' })] : [])]
      for (const s of variants)
        for (const taste of tasteOptions(spec, s))
          for (const b of BASE_TASTES) {
            const a = adviseDrink(spec, s, taste, b)
            const label = `${spec.id} ${taste} ${b}`
            ;[a, ...a.alternatives].forEach((f) => kinds.add(f.kind))
            if (taste === 'good') expect(a).toMatchObject({ part: 'none', kind: 'keep', alternatives: [] })
            else expect(a.kind, label).not.toBe('keep')
          }
    }
    expect([...DRINK_ADVICE_KINDS].filter((k) => !kinds.has(k)).sort()).toEqual(['lessShot'])
  })

  it('เปรี้ยว/ขม: กาแฟเปล่าเป็นเหมือนกันหรือไม่รู้ → แก้ที่กาแฟ · กาแฟเปล่าอร่อย → แก้ที่ส่วนผสม', () => {
    expect(advise('icedLatte', 'bitter', 'same')).toMatchObject({ part: 'coffee', kind: 'fixCoffee', tasteBaseNext: false })
    expect(advise('icedLatte', 'bitter')).toMatchObject({ part: 'coffee', kind: 'fixCoffee', tasteBaseNext: true })
    expect(advise('icedLatte', 'bitter', 'fine')).toMatchObject({ part: 'milk', kind: 'moreMilk' })
    expect(advise('latte', 'bitter', 'fine')).toMatchObject({ part: 'milk', kind: 'coolerMilk' })
    expect(advise('icedAmericano', 'sour', 'fine')).toMatchObject({ part: 'coffee', kind: 'longerShot' })
  })

  it('จืด: กาแฟเปล่าอร่อย → ลดน้ำ/นมก่อนน้ำแข็ง · กาแฟเปล่าบาง → แก้ช็อต · จืดตอนท้าย → น้ำแข็ง', () => {
    const weak = advise('icedAmericano', 'weak', 'fine')
    expect(weak).toMatchObject({ part: 'water', kind: 'lessWater' })
    const spec = getDrink('icedAmericano')
    const [before, after] = [planDrink(spec, settingsOf('icedAmericano')).amounts, planDrink(spec, weak.next!).amounts]
    expect(after.water).toBeLessThan(before.water!)
    expect(advise('icedLatte', 'weak', 'fine').kind).toBe('lessMilk')
    expect(advise('icedLatte', 'weak', 'same')).toMatchObject({ part: 'coffee', kind: 'shorterShot' })
    expect(advise('icedAmericano', 'watery', undefined, { chilled: false }).kind).toBe('chillWater')
    expect(advise('icedAmericano', 'watery').kind).toBe('bigIce')
  })

  it('กำหนดกรัมเองไว้ → ปรับกรัมนั้น · ปรับจนสุดแล้วข้ามไปข้อถัดไป', () => {
    expect(advise('icedLatte', 'weak', 'fine', { liquidG: 200 }).next).toMatchObject({ liquidG: 170, strength: 0 })
    const max = settingsOf('icedLatte', { strength: 2 })
    const milk = planDrink(getDrink('icedLatte'), max).amounts.milk!
    const again = advise('icedLatte', 'weak', 'fine', max)
    expect(again.kind).toBe('lessMilk')
    expect(again.next!.liquidG).toBeLessThan(milk)
    // แก้วใหญ่สุดที่เต็มแล้ว เติมนมไม่ได้ → ลดช็อตแทน
    expect(advise('latte', 'strong', undefined, { sizeMl: 300, shots: 2, strength: -2 })).toMatchObject({ kind: 'lessShot', next: { shots: 1 } })
  })

  it('ชา: เขียวขม → น้ำเย็นลง · ดำขม → แช่สั้นลง · มัทฉะขม → น้ำเย็นลงก่อน แล้วค่อยลดผง', () => {
    expect(advise('greenTea', 'bitter')).toMatchObject({ kind: 'coolerWater', next: { tempC: 75 } })
    expect(advise('blackTea', 'bitter')).toMatchObject({ kind: 'shorterSteep', next: { steepSec: 150 } })
    expect(advise('usucha', 'bitter')).toMatchObject({ kind: 'coolerWater', next: { tempC: 75 } })
    expect(advise('usucha', 'bitter', undefined, { tempC: 75 }).kind).toBe('lessMatcha')
  })

  it('ใช้เบอร์บดของการชงล่าสุดบอกตัวเลขที่ควรเปลี่ยน', () => {
    const a = adviseDrink(getDrink('icedAmericano'), settingsOf('icedAmericano'), 'sour', 'same', { grindSetting: 10, grindScale: { min: 0, max: 40, step: 1 }, canAdjustGrind: true })
    expect(a.coffee?.adjustment).toMatchObject({ variable: 'grind', direction: 'finer', from: 10 })
  })

  it('ถามเรื่องกาแฟเปล่าเฉพาะเมนูกาแฟที่เปรี้ยว ขม หรือจืด', () => {
    expect(asksBase(getDrink('icedLatte'), 'weak')).toBe(true)
    expect(asksBase(getDrink('icedLatte'), 'strong')).toBe(false)
    expect(asksBase(getDrink('usucha'), 'bitter')).toBe(false)
  })
})

describe('จำค่าของแต่ละเมนูและแต่ละถุง', () => {
  const log = (id: string, over: Partial<DrinkLog> = {}): DrinkLog => ({
    id, drink: 'icedLatte', madeAt: '2026-12-01T00:00:00.000Z', createdAt: '', updatedAt: '', settings: settingsOf('icedLatte'), amounts: {}, ...over,
  })
  const brew = (id: string, over: Partial<Brew> = {}): Brew => ({
    id, brewedAt: '2026-12-01T00:00:00.000Z', method: 'espresso', beanId: 'b1', doseG: 17, waterG: 40, yieldG: 40, flavorTags: [], isBest: false, createdAt: '', updatedAt: '', ...over,
  })
  const spec = getDrink('icedLatte')

  it('แก้วล่าสุดของถุงนั้นเท่านั้น', () => {
    const logs = [log('a', { beanId: 'b1' }), log('b', { beanId: 'b1', madeAt: '2026-12-02T00:00:00.000Z' }), log('c', { beanId: 'b2', madeAt: '2026-12-03T00:00:00.000Z' })]
    expect(lastDrink(logs, 'icedLatte', 'b1')?.id).toBe('b')
    expect(lastDrink(logs, 'icedLatte')).toBeUndefined()
    expect(lastDrink(logs, 'latte', 'b1')).toBeUndefined()
  })

  it('เริ่มจากค่าที่ปรับแล้ว → ค่าแก้วก่อน → ช็อตล่าสุดของถุง → ค่าของเมนู', () => {
    const next = settingsOf('icedLatte', { strength: 1 })
    expect(startingPoint(spec, [log('a', { beanId: 'b1', next })], [], 'b1')).toMatchObject({ from: 'adjusted', settings: { strength: 1 } })
    expect(startingPoint(spec, [log('a', { beanId: 'b1' })], [], 'b1').from).toBe('last')
    expect(startingPoint(spec, [], [brew('x')], 'b1')).toMatchObject({ from: 'shot', settings: { shotDoseG: 17, shotYieldG: 40 } })
    expect(startingPoint(spec, [], [brew('x')], 'b2')).toMatchObject({ from: 'menu', settings: { shotDoseG: 18, shotYieldG: 36 } })
  })

  it('ช็อตที่ยาวผิดปกติไม่ถูกหยิบมาใช้', () => {
    expect(startingPoint(spec, [], [brew('x', { waterG: 90, yieldG: 90 })], 'b1').from).toBe('menu')
    expect(getBuiltInRecipe('espresso-allonge')).toBeDefined()
    expect(lastCoffeeBrew(spec, [brew('x', { recipeId: 'espresso-allonge' })], 'b1')).toBeUndefined()
  })
})

it('ทุกเมนูมีแหล่งอ้างอิง ขนาดเริ่มต้นอยู่ในตัวเลือก และทุกกลุ่มมีเมนู', () => {
  for (const d of DRINKS_MENU) {
    expect(d.sources.length, d.id).toBeGreaterThan(0)
    for (const s of d.sources) expect(s.url).toMatch(/^https:\/\//)
    expect(d.sizes).toContain(d.size)
    if (isCoffeeDrink(d)) expect(['iced', 'milk']).toContain(d.family)
  }
  for (const f of DRINK_FAMILIES) expect(DRINKS_MENU.some((d) => d.family === f)).toBe(true)
})
