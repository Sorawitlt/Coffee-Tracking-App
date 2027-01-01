import {
  BASE_METHOD, DRINK_SOURCES as S, SYRUP_PER_SUGAR, adviseDrink, baseFromBrew, coffeeContext, getDrink, planDrink,
  type DrinkAdviceKind, type DrinkLog, type DrinkPlan, type DrinkSettings, type DrinkSpec, type DrinkTaste, type PartId,
} from '../../domain/drinks'
import type { RecipeSource } from '../../domain/recipeSources'
import type { Brew, Gear, Recipe } from '../../domain/types'
import type { MessageParams, TFunction } from '../../i18n'
import { describeAdvice } from '../brew/adviceText'
import { formatDuration, formatGrams } from '../format'
import type { DrinkT } from './useDrinkT'

/** ส่วนที่บอกในบรรทัดสรุปของแก้ว */
export const SUMMARY_PARTS: readonly PartId[] = ['shot', 'concentrate', 'coffee', 'matcha', 'leaf', 'hotWater', 'water', 'milk', 'ice']

/** ชื่อส่วนผสม — น้ำที่เติมเป็น "น้ำเย็น" เฉพาะเมื่อมาจากตู้เย็น */
export const partName = (part: PartId, s: Pick<DrinkSettings, 'chilled'>, dt: DrinkT): string =>
  part === 'water' && !s.chilled ? dt('p.waterRoom') : dt(`p.${part}`)

/** อาการ "จืด" ของเมนูนมเรียกว่า "นมกลบกาแฟ" */
export const tasteLabel = (taste: DrinkTaste, spec: DrinkSpec, dt: DrinkT): string =>
  taste === 'weak' && spec.family === 'milk' ? dt('t.weakMilk') : dt(`t.${taste}`)

/** ตัวแปรทั้งหมดที่ข้อความขั้นตอนใช้ได้ */
export function stepParams(spec: DrinkSpec, plan: DrinkPlan, s: DrinkSettings, dt: DrinkT): MessageParams {
  const grams = Object.fromEntries(Object.entries(plan.amounts).map(([k, g]) => [k, formatGrams(g)]))
  return {
    ...grams,
    dose: formatGrams(s.shotDoseG),
    yield: formatGrams(s.shotYieldG),
    times: s.shots > 1 ? dt('s.times', { n: s.shots }) : '',
    temp: formatGrams(plan.tempC ?? 0),
    time: formatDuration(plan.steeps?.[0] ?? 0),
    steeps: (plan.steeps ?? []).join(', '),
    rinse: plan.rinseSec ?? 0,
    growth: Math.round(((spec.growth ?? 1) - 1) * 20) * 5,
    syrup: formatGrams((plan.amounts.sugar ?? 0) * SYRUP_PER_SUGAR),
  }
}

export interface Change {
  label: string
  from?: string
  to: string
}

const DIFF_PARTS: readonly PartId[] = ['coffee', 'concentrate', 'matcha', 'leaf', 'hotWater', 'brewIce', 'water', 'milk', 'evaporated', 'condensed', 'ice', 'sugar']

/** ส่วนที่เปลี่ยนจากแก้วนี้ไปแก้วหน้า */
export function changesBetween(spec: DrinkSpec, before: DrinkSettings, after: DrinkSettings, dt: DrinkT): Change[] {
  const [a, b] = [planDrink(spec, before), planDrink(spec, after)]
  const out: Change[] = []
  const add = (label: string, from: number | undefined, to: number | undefined, show: (n: number) => string) => {
    if (from !== to) out.push({ label, from: show(from ?? 0), to: show(to ?? 0) })
  }
  const g = (n: number) => `${formatGrams(n)}\u00a0g`
  if (after.chilled && !before.chilled) out.push({ label: dt('p.water'), to: dt('diff.chilled') })
  add(dt('diff.size'), before.sizeMl, after.sizeMl, (n) => `${n}\u00a0ml`)
  if (spec.base === 'espresso') add(dt('diff.shotYield'), before.shotYieldG, after.shotYieldG, g)
  if (before.shots !== after.shots) add(dt('c.shots'), before.shots, after.shots, String)
  for (const part of DIFF_PARTS) {
    // จำนวนกาแฟเปลี่ยนตามจำนวนช็อต ซึ่งบอกไปแล้ว
    if (part === 'coffee' && spec.base === 'espresso') continue
    add(partName(part, after, dt), a.amounts[part], b.amounts[part], g)
  }
  add(dt('diff.temp'), a.tempC, b.tempC, (n) => `${formatGrams(n)}\u00a0°C`)
  add(dt('diff.steep'), a.steeps?.[0], b.steeps?.[0], formatDuration)
  return out
}

/** แหล่งของเหตุผลแต่ละข้อ — ไม่มี = หลักจำง่าย */
export function adviceSource(kind: DrinkAdviceKind, drinkId: DrinkSpec['id']): RecipeSource | undefined {
  const base = getDrink(drinkId).base
  switch (kind) {
    case 'longerShot': return S.coldTaste
    case 'coolerMilk': return S.milkTemp
    case 'bigIce': return S.iceSize
    case 'chillWater': return S.iceHeat
    case 'gentleWhisk':
    case 'sift':
    case 'foam': return S.usucha
    case 'coolerWater': return base === 'tea' ? S.meiLeaf : undefined
    case 'shorterSteep': return S.heyChina
    case 'moreLeaf':
    case 'longerSteep': return S.meiLeaf
    default: return undefined
  }
}

/**
 * คำแนะนำของแก้วที่บันทึกไว้ในบรรทัดเดียว เช่น "ลดนม (นมสด 130 g → 110 g)" — ไม่มี = ไม่ต้องปรับ
 * คำแนะนำฝั่งกาแฟคิดจากช็อตของแก้วนั้น กฎเดียวกับตอนเปิดดู จึงตรงกันเสมอ
 */
export function adviceLine(log: DrinkLog, brew: Brew | undefined, data: { brews: readonly Brew[]; gear: readonly Gear[]; recipes?: readonly Recipe[] }, t: TFunction, dt: DrinkT): string | undefined {
  const { advice, taste } = log
  if (!advice || !taste || advice.kind === 'keep' || advice.kind === 'limit') return undefined
  const spec = getDrink(log.drink)
  const method = BASE_METHOD[spec.base]
  if (advice.kind === 'fixCoffee' && method) {
    const { context } = coffeeContext(spec, brew, { ...data, beanId: log.beanId, before: log.madeAt })
    const now = adviseDrink(spec, log.settings, taste, baseFromBrew(brew, taste) ?? log.baseTaste, context)
    const coffee = [now, ...now.alternatives].find((f) => f.kind === 'fixCoffee')?.coffee
    const action = coffee && describeAdvice(coffee, method, t).action
    if (action) return action
  }
  const change = log.next && changesBetween(spec, log.settings, log.next, dt)[0]
  const what = dt(`a.${advice.kind}.do`)
  return change ? `${what} (${change.label} ${change.from ? `${change.from} → ` : ''}${change.to})` : what
}
