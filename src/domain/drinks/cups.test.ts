import type { Brew } from '../types'
import {
  adviseDrink, baseFromBrew, coffeeContext, defaultSettings, drinksForBrew, filterCups, getDrink, listCups, pickable, suggestBrew, summarizeDrinks, withShot,
  type DrinkLog,
} from './index'

const T = '2027-01-01T06:00:00.000Z'
const at = (min: number) => new Date(Date.parse(T) + min * 60_000).toISOString()
const brew = (over: Partial<Brew> = {}): Brew => ({
  id: 's1', brewedAt: T, method: 'espresso', beanId: 'b1', doseG: 18, waterG: 36, totalTimeSec: 28, flavorTags: [], isBest: false, createdAt: T, updatedAt: T, ...over,
})
const latte = getDrink('icedLatte')
const settings = defaultSettings(latte)
const drink = (over: Partial<DrinkLog> = {}): DrinkLog => ({
  id: 'd1', madeAt: at(5), drink: 'icedLatte', beanId: 'b1', settings, amounts: { shot: 36, milk: 130 }, createdAt: T, updatedAt: T, ...over,
})

describe('รายการแก้ว', () => {
  it('ช็อตที่อยู่ในเมนูแล้วเป็นรายการเดียวกับเมนู · หัวเชื้อ Cold brew ยังเป็นของตัวเอง · ล่าสุดก่อน', () => {
    const cups = listCups([brew(), brew({ id: 'cb', method: 'coldBrew', brewedAt: at(-60) }), brew({ id: 'plain', brewedAt: at(10) })], [drink({ brewId: 's1' }), drink({ id: 'd2', drink: 'coldBrewIced', brewId: 'cb', madeAt: at(1) })])
    expect(cups.map((c) => c.id)).toEqual(['plain', 'd1', 'd2', 'cb'])
    expect(cups[1]).toMatchObject({ kind: 'drink', brew: { id: 's1' } })
  })

  it('บันทึกเก่าที่ไม่ได้ผูกกันแสดงครบทั้งสองรายการ และไม่มีแก้วไหนค้างให้คะแนน', () => {
    const cups = listCups([brew()], [drink()])
    expect(cups).toHaveLength(2)
    expect(filterCups(cups, { unrated: true }, new Map())).toEqual([])
  })

  it('กรองและค้นหาได้ทั้งกาแฟเปล่าและเมนู', () => {
    const cups = listCups([brew(), brew({ id: 'v', method: 'v60', rating: 5 })], [drink({ brewId: 's1', rating: 3 }), drink({ id: 'm', drink: 'usucha', beanId: undefined })])
    const ids = (f: Parameters<typeof filterCups>[1]) => filterCups(cups, f, new Map(), { drink: (l) => (l.drink === 'icedLatte' ? 'ลาเต้เย็น' : 'มัทฉะ') }).map((c) => c.id).sort()
    expect(ids({ kind: 'drink' })).toEqual(['d1', 'm'])
    expect(ids({ method: 'espresso' })).toEqual(['d1'])
    expect(ids({ minRating: 4 })).toEqual(['v'])
    expect(ids({ text: 'ลาเต้' })).toEqual(['d1'])
  })
})

describe('เลือกช็อตของแก้ว', () => {
  it('หยิบช็อตที่เพิ่งชงของถุงเดียวกัน ไม่เอาที่ใช้แล้ว เก่า หรือคนละถุง', () => {
    const pick = (b: Partial<Brew>, drinks: DrinkLog[] = [], now = at(10)) => suggestBrew(latte, [brew(b)], drinks, 'b1', now)?.id
    expect(pick({})).toBe('s1')
    expect(pick({}, [drink({ brewId: 's1' })])).toBeUndefined()
    expect(pick({ beanId: 'b2' })).toBeUndefined()
    expect(pick({ rating: 4 }, [], at(60))).toBeUndefined()
    expect(pick({ needsRating: true }, [], at(60))).toBe('s1')
    expect(pick({ method: 'v60' })).toBeUndefined()
  })
  it('ผูกย้อนหลังเองได้ภายใน 1 วัน', () => {
    expect(pickable(latte, [brew(), brew({ id: 'far', brewedAt: at(-3000) })], [], 'b1', at(300)).map((b) => b.id)).toEqual(['s1'])
  })
  it('เมนูที่ทำต่อได้ขึ้นกับวิธีชง และใช้น้ำหนักช็อตจริง', () => {
    expect(drinksForBrew({ method: 'espresso' })).toHaveLength(7)
    expect(drinksForBrew({ method: 'v60' })).toEqual([])
    expect(drinksForBrew({ method: 'v60', iceG: 100 }).map((d) => d.id)).toEqual(['icedFilter'])
    expect(withShot(latte, settings, brew({ doseG: 17, yieldG: 40 }))).toMatchObject({ shotDoseG: 17, shotYieldG: 40 })
  })
})

