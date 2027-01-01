import { roundTo } from '../calc'
import type { DialInInput } from '../dialIn'
import { brewSearchText, filterBrews, isFilterActive, searchTerms, type BrewFilter, type SearchLabels } from '../history'
import { METHOD_PROFILES } from '../methods'
import { espressoTimeLimits } from '../recipes'
import type { Bean, Brew, Gear, ISODateTime, Method, Recipe } from '../types'
import { BASE_METHOD, type CoffeeContext } from './advise'
import { lastCoffeeBrew } from './logs'
import type { DrinkPlan } from './plan'
import { DRINKS_MENU, getDrink, isCoffeeDrink, type DrinkSpec } from './specs'
import type { Amounts, BaseTaste, DrinkId, DrinkLog, DrinkSettings, DrinkTaste } from './types'

/**
 * "แก้ว" = สิ่งที่ดื่มจริง 1 แก้ว (ขั้น 17)
 * - กาแฟเปล่า = บันทึกการชง 1 รายการ
 * - เมนู = `DrinkLog` + ช็อตที่ใช้ (`brewId`) → เป็นรายการเดียว ให้คะแนนรอบเดียว
 * - บันทึกเก่าที่เมนูไม่ได้ผูกกับช็อต ยังแสดงแยกกันตามเดิม (ผูกเองได้จากหน้าแก้วนั้น)
 */

type Tasting = Pick<Brew, 'rating' | 'balance' | 'body' | 'sourAndBitter'>

/** ให้คะแนนหรือบอกรสไว้แล้วหรือยัง */
export const isRated = (b: Tasting): boolean => b.rating !== undefined || b.balance !== undefined || b.body !== undefined || b.sourAndBitter === true

/** หัวเชื้อ Cold brew ทำทีเดียวได้หลายแก้ว → ตัวหัวเชื้อยังเป็นรายการของตัวเอง ไม่ถูกรวมเข้าไปในแก้วใดแก้วหนึ่ง */
export const isBatch = (brew: Pick<Brew, 'method'>): boolean => brew.method === 'coldBrew'

/** เมนูที่ทำต่อจากการชงนี้ได้ */
export function drinksForBrew(brew: Pick<Brew, 'method' | 'iceG'>): DrinkSpec[] {
  const style = METHOD_PROFILES[brew.method].style
  const base = style === 'espresso' ? 'espresso' : style === 'coldBrew' ? 'concentrate' : brew.iceG ? 'filter' : undefined
  return base ? DRINKS_MENU.filter((d) => d.base === base) : []
}
const canUse = (spec: DrinkSpec, brew: Brew) => drinksForBrew(brew).some((d) => d.id === spec.id)

/** เมนูเอสเปรสโซใช้ตัวเลขของช็อตที่ชงจริง */
export const withShot = (spec: DrinkSpec, s: DrinkSettings, brew?: Pick<Brew, 'doseG' | 'waterG' | 'yieldG'>): DrinkSettings =>
  brew && spec.base === 'espresso' ? { ...s, shotDoseG: brew.doseG, shotYieldG: brew.yieldG || brew.waterG } : s

/** ปริมาณที่เก็บกับแก้ว — ดริปเย็นใช้น้ำหนักที่ดริปจริง ไม่ใช่ที่แอปคำนวณ */
export const cupAmounts = (spec: DrinkSpec, plan: DrinkPlan, brew?: Brew): Amounts =>
  brew && spec.base === 'filter'
    ? { ...plan.amounts, coffee: brew.doseG, hotWater: brew.waterG, ...(brew.iceG ? { brewIce: brew.iceG } : {}) }
    : plan.amounts

// ---------- เลือกช็อตของแก้ว ----------

const MIN = 60_000
/** ช็อตที่ยังไม่ได้ให้คะแนน = น่าจะกำลังเอามาทำเมนูนี้ · ให้คะแนนไปแล้วต้องเพิ่งชงจริง ๆ */
const PENDING_WINDOW = 6 * 60 * MIN
const RATED_WINDOW = 30 * MIN
const BATCH_WINDOW = 14 * 24 * 60 * MIN
/** ให้เลือกผูกเองได้กว้างกว่า */
const PICK_WINDOW = 24 * 60 * MIN

