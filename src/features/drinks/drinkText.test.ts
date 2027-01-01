import {
  ADVICE_PARTS, DRINKS_MENU, DRINK_ADVICE_KINDS, DRINK_IDS, PART_IDS, TASTES_OF_DRINK, STEP_KEYS,
  adviseDrink, defaultSettings, getDrink, planDrink, planSteps, tasteOptions, withTea,
} from '../../domain/drinks'
import { changesBetween, stepParams } from './drinkText'
import en from './text/en.json'
import th from './text/th.json'
import { createDrinkT, type DrinkKey } from './useDrinkT'

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

describe('ข้อความของเมนู', () => {
  it('คีย์และตัวแปรของสองภาษาตรงกัน อังกฤษไม่มีอักษรไทย ไม่มีข้อความว่าง', () => {
    const [t, e] = [th, en] as Record<string, string>[]
    const base = (d: Record<string, string>) => Object.keys(d).filter((k) => !k.endsWith('_one')).sort()
    expect(base(e)).toEqual(base(t))
    for (const k of Object.keys(e)) {
      expect(placeholders(e[k]), k).toEqual(placeholders(t[k.replace(/_one$/, '')]))
      expect(e[k], k).not.toMatch(/[ก-๙]/)
      expect(e[k].trim(), k).not.toBe('')
    }
    for (const k of Object.keys(t)) expect(t[k].trim(), k).not.toBe('')
  })

  it('ทุกเมนู ส่วนผสม อาการ คำแนะนำ และขั้นตอน มีข้อความ', () => {
    for (const id of DRINK_IDS) for (const part of ['name', 'one', 'need', 'unc']) expect(th).toHaveProperty([`d.${id}.${part}`])
    for (const p of PART_IDS) expect(th).toHaveProperty([`p.${p}`])
    for (const p of ADVICE_PARTS) expect(th).toHaveProperty([`part.${p}`])
    for (const k of TASTES_OF_DRINK) expect(th).toHaveProperty([`t.${k}`])
    for (const k of STEP_KEYS) expect(th).toHaveProperty([`st.${k}`])
    for (const k of DRINK_ADVICE_KINDS) {
      // `fixCoffee` ใช้ข้อความจาก Dial-in Advisor แต่ยังต้องมีข้อความสั้นไว้แสดงในรายการสำรองและประวัติ
      expect(th).toHaveProperty([`a.${k}.do`])
      expect(th).toHaveProperty([`a.${k}.why`])
    }
  })

  it.each(['th', 'en'] as const)('ขั้นตอนทุกเมนูแทนค่าครบ ไม่เหลือ {ตัวแปร} (%s)', (lang) => {
    const dt = createDrinkT(lang)
    for (const spec of DRINKS_MENU) {
      const base = { ...defaultSettings(spec), sweet: 1 as const }
      const list = [base, { ...base, shots: 2 }, ...(spec.tea ? [withTea(base, { iced: true })] : []), ...(spec.tea?.small ? [withTea(base, { style: 'small' })] : [])]
      for (const s of list) {
        const plan = planDrink(spec, s)
        for (const { key } of [...planSteps(spec, plan, s), ...planSteps(spec, plan, s, true)]) {
          const text = dt(`st.${key}` as DrinkKey, stepParams(spec, plan, s, dt))
          expect(text, `${spec.id} ${key}`).not.toMatch(/[{}]|undefined|NaN/)
        }
      }
    }
  })
})

it('ตัวเลขกับหน่วยไม่แยกบรรทัด', () => {
  const dt = createDrinkT('en')
  expect(dt('st.whiskWater', { hotWater: 60, temp: 80 })).toBe('Add 60\u00a0g of water at 80\u00a0°C')
  expect(dt('r.fill', { ml: 250, pct: 70 })).toContain('250\u00a0ml')
})

it('ทุกคำแนะนำที่ให้ค่าใหม่ บอกตัวเลขที่เปลี่ยนได้อย่างน้อย 1 รายการ', () => {
  const dt = createDrinkT('th')
  for (const spec of DRINKS_MENU) {
    const s = { ...defaultSettings(spec), sweet: 1 as const, chilled: false }
    for (const taste of tasteOptions(spec, s)) {
      const a = adviseDrink(spec, s, taste, 'fine')
      for (const f of [a, ...a.alternatives]) if (f.next) expect(changesBetween(spec, s, f.next, dt).length, `${spec.id} ${taste} ${f.kind}`).toBeGreaterThan(0)
    }
  }
})

it('เปลี่ยนน้ำห้องเป็นน้ำเย็น บอกครั้งเดียวว่าใช้น้ำจากตู้เย็น', () => {
  const spec = getDrink('icedAmericano')
  const s = { ...defaultSettings(spec), chilled: false }
  expect(changesBetween(spec, s, { ...s, chilled: true }, createDrinkT('th'))).toEqual([{ label: th['p.water'], to: th['diff.chilled'] }])
})