describe('คะแนนรอบเดียว', () => {
  it('ใช้รสที่เคยบอกไว้ตอนชิมช็อตเปล่าแทนการถามซ้ำ', () => {
    expect(baseFromBrew(brew(), 'sour')).toBeUndefined()
    expect(baseFromBrew(brew({ balance: -1 }), 'sour')).toBe('same')
    expect(baseFromBrew(brew({ balance: -1 }), 'bitter')).toBe('fine')
    expect(baseFromBrew(brew({ sourAndBitter: true }), 'bitter')).toBe('same')
    expect(baseFromBrew(brew({ rating: 5 }), 'weak')).toBe('fine')
    expect(baseFromBrew(brew({ rating: 2 }), 'weak')).toBeUndefined()
    expect(baseFromBrew(brew({ body: -1 }), 'weak')).toBe('same')
  })
})

describe('คำแนะนำรวมช็อตกับส่วนผสม', () => {
  const advise = (b: Partial<Brew>, taste: 'weak' | 'sour' | 'bitter', base?: 'fine' | 'same') => {
    const shot = brew({ grindSetting: 12, ...b })
    const { context } = coffeeContext(latte, shot, { brews: [shot], beanId: 'b1', gear: [] })
    return adviseDrink(latte, settings, taste, base ?? baseFromBrew(shot, taste), context)
  }
  it('ช็อตไหลเร็วเกินแล้วนมกลบ → แก้ที่ช็อตก่อน ไม่ใช่ลดนม', () => {
    const a = advise({ totalTimeSec: 15 }, 'weak')
    expect(a).toMatchObject({ part: 'coffee', kind: 'fixCoffee', coffee: { kind: 'espressoFast', adjustment: { variable: 'grind', direction: 'finer', from: 12, to: 11 } } })
    expect(a.alternatives.map((x) => x.kind)).toContain('lessMilk')
  })
  it('เวลาปกติ หรือช็อตเปล่าอร่อยอยู่แล้ว → แก้ที่ส่วนผสม', () => {
    expect(advise({}, 'weak')).toMatchObject({ part: 'milk', kind: 'lessMilk' })
    expect(advise({ totalTimeSec: 15 }, 'weak', 'fine')).toMatchObject({ part: 'milk' })
    expect(advise({ rating: 5 }, 'sour')).toMatchObject({ kind: 'longerShot' })
  })
  it('เคยบอกว่าช็อตขม → แก้ที่ช็อต · เปรี้ยวและขมพร้อมกัน → ปรับเทคนิค', () => {
    expect(advise({ balance: 1 }, 'bitter')).toMatchObject({ kind: 'fixCoffee', coffee: { kind: 'overExtracted' } })
    expect(advise({ sourAndBitter: true }, 'sour')).toMatchObject({ kind: 'fixCoffee', coffee: { kind: 'uneven' } })
  })
  it('ไม่ได้ผูกช็อต → ไม่เอาเวลาไหลของช็อตอื่นมาตัดสิน', () => {
    const other = brew({ totalTimeSec: 15 })
    expect(coffeeContext(latte, undefined, { brews: [other], beanId: 'b1', gear: [] }).context).not.toHaveProperty('totalTimeSec')
  })
})

it('สรุปเมนูที่ทำ: จำนวนแก้วและดาวเฉลี่ย', () => {
  expect(summarizeDrinks([drink({ rating: 4 }), drink({ id: 'd2', rating: 5 }), drink({ id: 'd3' }), drink({ id: 'm', drink: 'usucha' })])).toEqual([
    { drink: 'icedLatte', cups: 3, rated: 2, average: 4.5 }, { drink: 'usucha', cups: 1, rated: 0 },
  ])
})