const isFree = (brew: Brew, drinks: readonly DrinkLog[], self?: string) =>
  isBatch(brew) || !drinks.some((d) => d.brewId === brew.id && d.id !== self)
const age = (brew: Brew, at: ISODateTime) => Date.parse(at) - Date.parse(brew.brewedAt)

/** ช็อตที่ถุงนี้เพิ่งชงและยังไม่ได้เป็นส่วนของแก้วไหน */
export function suggestBrew(spec: DrinkSpec, brews: readonly Brew[], drinks: readonly DrinkLog[], beanId: string | undefined, now: ISODateTime): Brew | undefined {
  return pickable(spec, brews, drinks, beanId, now).find((b) => {
    const ms = age(b, now)
    return ms >= -MIN && ms <= (isBatch(b) ? BATCH_WINDOW : b.needsRating ? PENDING_WINDOW : RATED_WINDOW)
  })
}

/** ช็อตที่ผูกกับแก้วนี้ได้ ใกล้เวลาที่ทำก่อน */
export function pickable(spec: DrinkSpec, brews: readonly Brew[], drinks: readonly DrinkLog[], beanId: string | undefined, at: ISODateTime, self?: string): Brew[] {
  if (!isCoffeeDrink(spec) || !beanId) return []
  return brews
    .filter((b) => b.beanId === beanId && canUse(spec, b) && isFree(b, drinks, self) && Math.abs(age(b, at)) <= (isBatch(b) ? BATCH_WINDOW : PICK_WINDOW))
    .sort((a, b) => Math.abs(age(a, at)) - Math.abs(age(b, at)))
    .slice(0, 8)
}

// ---------- คะแนนรอบเดียว ----------

/**
 * เคยชิมช็อตนี้เปล่า ๆ และบอกรสไว้แล้ว → ไม่ต้องถามซ้ำว่ากาแฟเปล่า ๆ เป็นอย่างไร
 * `undefined` = ข้อมูลยังไม่พอ ต้องถาม
 */
export function baseFromBrew(brew: Tasting | undefined, taste: DrinkTaste | undefined): BaseTaste | undefined {
  if (!brew || !isRated(brew)) return undefined
  const side = (value: number | undefined, bad: (n: number) => boolean): BaseTaste | undefined =>
    value !== undefined ? (bad(value) ? 'same' : 'fine') : (brew.rating ?? 0) >= 4 ? 'fine' : undefined
  if (taste === 'sour' || taste === 'bitter') {
    if (brew.sourAndBitter) return 'same'
    return side(brew.balance, taste === 'sour' ? (n) => n < 0 : (n) => n > 0)
  }
  return taste === 'weak' ? side(brew.body, (n) => n < 0) : undefined
}

/** ข้อมูลกาแฟของแก้วนี้สำหรับคำแนะนำ — ไม่ได้ผูกช็อต = เดาจากช็อตล่าสุดก่อนหน้า (ใช้แค่เบอร์บดกับอุณหภูมิ) */
export function coffeeContext(
  spec: DrinkSpec,
  linked: Brew | undefined,
  from: { brews: readonly Brew[]; beanId?: string; before?: ISODateTime; gear: readonly Gear[]; recipes?: readonly Recipe[] },
): { brew?: Brew; context: CoffeeContext } {
  const { before } = from
  const brew = linked ?? (isCoffeeDrink(spec) ? lastCoffeeBrew(spec, before ? from.brews.filter((b) => b.brewedAt <= before) : from.brews, from.beanId) : undefined)
  if (!brew) return { context: {} }
  const recipe = from.recipes?.find((r) => r.id === brew.recipeId && r.method === brew.method)
  const measured: Partial<DialInInput> = linked
    ? { totalTimeSec: brew.totalTimeSec, espressoLimits: espressoTimeLimits(recipe), sourAndBitter: brew.sourAndBitter }
    : {}
  return {
    brew,
    context: {
      grindSetting: brew.grindSetting,
      grindScale: from.gear.find((g) => g.id === brew.grinderId)?.grindScale,
      canAdjustGrind: brew.grinderId !== undefined || brew.grindSetting !== undefined,
      tempC: brew.tempC,
      ...measured,
    },
  }
}

// ---------- รายการแก้ว ----------

export type Cup =
  | { kind: 'brew'; id: string; at: ISODateTime; brew: Brew }
  | { kind: 'drink'; id: string; at: ISODateTime; drink: DrinkLog; brew?: Brew }

/** ทุกแก้ว ล่าสุดก่อน — ช็อตที่อยู่ในเมนูแล้วไม่แสดงซ้ำ */
export function listCups(brews: readonly Brew[], drinks: readonly DrinkLog[]): Cup[] {
  const byId = new Map(brews.map((b) => [b.id, b]))
  const used = new Set(drinks.map((d) => d.brewId))
  const cups: Cup[] = [
    ...brews.filter((b) => isBatch(b) || !used.has(b.id)).map((brew): Cup => ({ kind: 'brew', id: brew.id, at: brew.brewedAt, brew })),
    ...drinks.map((drink): Cup => {
      const brew = drink.brewId ? byId.get(drink.brewId) : undefined
      return { kind: 'drink', id: drink.id, at: drink.madeAt, drink, ...(brew ? { brew } : {}) }
    }),
  ]
  return cups.sort((a, b) => b.at.localeCompare(a.at))
}

export const cupNeedsRating = (cup: Cup): boolean => (cup.kind === 'drink' ? cup.drink.needsRating : cup.brew.needsRating) === true

export interface CupFilter extends BrewFilter {
  /** เฉพาะกาแฟเปล่า หรือเฉพาะเมนู */
  kind?: Cup['kind']
  unrated?: boolean
}

export const isCupFilterActive = (f: CupFilter): boolean => isFilterActive(f) || f.kind !== undefined || f.unrated === true

export function filterCups(
  cups: readonly Cup[],
  filter: CupFilter,
  beans: ReadonlyMap<string, Bean>,
  labels: SearchLabels & { drink?: (log: DrinkLog) => string } = {},
): Cup[] {
  const terms = searchTerms(filter.text)
  return cups.filter((cup) => {
    if (filter.kind && cup.kind !== filter.kind) return false
    if (filter.unrated && !cupNeedsRating(cup)) return false
    if (cup.kind === 'brew') return filterBrews([cup.brew], filter, beans, labels).length > 0
    const { drink, brew } = cup
    const beanId = brew?.beanId ?? drink.beanId
    if (filter.method && methodOf(drink.drink, brew) !== filter.method) return false
    if (filter.beanId && beanId !== filter.beanId) return false
    if (filter.minRating !== undefined && (drink.rating ?? 0) < filter.minRating) return false
    if (filter.bestOnly && !brew?.isBest) return false
    if (filter.since && drink.madeAt < filter.since) return false
    if (!terms.length) return true
    const bean = beanId ? beans.get(beanId) : undefined
    const own = [drink.drink, labels.drink?.(drink), bean?.name, bean?.roaster, bean?.origin, drink.notes].filter(Boolean).join(' ').toLocaleLowerCase('th-TH')
    const haystack = brew ? `${own} ${brewSearchText(brew, bean, labels)}` : own
    return terms.every((t) => haystack.includes(t))
  })
}

const methodOf = (id: DrinkId, brew?: Brew): Method | undefined => brew?.method ?? BASE_METHOD[getDrink(id).base]

// ---------- สรุปเมนูที่ทำ ----------

export interface DrinkSummary {
  drink: DrinkId
  cups: number
  rated: number
  average?: number
}

/** ทำเมนูไหนกี่แก้ว ได้กี่ดาว — ทำบ่อยก่อน */
export function summarizeDrinks(drinks: readonly DrinkLog[]): DrinkSummary[] {
  const groups = new Map<DrinkId, DrinkLog[]>()
  for (const d of drinks) groups.set(d.drink, [...(groups.get(d.drink) ?? []), d])
  return [...groups]
    .map(([drink, list]) => {
      const stars = list.flatMap((d) => d.rating ?? [])
      return { drink, cups: list.length, rated: stars.length, ...(stars.length ? { average: roundTo(stars.reduce((a, b) => a + b, 0) / stars.length, 1) } : {}) }
    })
    .sort((a, b) => b.cups - a.cups || (b.average ?? 0) - (a.average ?? 0))
}
